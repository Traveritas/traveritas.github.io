/* ─────────────────────────────────────────────────────────────
   环境声 · 全站机制（两态 BGM）
   · 两态各一条 loop 常驻并行、同相位（源同长同格；实测 mp3 解码后每一条的
     样点数与源 wav 逐个相等，故 loop=true 即刻无缝、且两态天然对齐）。
     醒度（reality.ts 的 wakeMix）驱动等功率交叉——长按入梦时，声音是跟着
     那根线一起换面，而不是切歌。
   · 开场＝intro+一遍 loop 的合并稿（open，一态一条），从 0 整段接入；走到尽头
     由 bed（loop）在同一采样点上续上——bed 的起点在开场起步时就按音频钟预排好
     （start 一个未来时刻），轮询只补位迟到的缓冲，接缝处没有空档。
     关声＝直接淡出，不接 outro（见 docs/design/bgm.md §3.4：outro 成片留着
     备查，运行时不用）。
   · 相位用墙钟锚定（sessionStorage 存 epoch = 弧线零点对应的墙钟 ms）：
     站内换页、以及「关一下就回来」都落在同一条时间线上；但关了超过
     OFF_RESET_MS（10s）再打开，当作走远了——弧线弃掉，从零点重演开场。
   · 开场还在演就换了面：intro 段内＝收掉开场、bed 从 loop 0 接上（这半段弧线
     抹掉）；已在开场自带的 loop 一遍里＝bed 按当前相位无缝续上（弧线向后挪
     一整个 loop），音乐不回头、不重播刚听过的那一段。
   · 自动播放：首屏绝不出声（浏览器也拦）；用户点开过之后，站内换页尝试续播，
     被策略拦下就如实退回待开启态——不假装在播。
   · 音量分三路，各自独立：环境声（bgm）、Ave 的人声（voice）、音效（fx，还没有音效，先只记着值）。
     每路 0–1，0 就是关；音量跨来访记在 localStorage。界面是工具栏「声音 / 回响」展开的三圈弧
     （toolstar.ts），它通过 getLevel / setLevel / toggleLevel / onLevels 和这里说话。
     记着的音量在新一次来访里也不会抢在首屏出声：浏览器不给播放许可时，等访客在页面上
     第一次点按或敲键再接上（armUnlock）。
   · 未开启时一个字节都不取；开启后先要当前形态的 open，另一态 loop 随后
     （闲时）预取，换面要交叉时不会晚。
   ───────────────────────────────────────────────────────────── */

import { clamp } from './lib';
import { DEFAULT_TRACK, TRACKS, type TrackId } from '../data/tracks';
import { FX_INDEX, FX_VERSION, type ExitClip, type FxId, type FxKey } from '../data/fx-assets';
import { getReality, wakeMix, type Reality } from './reality';

export type { FxId, TrackId };

type Seg = 'open' | 'loop';
const FORMS: Reality[] = ['wake', 'dream'];
const DIR = '/audio';
const STORE_KEY = 'xm-sound';
const TRACK_KEY = 'xm-track';
/** 正在用的曲子（src/data/tracks.ts）。音效的调也跟着它 */
let track: TrackId = DEFAULT_TRACK;
/* 成片文件名固定，换稿后路径不变——URL 上挂内容版本号，否则浏览器会把缓存里的
   旧曲子一直用下去 */
const url = (key: string) => `${TRACKS[track].dir}/${key}.mp3?v=${TRACKS[track].version}`;

/* ── 参数 ───────────────────────────────────────────── */
/** 出场淡入（秒）。点开是明确手势，不必太软 */
const FADE_IN = 1.1;
/** 关声淡出（秒）：直接收干净，不接 outro */
const FADE_OUT = 1.0;
/** 关声多久算「走远了」（ms）：超过它再打开就从弧线零点重来（开场重演），
     以内则当作暂时压掉，接着原相位续上 */
const OFF_RESET_MS = 10_000;
/** 换面被缓冲迟到拦下时，补上交叉的时长（秒） */
const LATE_GLIDE = 0.8;
/** 醒度采样间隔（ms）/ 跟手时间常数（秒） */
const MIX_POLL = 140;
const MIX_TAU = 0.14;
/** 切走标签页：世界悬停，声音退到这么轻（1 = 不压） */
const HIDDEN_DUCK = 0.22;
const HIDDEN_TAU = 1.2;
/** 交叉峰顶目标（线性）。两态瞬态同相相加会超 0 dBFS——实测最坏 +2.34 dBFS，
     故按素材峰值算一条 sin 余量曲线，把交叉中段按在峰顶之下。留 0.5 dB 吸收
     mp3 解码的采样间过冲。 */
const HEAD_ROOM = 0.94;
/** 阅读页（长文与关于）整体的退后量（dB）。页面用 BaseLayout 的 bgm="reading" 声明意图，
     具体数字只在这里一处，改它两态同时挪、等响关系不变 */
const READING_TRIM_DB = -5;
/** 音量 → 增益：平方曲线（拉到一半约 −12 dB），比线性更接近耳朵 */
const curve = (v: number) => v * v;
/** 点图标从 0 打开、又没有上一次的值可回时，落到这里 */
const LEVEL_DEFAULT: Record<Channel, number> = { bgm: 0.8, voice: 1, fx: 0.8 };
/** 拖音量时增益的跟手时间常数（秒） */
const LEVEL_TAU = 0.06;
const MIX_KEY = 'xm-mix';

export type Channel = 'bgm' | 'voice' | 'fx';
const CHANNELS: Channel[] = ['bgm', 'voice', 'fx'];

interface Stored {
  on: boolean;
  /** 弧线零点（开场起点）对应的墙钟毫秒 */
  epoch: number;
  /** 关声那一刻的墙钟毫秒：再打开时据此判断该续上还是从头（见 OFF_RESET_MS） */
  offAt?: number;
  /** 段落时长（首次放出来后记下）：站内换页时缓冲还没到手也要能算相位 */
  durs?: { open?: number; loop?: number };
  /** 这条弧线是哪首曲子的：换过曲子就不能接着算相位 */
  track?: string;
}

/* ── 运行时 ─────────────────────────────────────────── */
let ctx: AudioContext | null = null;
let master: GainNode | null = null; // 进出场
let scene: GainNode | null = null; // 页内演出（关于页退场）压下的量，见 setSoundScene
let headroom: GainNode | null = null; // 交叉余量 × 悬停
let bedGain: GainNode | null = null; // bed 生命周期
let gOpen: GainNode | null = null;
const chain: Partial<Record<Reality, { gain: GainNode; src: AudioBufferSourceNode | null }>> = {};

const buffers = new Map<string, AudioBuffer>();
const inflight = new Map<string, Promise<AudioBuffer | null>>();
/** 未解码字节缓存：开屏预载阶段先拉取字节（绕开自动播放限制、拿到真实进度），
    真正开声后再用 AudioContext 解码并释放原字节。 */
const rawAudio = new Map<string, ArrayBuffer>();
const rawInflight = new Map<string, Promise<ArrayBuffer | null>>();

export function isSaveData(): boolean {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!net?.saveData;
}

function fetchRaw(
  src: string,
  onBytes?: (loaded: number, total: number) => void,
  priority?: 'low' | 'auto',
): Promise<ArrayBuffer | null> {
  const cached = rawAudio.get(src);
  if (cached) {
    onBytes?.(cached.byteLength, cached.byteLength);
    return Promise.resolve(cached);
  }
  const flying = rawInflight.get(src);
  if (flying) {
    return flying.then((ab) => {
      if (ab) onBytes?.(ab.byteLength, ab.byteLength);
      return ab;
    });
  }
  const p = (async () => {
    const init = priority ? ({ priority } as RequestInit) : undefined;
    const res = await fetch(src, init);
    if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    if (onBytes && res.body?.getReader) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          onBytes(loaded, total || loaded);
        }
      }
      const merged = new Uint8Array(loaded);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.byteLength;
      }
      const ab = merged.buffer;
      rawAudio.set(src, ab);
      onBytes(ab.byteLength, ab.byteLength);
      return ab;
    }
    const ab = await res.arrayBuffer();
    rawAudio.set(src, ab);
    onBytes?.(ab.byteLength, ab.byteLength);
    return ab;
  })()
    .catch((e) => {
      console.warn('[sound]', e);
      return null;
    })
    .finally(() => {
      rawInflight.delete(src);
    });
  rawInflight.set(src, p);
  return p;
}

let corePreloadPromise: Promise<void> | null = null;
let loopsIdleScheduled = false;
let bgPaused = false;
let bgWaiters: (() => void)[] = [];
let coreThrottled = false;

function waitIfBgPaused(): Promise<void> {
  if (!bgPaused) return Promise.resolve();
  return new Promise((res) => bgWaiters.push(res));
}

/** 站内导航进行中暂缓派发新的后台音频预取，避免大体积 mp3 与路由资源争抢带宽 */
export function setAudioBackgroundYield(paused: boolean): void {
  if (bgPaused === paused) return;
  bgPaused = paused;
  if (!paused && bgWaiters.length) {
    const list = bgWaiters;
    bgWaiters = [];
    for (const res of list) res();
  }
}

/** 用户点击开屏「跳过」后，把剩余核心音频后台拉取降为单路低优先级，避免堵住后续导航 */
export function throttleCoreAudioPreload(): void {
  coreThrottled = true;
}

/** 开屏核心音频预载：当前面 BGM open + 全部交互音效 FX + 全部 Ave 人声（约 1.3–1.5 MB）。
    仅拉取字节进内存缓存（不建 AudioContext、不触碰自动播放策略），提供真实字节级进度；
    点跳过后降为单路低优先级继续拉完。省流模式直接跳过。 */
export function preloadCoreAudio(
  face: Reality,
  voiceSrcs: readonly string[],
  onProgress?: (p: number) => void,
): Promise<void> {
  if (isSaveData()) {
    onProgress?.(1);
    return Promise.resolve();
  }
  if (corePreloadPromise) return corePreloadPromise;

  const seen = new Set<string>();
  const items: { src: string; loaded: number; total: number }[] = [];
  const push = (src: string, est: number) => {
    if (!src || seen.has(src)) return;
    seen.add(src);
    items.push({ src, loaded: 0, total: est });
  };

  push(url(`${face}-open`), TRACKS[track].openBytes[face]);
  push(packUrl(TRACKS[track].fx, face, 'main'), 330_000);
  for (const src of voiceSrcs) push(src, 10_500);

  if (!items.length) {
    onProgress?.(1);
    return Promise.resolve();
  }

  let highWater = 0;
  const emit = () => {
    let got = 0;
    let tot = 0;
    for (const it of items) {
      got += Math.min(it.loaded, it.total);
      tot += it.total;
    }
    const p = tot > 0 ? Math.min(1, got / tot) : 1;
    if (p > highWater) highWater = p;
    onProgress?.(highWater);
  };

  let cursor = 0;
  const worker = async (id: number) => {
    while (cursor < items.length) {
      if (coreThrottled && id > 0) break;
      if (coreThrottled) await waitIfBgPaused();
      if (cursor >= items.length) break;
      const it = items[cursor++];
      await fetchRaw(
        it.src,
        (loaded, total) => {
          if (total > 0) it.total = total;
          it.loaded = loaded;
          emit();
        },
        coreThrottled ? 'low' : undefined,
      );
      it.loaded = it.total;
      emit();
    }
  };

  const workers = Array.from({ length: Math.min(4, items.length) }, (_, id) => worker(id));
  corePreloadPromise = Promise.all(workers).then(() => {
    highWater = 1;
    onProgress?.(1);
  });
  return corePreloadPromise;
}

/** 进站后闲时静默预取两态 loop 字节（先当前面、再另一面），低优先级且导航时让路；省流模式跳过。 */
export function prefetchLoopsIdle(face: Reality): void {
  if (loopsIdleScheduled || isSaveData()) return;
  loopsIdleScheduled = true;
  const order: Reality[] = face === 'dream' ? ['dream', 'wake'] : ['wake', 'dream'];
  const start = async () => {
    if (corePreloadPromise) await corePreloadPromise;
    for (const f of order) {
      if (buf(f, 'loop')) continue;
      await waitIfBgPaused();
      await fetchRaw(url(`${f}-loop`), undefined, 'low');
    }
  };
  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (ric) ric(() => void start(), { timeout: 4200 });
  else setTimeout(() => void start(), 3000);
}

let openSrc: AudioBufferSourceNode | null = null;
let openForm: Reality = 'dream';
/** 开场源的接入点（ctx 时间 / open 里的偏移）：换面接力时算它此刻演到哪 */
let openAt: { ctx: number; offset: number } | null = null;
/** bed 时间轴：ctx 时间 bedAtCtx 处对应弧线 openDur + bedPhase（即 loop 的 bedPhase 处）。
     一般 bedPhase = 0（开场尽头接 loop 0）；开场中段被拦下换面时 > 0（按当前相位续） */
let bedAtCtx: number | null = null;
let bedPhase = 0;
let epoch: number | null = null;
let offAt: number | null = null;
let on = false;
let mixWanted = 0; // 目标醒度（reality 给的值）
let mixApplied = 0; // 实际落下的醒度（缓冲迟到时会被拦在能听到的那一面）
let duckDepth = 0;
let hidden = false;
let pollTimer: ReturnType<typeof setInterval> | 0 = 0;
let els: HTMLButtonElement[] = [];
/** 三路音量与各自「关之前」的值（点图标再打开时回到它） */
const levels: Record<Channel, number> = { bgm: 0, voice: 0, fx: 0 };
const lastLevels: Partial<Record<Channel, number>> = {};
const levelSubs = new Set<() => void>();
let voiceGain: GainNode | null = null;
let fxGain: GainNode | null = null;
let storedDurs: Partial<Record<Seg, number>> = {};
/** 本页的页面级电平（阅读页退后一档），进场时由 body[data-bgm] 定下 */
let pageGain = 1;

const mod = (a: number, b: number) => ((a % b) + b) % b;
const now = () => (ctx ? ctx.currentTime : 0);
const arcNow = () => (epoch === null ? 0 : (Date.now() - epoch) / 1000);
const buf = (form: Reality, seg: Seg) => buffers.get(`${form}-${seg}`);
/** 时长：优先用已解码的缓冲；缓冲还没到手就用存下来的值，否则算不出相位 */
const durOf = (seg: Seg, form: Reality) => buf(form, seg)?.duration ?? storedDurs[seg] ?? Infinity;
/** 两态同长（源保证；实测解码后逐条相等）。取短的那个当共同长度，防外扩 */
const openDur = () => Math.min(...FORMS.map((f) => durOf('open', f)));
const loopDur = () => Math.min(...FORMS.map((f) => durOf('loop', f)));

/* ── 取音频（优先命中开屏预载的字节缓存）──────────────── */
function load(form: Reality, seg: Seg): Promise<AudioBuffer | null> {
  const key = `${form}-${seg}`;
  const got = buffers.get(key);
  if (got) return Promise.resolve(got);
  const flying = inflight.get(key);
  if (flying) return flying;
  const mine = track;
  const p = (async () => {
    if (!ctx) return null;
    const src = url(key);
    const raw = await fetchRaw(src);
    if (!raw || !ctx) return null;
    const decoded = await ctx.decodeAudioData(raw.slice(0));
    rawAudio.delete(src);
    if (mine !== track) return null; // 取的工夫里换了曲子
    buffers.set(key, decoded);
    if (seg === 'loop') peaks.set(key, peakOf(decoded));
    if (seg === 'open' || seg === 'loop') {
      const cur = storedDurs[seg];
      if (!cur || decoded.duration < cur) {
        storedDurs[seg] = decoded.duration;
        persist();
      }
    }
    measureHeadroom();
    ensureBed(); // loop 迟到时，到了就按时间轴补进相位
    return decoded;
  })()
    .catch((e) => {
      console.warn('[sound]', e);
      return null;
    })
    .finally(() => {
      // 这一趟有结果了就从「在飞」里摘掉：成功的话 buffers 已命中，不会重取；
      // 失败（网络抖一下、ctx 还没建好）则留给下一次——否则一次失手会把这条曲子
      // 在整次来访里永久钉死成 null：音量亮着、永远不出声，只有重开才恢复。
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

/* ── 交叉余量：按实际素材峰值算，素材换了自动跟着换 ─────── */
const peaks = new Map<string, number>();
function peakOf(b: AudioBuffer) {
  let p = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    // 全样本扫描：窄峰（高频瞬态）就在相邻样本之间，跳采样会低估十个 dB
    for (let i = 0; i < d.length; i++) {
      const a = d[i] < 0 ? -d[i] : d[i];
      if (a > p) p = a;
    }
  }
  return p;
}
function measureHeadroom() {
  const pw = peaks.get('wake-loop');
  const pd = peaks.get('dream-loop');
  const known = Math.max(pw ?? 0, pd ?? 0);
  // 缺哪一态就先按已知峰值保守估（多压一点无害，压太浅会削顶）
  const a = pw ?? known;
  const b = pd ?? known;
  let depth = 0;
  for (let k = 0; k <= 32; k++) {
    const m = k / 32;
    const sum = Math.sin((m * Math.PI) / 2) * a + Math.cos((m * Math.PI) / 2) * b;
    const s = Math.sin(Math.PI * m);
    if (sum > HEAD_ROOM && s > 1e-3) depth = Math.max(depth, (sum - HEAD_ROOM) / (sum * s));
  }
  duckDepth = Math.min(0.6, depth);
}

/* ── 图：各源 → headroom → master → 输出 ───────────── */
function buildGraph() {
  if (!ctx || master) return;
  master = ctx.createGain();
  headroom = ctx.createGain();
  bedGain = ctx.createGain();
  gOpen = ctx.createGain();
  master.gain.value = 0;
  headroom.gain.value = 1;
  bedGain.gain.value = 1;
  gOpen.gain.value = 0;
  for (const f of FORMS) {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(bedGain);
    chain[f] = { gain: g, src: null };
  }
  bedGain.connect(headroom);
  gOpen.connect(headroom);
  headroom.connect(master);
  scene = ctx.createGain();
  scene.gain.value = sceneHub.level;
  master.connect(scene);
  scene.connect(ctx.destination);
  // ctx 被浏览器挂起 / 恢复（移动端来电、音频中断）时：图标要跟着说实话，
  // 该还在响的也别就此哑掉——挂着等下一次点按把它接回来
  ctx.addEventListener('statechange', () => {
    paint();
    if (on && ctx?.state === 'suspended') armUnlock();
  });
  // 人声单走一路：不吃阅读页退后量与页内演出压声，只吃自己那条音量
  voiceGain = ctx.createGain();
  voiceGain.gain.value = curve(levels.voice);
  voiceGain.connect(ctx.destination);
  // 音效同上：单走一路，不吃阅读页退后量
  fxGain = ctx.createGain();
  fxGain.gain.value = curve(levels.fx);
  fxGain.connect(ctx.destination);
}

/* ── 页内演出的压声（关于页退场：世界退去，声音一起退到无） ──────────
   与进出场的 master 分开一级：演出中途开关声音、或跑完再打开，都不会把它冲掉。
   挂在 globalThis 上：演出脚本只写一个数，不必把整个声音模块打进自己的包里。 */
const SCENE_TAU = 0.12;
const G = globalThis as typeof globalThis & { __xmScene?: { level: number; apply: (() => void) | null } };
const sceneHub = (G.__xmScene ??= { level: 1, apply: null });
sceneHub.apply = () => {
  if (ctx && scene) scene.gain.setTargetAtTime(sceneHub.level, now(), SCENE_TAU);
};

export function setSoundScene(level: number): void {
  sceneHub.level = level;
  sceneHub.apply?.();
}

/* ── Ave 的人声 ─────────────────────────────────────
   与环境声共用一个 AudioContext，音量单独一路（与环境声互不相干）：那路不为 0、ctx 在跑才出声，
   否则 Ave 只出字。她说话时环境声照常（2026-10-26 作者定：不用让开），
   人声本身不吃阅读页退后量与页内演出压声（成片电平见 design/ave-voice/render.mjs）。 */
const voiceBufs = new Map<string, Promise<AudioBuffer | null>>();
let voiceSrc: AudioBufferSourceNode | null = null;
/** Ave 的全部 clip（ave.ts 初始化时交进来）。只记着，取不取看有没有开声 */
let voicePool: readonly string[] = [];
let voiceWarming = false;

/** 此刻能不能让 Ave 出声 */
export function voiceReady(): boolean {
  return levels.voice > 0 && !!ctx && ctx.state === 'running';
}

/** 放一句人声。返回开口的 ctx 时间离现在多少毫秒（字幕据此对齐）；不能出声返回 null */
function loadVoice(c: AudioContext, src: string) {
  let p = voiceBufs.get(src);
  if (!p) {
    p = fetchRaw(src)
      .then((raw) => (raw ? c.decodeAudioData(raw.slice(0)) : null))
      .then((decoded) => {
        if (decoded) rawAudio.delete(src);
        else voiceBufs.delete(src);
        return decoded;
      })
      .catch(() => {
        // 失败不记：预取时网络抖一下，不该让这一句在整次来访里永远没声
        voiceBufs.delete(src);
        return null;
      });
    voiceBufs.set(src, p);
  }
  return p;
}

/** 先把一句人声取好、解好（连说时预取下一句，接上时不用再等网络和解码）；不能出声就什么都不做 */
export function preloadVoice(src: string): void {
  if (voiceReady() && ctx) void loadVoice(ctx, src);
}

/** 整包预取：人声一句一个文件，每句都在开口那一刻才发请求时，冷连接 + TTFB 就要
    一两秒，字幕得跟着等（原来那两三秒的空白就是这么来的）。整包只有 320 KB，
    开声后一次性取完、解好，此后任何一句都是零等待。
    没开声就不取（一个字节都不白花）；中途关掉就停下，剩下的等下次开声再取。
    串行而非并发：并发 decodeAudioData 会把主线程排满，反而拖慢马上就要说的那一句。 */
function warmVoices() {
  if (voiceWarming || !ctx || levels.voice === 0 || !voicePool.length) return;
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (net?.saveData) return; // 省流模式：不替访客花流量，用到了再取
  const c = ctx;
  voiceWarming = true;
  const run = (i: number) => {
    if (i >= voicePool.length || levels.voice === 0 || ctx !== c) {
      voiceWarming = false; // 没取完：下次开声从头补齐（已取的命中缓存，不重发）
      return;
    }
    void loadVoice(c, voicePool[i]).then(() => run(i + 1));
  };
  // 闲时起步；页面常驻动画会把纯 idle 回调饿住，故带 timeout 兜底（同 prefetchRest）
  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (ric) ric(() => run(0), { timeout: 2000 });
  else setTimeout(() => run(0), 1200);
}

/** 交上 Ave 的全部 clip，开声时整包取回来（ave.ts 在初始化时调用一次） */
export function prefetchVoices(srcs: readonly string[]): void {
  voicePool = srcs;
  if (levels.voice === 0) return;
  // ctx 还没建好（或 resume 还没落地）时 warmVoices 会直接返回，故等一次再起。
  // 这一步只确保 ctx 存在，不会越过自动播放策略把声音放出来。
  warmVoices();
  if (!voiceWarming) void ensureCtx().then(() => warmVoices());
}

/** 放一句人声。返回开口的 ctx 时间离现在多少毫秒（字幕据此对齐）；不能出声返回 null。
    maxWaitMs：最多等这么久（预取还没到手时）。超时返回 null 并且**不再补放**——
    声音晚到、字已经走完了，那两样就对不上，不如这一回安静。
    取回来的 buffer 照样留在缓存里，下一次开口就是即时的。 */
export async function playVoice(
  src: string,
  maxWaitMs = Infinity,
): Promise<{ delayMs: number; stop: () => void } | null> {
  if (!voiceReady() || !ctx) return null;
  const c = ctx;
  const loading = loadVoice(c, src);
  let timer = 0;
  const b =
    maxWaitMs === Infinity
      ? await loading
      : await Promise.race([
          loading,
          new Promise<null>((r) => {
            timer = window.setTimeout(() => r(null), maxWaitMs);
          }),
        ]);
  clearTimeout(timer);
  if (!b || !voiceReady() || !ctx) return null;
  stopVoice();
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(voiceGain ?? ctx.destination);
  const at = now() + 0.04;
  s.start(at);
  s.onended = () => {
    if (voiceSrc === s) voiceSrc = null;
  };
  voiceSrc = s;
  return { delayMs: (at - now()) * 1000, stop: () => s === voiceSrc && stopVoice() };
}

function stopVoice() {
  if (!voiceSrc || !ctx) return;
  try {
    voiceSrc.stop();
  } catch {
    /* 已停 */
  }
  voiceSrc = null;
}

/* ── 交互音效（FX）─────────────────────────────────────
   与环境声 / Ave 共用同一个 AudioContext，单独一路 fxGain 直出。
   素材按「曲子的调 × 昼夜」成包（见 src/data/fx-assets.ts）：同一个名字有几条不同的碰法，轮着挑、不连着重复；
   没开声（levels.fx === 0）一个字节都不解；开启后先解眼前这一面，再解另一面，离站那几段排在最后。
   每条的轻重做在成片里（synth.py 的 LEVEL），这里的 gain 只用来说「这一处比平常轻 / 重」。 */
type Pack = 'main' | 'exit';
const packUrl = (key: FxKey, face: Reality, pack: Pack) => `${DIR}/fx/${key}-${face}-${pack}.bin?v=${FX_VERSION}`;
const fxBufs = new Map<string, AudioBuffer[]>(); // `${调}-${面}-${名字}`
const fxInflight = new Map<string, Promise<void>>();
const fxLastAt = new Map<FxId, number>();
const fxLastTake = new Map<string, number>();
let fxWarming = false;
let flipFxSrc: AudioBufferSourceNode | null = null;

const FX_THROTTLE: Partial<Record<FxId, number>> = {
  hover: 110,
  'sec-articles': 130,
  'sec-moments': 130,
  'sec-projects': 130,
  'ring-tick': 32,
  confirm: 60,
  tap: 45,
  back: 45,
  outlink: 60,
};

function loadPack(c: AudioContext, key: FxKey, face: Reality, pack: Pack): Promise<void> {
  const name = `${key}-${face}-${pack}`;
  let p = fxInflight.get(name);
  if (!p) {
    const src = packUrl(key, face, pack);
    p = (async () => {
      const raw = await fetchRaw(src);
      if (!raw) throw new Error(src);
      for (const [id, cuts] of Object.entries(FX_INDEX[name])) {
        const list = await Promise.all(cuts.map(([at, len]) => c.decodeAudioData(raw.slice(at, at + len))));
        fxBufs.set(`${key}-${face}-${id}`, list);
      }
      rawAudio.delete(src);
    })().catch((e) => {
      fxInflight.delete(name); // 这次没取到：留给下一次
      console.warn('[sound]', e);
    });
    fxInflight.set(name, p);
  }
  return p;
}

function warmFx() {
  if (fxWarming || !ctx || levels.fx === 0 || isSaveData()) return;
  const c = ctx;
  fxWarming = true;
  const run = async () => {
    const { fx } = TRACKS[track];
    const near = getReality();
    const far: Reality = near === 'wake' ? 'dream' : 'wake';
    for (const [face, pack] of [[near, 'main'], [far, 'main'], [near, 'exit'], [far, 'exit']] as [Reality, Pack][]) {
      if (levels.fx === 0 || ctx !== c || TRACKS[track].fx !== fx) break;
      await loadPack(c, fx, face, pack);
    }
    fxWarming = false;
  };
  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (ric) ric(() => void run(), { timeout: 1200 });
  else setTimeout(() => void run(), 600);
}

/* ── 离站的门：几段长声，可以从中间接起、可以循环、可以随时收掉 ── */
export interface Voice {
  stop: (fade?: number) => void;
}
/** offset：从这一段的第几秒接起（画面已经走到哪，声音就从哪接）。素材迟到时按迟了多久往后跳，始终和画面对着 */
export function playExit(id: ExitClip, o: { offset?: number; loop?: boolean; fadeIn?: number } = {}): Voice | null {
  if (levels.fx === 0 || !ctx || !fxGain) return null;
  const c = ctx;
  const out = fxGain;
  const key = TRACKS[track].fx;
  const face = getReality();
  const t0 = performance.now();
  let dead = false;
  let src: AudioBufferSourceNode | null = null;
  let g: GainNode | null = null;
  const go = () => {
    const b = fxBufs.get(`${key}-${face}-${id}`)?.[0];
    const at = (o.offset ?? 0) + (o.loop ? 0 : (performance.now() - t0) / 1000);
    if (dead || !b || c.state !== 'running' || at >= b.duration) return;
    src = c.createBufferSource();
    g = c.createGain();
    src.buffer = b;
    src.loop = !!o.loop;
    const f = Math.max(o.fadeIn ?? 0, at > 0.005 ? 0.03 : 0); // 从中间接起时抹掉切口
    g.gain.setValueAtTime(f ? 0 : 1, c.currentTime);
    if (f) g.gain.linearRampToValueAtTime(1, c.currentTime + f);
    src.connect(g).connect(out);
    src.start(0, at);
  };
  if (fxBufs.has(`${key}-${face}-${id}`)) go();
  else void loadPack(c, key, face, 'exit').then(go);
  return {
    stop(fade = 0.06) {
      dead = true;
      if (!src || !g) return;
      g.gain.cancelScheduledValues(c.currentTime);
      g.gain.setTargetAtTime(0, c.currentTime, fade / 3);
      src.stop(c.currentTime + fade * 2);
    },
  };
}

export interface FxOpts {
  /** 随机微变播放速率（±jitter，例如 0.015 = ±1.5%） */
  jitter?: number;
  /** 本次触发相对音量（默认 1） */
  gain?: number;
  /** 立体声微偏（-1..1，默认 0） */
  pan?: number;
  /** 覆盖默认节流间隔（ms） */
  throttleMs?: number;
  /** 缓冲尚未解码时最多等待多少 ms（悬停/刻度默认 0 = 不补播迟到音） */
  waitMs?: number;
}

function fireFxBuffer(c: AudioContext, id: FxId, b: AudioBuffer, opts: FxOpts) {
  if (!fxGain || levels.fx === 0 || c.state !== 'running') return;
  // 连续切换昼夜时收掉上一条换面音，避免叠糊
  if (id === 'flip-dream' || id === 'flip-wake') {
    if (flipFxSrc) {
      try {
        flipFxSrc.stop();
      } catch {
        /* 已停 */
      }
      flipFxSrc = null;
    }
  }
  const src = c.createBufferSource();
  src.buffer = b;
  if (opts.jitter) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * opts.jitter;

  let tail: AudioNode = src;
  if (opts.gain !== undefined && Math.abs(opts.gain - 1) > 0.01) {
    const g = c.createGain();
    g.gain.value = clamp(opts.gain, 0, 1.2);
    tail.connect(g);
    tail = g;
  }
  if (opts.pan && Math.abs(opts.pan) > 0.02 && typeof c.createStereoPanner === 'function') {
    const p = c.createStereoPanner();
    p.pan.value = clamp(opts.pan, -0.6, 0.6);
    tail.connect(p);
    tail = p;
  }
  tail.connect(fxGain);
  src.start();
  if (id === 'flip-dream' || id === 'flip-wake') {
    flipFxSrc = src;
    src.onended = () => {
      if (flipFxSrc === src) flipFxSrc = null;
    };
  }
}

/** 播放一条交互音效。音效路关闭或音频上下文未运行时静默跳过。 */
export function playFx(id: FxId, opts: FxOpts = {}): void {
  if (levels.fx === 0 || !ctx || ctx.state !== 'running' || !fxGain) return;
  const throttle = opts.throttleMs ?? FX_THROTTLE[id] ?? 0;
  const tNow = performance.now();
  if (throttle > 0 && tNow - (fxLastAt.get(id) ?? -Infinity) < throttle) return;
  fxLastAt.set(id, tNow);

  const c = ctx;
  const key = TRACKS[track].fx;
  // 换面那两条用要去的那一面的空间（触发时面还没翻过去）
  const face: Reality = id === 'flip-dream' ? 'dream' : id === 'flip-wake' ? 'wake' : getReality();
  const name = `${key}-${face}-${id}`;
  const take = () => {
    const list = fxBufs.get(name);
    if (!list) return null;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === fxLastTake.get(id)) i = (i + 1) % list.length;
    fxLastTake.set(id, i);
    return list[i];
  };
  const cached = take();
  if (cached) {
    fireFxBuffer(c, id, cached, opts);
    return;
  }
  const waitMs = opts.waitMs ?? (id === 'hover' || id === 'ring-tick' || id.startsWith('sec-') ? 0 : 240);
  const loading = loadPack(c, key, face, 'main');
  if (waitMs <= 0) return;
  void loading.then(() => {
    if (performance.now() - tNow > waitMs) return;
    const b = take();
    if (b && ctx === c && c.state === 'running' && levels.fx > 0) fireFxBuffer(c, id, b, opts);
  });
}

/* ── 混合（等功率）+ 余量 + 悬停 ───────────────────── */
function applyMix(m: number, tau = MIX_TAU) {
  const w = chain.wake;
  const d = chain.dream;
  if (!ctx || !w || !d || !headroom) return;
  const t = now();
  w.gain.gain.setTargetAtTime(Math.sin((m * Math.PI) / 2), t, tau);
  d.gain.gain.setTargetAtTime(Math.cos((m * Math.PI) / 2), t, tau);
  headroom.gain.setTargetAtTime(
    (1 - duckDepth * Math.sin(Math.PI * m)) * (hidden ? HIDDEN_DUCK : 1),
    t,
    tau,
  );
}
/** 目标那一态的 loop 还没到：先留在还听得到的那一面，别把声音换进虚空 */
function availableMix(m: number) {
  const want: Reality = m >= 0.5 ? 'wake' : 'dream';
  const other: Reality = want === 'wake' ? 'dream' : 'wake';
  if (chain[want]?.src || !chain[other]?.src) return m;
  return want === 'wake' ? 0 : 1;
}
function setMix(m: number) {
  const applied = availableMix(m);
  mixApplied = applied;
  applyMix(applied, applied === m ? MIX_TAU : LATE_GLIDE);
}

/* ── 时间轴 ───────────────────────────────────────── */
function startLoop(form: Reality, at: number, offset: number) {
  const c = chain[form];
  const b = buf(form, 'loop');
  if (!ctx || !c || !b) return;
  stopLoop(form);
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.loop = true;
  src.loopStart = 0;
  src.loopEnd = b.duration;
  src.connect(c.gain);
  src.start(at, mod(offset, b.duration));
  c.src = src;
  paint();
}
function stopLoop(form: Reality) {
  const c = chain[form];
  if (!c?.src) return;
  const src = c.src;
  c.src = null;
  try {
    src.stop();
  } catch {
    /* 已停 */
  }
  src.disconnect();
  paint();
}
/** 两条 loop 都追上 bed 时间轴；缓冲迟到就等它到（相位由时间轴推出）。
    bed 起点在弧线定下来时就预排好（at 落在未来就原样排上，音频钟准点起音），
    轮询只补迟到的缓冲——接缝处不靠运气，没有空档。 */
function ensureBed() {
  if (!ctx || bedAtCtx === null) return;
  for (const f of FORMS) {
    if (chain[f]?.src || !buf(f, 'loop')) continue;
    const at = Math.max(bedAtCtx, now() + 0.06);
    startLoop(f, at, bedPhase + Math.max(0, at - bedAtCtx));
  }
}
/** 把 bed 时间轴挪到「ctx 时间 at 处 = 弧线 arcPos 处」（提前切掉开场时用）。
    arcPos 落在 open 段内的部分折进 loop 相位（bedPhase） */
function anchorBed(at: number, arcPos: number) {
  epoch = Date.now() + (at - now()) * 1000 - arcPos * 1000;
  bedPhase = Math.max(0, arcPos - openDur());
  persist();
}
/** 从弧线当前所在的位置接入：开场里就接着放 open，过了就直接落 bed */
function startFromArc() {
  if (!ctx || !gOpen) return;
  const a = arcNow();
  const od = openDur();
  if (Number.isFinite(od) && a < od && !openSrc) {
    const b = buf(getReality(), 'open');
    if (b) {
      openForm = getReality();
      // 重进开场＝旧 bed 作废（arc < openDur 时还在响的 bed 一定是上一次弧线的）
      for (const f of FORMS) stopLoop(f);
      const at = now() + 0.06;
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.connect(gOpen);
      src.start(at, a);
      openAt = { ctx: at, offset: a };
      src.onended = () => {
        if (openSrc === src) {
          openSrc = null;
          openAt = null;
        }
      };
      openSrc = src;
      paint();
      gOpen.gain.cancelScheduledValues(at);
      gOpen.gain.setValueAtTime(0, at);
      gOpen.gain.linearRampToValueAtTime(1, at + FADE_IN);
      bedPhase = 0;
      bedAtCtx = at + (od - a); // 开场尽头正好落在 loop 的 0
      ensureBed(); // bed 当场预排到尽头那个采样点
      return;
    }
  }
  // 直接落 bed：相位由时间轴推出
  const off = Number.isFinite(od) && Number.isFinite(loopDur()) ? a - od : 0;
  bedPhase = 0;
  bedAtCtx = now() + 0.06 - off;
  ensureBed();
}
function stopOpen(fade: number, stopAt = now()) {
  const src = openSrc;
  if (!ctx || !gOpen || !src) return;
  openSrc = null;
  openAt = null;
  const t = now();
  gOpen.gain.cancelScheduledValues(t);
  if (fade > 0) {
    // τ = fade/3 ⇒ fade*2 处已落到 e⁻⁶ ≈ 0.2%，此时停源不留咔
    gOpen.gain.setTargetAtTime(0, t, Math.max(0.05, fade / 3));
    src.stop(stopAt + fade * 2);
  } else {
    // 硬停：只用于内容由 bed 同相位续上的接力，音乐不多淡一笔
    src.stop(stopAt);
  }
  setTimeout(() => src.disconnect(), Math.max(0, stopAt - t) * 1000 + fade * 2000 + 300);
}

/* ── 播放生命周期 ─────────────────────────────────── */
async function startPlayback() {
  if (!ctx) return;
  const form = getReality();
  void load(form, 'loop'); // loop 永远要，先并行起步
  // 只有真要演开场（弧线还在 open 段内）才等 open；否则等 loop 到手再出声，
  // 免得淡入追上一片空场（站内换页时开场多半已经演过了）
  if (arcNow() < openDur()) await load(form, 'open');
  else await load(form, 'loop');
  if (!on || !ctx) return;
  mixWanted = mixApplied = form === 'wake' ? 1 : 0;
  const t = now();
  master?.gain.cancelScheduledValues(t);
  master?.gain.setTargetAtTime(pageGain * curve(levels.bgm), t, FADE_IN / 3);
  bedGain?.gain.cancelScheduledValues(t);
  bedGain?.gain.setTargetAtTime(1, t, 0.2);
  applyMix(mixApplied, 0.4);
  startFromArc();
  startPoll();
  prefetchRest();
  paint();
}

/** 关声：master 直接淡出（open / loop 一起收），随后停源挂起。
    挂的是 master 而非 bed，所以开场演到一半关声也是同一条淡出。 */
function haltPlayback() {
  stopPoll();
  if (!ctx) return;
  stopOpen(0.4);
  const t = now();
  master?.gain.cancelScheduledValues(t);
  master?.gain.setTargetAtTime(0, t, FADE_OUT / 3);
  setTimeout(
    () => {
      if (on) return;
      for (const f of FORMS) stopLoop(f);
      bedAtCtx = null;
      suspendIfIdle();
    },
    FADE_OUT * 2000 + 250,
  );
}

/** 等 resume() 有个结果：它可能既不 resolve 也不 reject。
    没有用户激活时 Chrome 就是如此（实测这一次加载里挂十几秒、之后访客点了页面也不动），
    原先 await 它就把整个 turnOn 卡死在这里：音量记着、界面亮着，实际一个源都没建、
    一个字节都没取，也永远走不到 armUnlock——「关一下再打开」才有声正是这个来由。
    所以 resume() 只当一个「差不多该好了」的信号，判定一律看 ctx.state。 */
const RESUME_WAIT_MS = 600;
function settleResume(c: AudioContext): Promise<void> {
  return new Promise((done) => {
    let fin = false;
    const end = () => {
      if (fin) return;
      fin = true;
      clearTimeout(timer);
      c.removeEventListener('statechange', onState);
      done();
    };
    const onState = () => {
      if (c.state === 'running') end();
    };
    const timer = window.setTimeout(end, RESUME_WAIT_MS);
    c.addEventListener('statechange', onState);
    c.resume().then(end, end);
  });
}

/** 建好图、把 ctx 跑起来；被自动播放策略拦下返回 false */
async function ensureCtx(): Promise<boolean> {
  if (!ctx) {
    // 不锁采样率：iOS 的实际输出率随路由漂移（蓝牙 44.1k、语音会话残留等），
    // 锁 48k 就得走 WebKit 的实时重采样——那是出名的失真路径（WebKit Bug 154538，
    // 症状即「声音变成很小的杂音」）。默认创建让 ctx 跟着设备走，decodeAudioData
    // 会把 48k 素材对齐到 ctx 率（Core Audio 离线重采样，质量可靠），全程零实时重采样。
    ctx = new AudioContext();
    buildGraph();
  }
  if (ctx.state !== 'running') await settleResume(ctx);
  return ctx.state === 'running';
}

/** 环境声、人声、音效三路全关：ctx 挂起，不空转 */
function suspendIfIdle() {
  if (!on && levels.voice === 0 && levels.fx === 0) ctx?.suspend().catch(() => {});
}

async function turnOn() {
  on = true;
  // 关了太久（> OFF_RESET_MS）再打开：旧的弧线弃掉，从零点重来（开场重演）；
  // 关一下就回来则接着原相位续上，不打断
  if (offAt !== null && Date.now() - offAt > OFF_RESET_MS) {
    epoch = Date.now();
    bedAtCtx = null;
  }
  offAt = null;
  persist();
  if (!(await ensureCtx())) {
    on = false; // 被自动播放策略拦下：音量照旧记着，等访客第一次点按或敲键再接上
    armUnlock();
    persist();
    paint();
    return;
  }
  if (!on || levels.bgm === 0) return; // 等许可的工夫里又被拉回 0
  paint();
  if (epoch === null) epoch = Date.now();
  await startPlayback();
}

function turnOff() {
  on = false;
  offAt = Date.now();
  persist();
  paint();
  haltPlayback();
}

/** 换一首曲子：淡出、换素材、从新曲子的开场重来；音效的调一起换。没在放就只记下 */
export function setTrack(id: TrackId): void {
  if (id === track) return;
  const t0 = now();
  try {
    localStorage.setItem(TRACK_KEY, id);
  } catch {
    /* 存不下就只管这一次 */
  }
  track = id;
  buffers.clear();
  inflight.clear();
  peaks.clear();
  storedDurs = {};
  stopPoll();
  bedAtCtx = null;
  if (levels.fx > 0) warmFx();
  if (!on) {
    // 没在放（或刚关、旧曲子还在淡出）：立刻收干净，下次打开就是新曲子的开场
    stopOpen(0.05);
    master?.gain.cancelScheduledValues(t0);
    master?.gain.setTargetAtTime(0, t0, 0.03);
    FORMS.forEach((f) => stopLoop(f));
    epoch = null;
    offAt = null;
    paint();
    return;
  }
  stopOpen(0.4);
  const old = FORMS.map((f) => chain[f]?.src);
  const t = now();
  if (on) master?.gain.setTargetAtTime(0, t, FADE_OUT / 3);
  setTimeout(() => {
    if (track !== id) return;
    FORMS.forEach((f, i) => chain[f]?.src === old[i] && stopLoop(f));
    epoch = Date.now();
    offAt = null;
    persist();
    if (on) void startPlayback();
  }, FADE_OUT * 1000);
  paint();
}
export function getTrack(): TrackId {
  return track;
}
/** 放这一首：没开声就一起打开 */
export function playTrack(id: TrackId): void {
  setTrack(id);
  if (levels.bgm === 0) toggleLevel('bgm');
}
/** 曲子的频谱（在音量与进出场之前取，形状不随音量变）。声音图还没建就是 null */
let bgmAn: AnalyserNode | null = null;
export function bgmAnalyser(): AnalyserNode | null {
  if (!ctx || !headroom) return null;
  if (!bgmAn) {
    bgmAn = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0.55 });
    headroom.connect(bgmAn);
  }
  return bgmAn;
}

/* ── 三路音量 ─────────────────────────────────────── */
/** 浏览器没给播放许可：等页面上第一次点按 / 敲键（这些才算用户激活）再把记着的音量接上 */
let unlockArmed = false;
/** 自动补试的次数上限：有激活却仍然起不来时，别在定时器里来回空转 */
let unlockRetries = 0;
function armUnlock() {
  if (unlockArmed) return;
  unlockArmed = true;
  const evs = ['pointerup', 'keydown', 'touchend'] as const;
  const go = () => {
    for (const e of evs) removeEventListener(e, go, true);
    unlockArmed = false;
    if (levels.bgm > 0 && !on) void turnOn();
    // on 还亮着却挂起了（移动端来电、系统中断把 ctx 掐停）：源与时间轴都还在音频钟上，
    // 只要把 ctx 跑起来就接着响，不重排时间轴
    else if (on) void ensureCtx().then(paint);
    if (levels.voice > 0) void ensureCtx().then((ok) => (ok ? warmVoices() : null)).then(paint);
    if (levels.fx > 0) void ensureCtx().then((ok) => (ok ? warmFx() : null)).then(paint);
  };
  for (const e of evs) addEventListener(e, go, true);
  // 进页时就已经有用户激活（访客点得比这里的判定还快，激活被那一次用掉了）：
  // 不必再等下一次点击，稍后自己补试一回
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua?.hasBeenActive && unlockRetries < 3) {
    unlockRetries++;
    setTimeout(() => {
      if (unlockArmed) go();
    }, 120);
  }
}

export function getLevel(ch: Channel): number {
  return levels[ch];
}
/** 这一路是不是「开着」——图标的第三态（起伏 / 呼吸）由它驱动。
    说的是这一路的状态，不是电平表：曲子还在缓冲时照样起伏，Ave 没开口时亮面也照常呼吸，
    音效还没有素材也是如此（作者 2026-10-28 定：三路一个标准，不按「此刻真有样本在流」）。
    要判断「此刻真的有没有出声」是另一回事，见 isSounding()。 */
export function isLive(ch: Channel): boolean {
  return levels[ch] > 0;
}
/** 此刻真的在出声吗（音量 > 0、浏览器给了许可、且源已经在跑）。
    不进图标，留给调试与以后的电平指示用。 */
export function isSounding(ch: Channel): boolean {
  const running = !!ctx && ctx.state === 'running';
  if (ch === 'bgm') {
    const sounding = !!openSrc || !!chain.wake?.src || !!chain.dream?.src;
    return on && running && sounding;
  }
  return levels[ch] > 0 && running;
}
/** 音量或在不在响变了就叫一声；返回取消订阅 */
export function onLevels(cb: () => void): () => void {
  levelSubs.add(cb);
  return () => levelSubs.delete(cb);
}
/** 拖到 0 时记下拖之前的值：点图标再打开回到它 */
export function rememberLevel(ch: Channel, v: number): void {
  if (v > 0) {
    lastLevels[ch] = v;
    saveLevels();
  }
}

export function setLevel(ch: Channel, value: number): void {
  const v = value < 0.01 ? 0 : Math.min(1, value);
  const prev = levels[ch];
  if (v === prev) return;
  levels[ch] = v;
  if (v > 0) lastLevels[ch] = v;
  saveLevels();
  if (ch === 'bgm') {
    if (v > 0 && !on) void turnOn();
    else if (v === 0 && on) turnOff();
    else if (on && master) master.gain.setTargetAtTime(pageGain * curve(v), now(), LEVEL_TAU);
  } else if (ch === 'voice') {
    if (v > 0) {
      void ensureCtx().then((ok) => {
        if (!ok) return armUnlock();
        voiceGain?.gain.setTargetAtTime(curve(levels.voice), now(), LEVEL_TAU);
        warmVoices(); // 人声这路一开就把整包取回来，头一句不必再等网络
        paint();
        // 人声从没有到有：叫 Ave 一声（台词 voice-hello）
        if (prev === 0 && levels.voice > 0) dispatchEvent(new CustomEvent('xm:ave', { detail: { name: 'voice-on' } }));
      });
    } else {
      stopVoice();
      if (voiceGain) voiceGain.gain.setTargetAtTime(0, now(), LEVEL_TAU);
      suspendIfIdle();
    }
  } else if (ch === 'fx') {
    if (v > 0) {
      void ensureCtx().then((ok) => {
        if (!ok) return armUnlock();
        fxGain?.gain.setTargetAtTime(curve(levels.fx), now(), LEVEL_TAU);
        warmFx();
        paint();
        // 音效从 0 拉起：放一条轻柔启封应答音（与 Ave 的 voice-hello 呼应）
        if (prev === 0 && levels.fx > 0) playFx('unlock', { waitMs: 800 });
      });
    } else {
      if (fxGain) fxGain.gain.setTargetAtTime(0, now(), LEVEL_TAU);
      suspendIfIdle();
    }
  }
  paint();
}

/** 点图标：响着就关（记下当前值），关着就回到上一次的值 */
export function toggleLevel(ch: Channel): void {
  if (levels[ch] > 0) {
    lastLevels[ch] = levels[ch];
    setLevel(ch, 0);
  } else setLevel(ch, lastLevels[ch] || LEVEL_DEFAULT[ch]);
}

function saveLevels() {
  try {
    localStorage.setItem(MIX_KEY, JSON.stringify({ ...levels, last: lastLevels }));
  } catch {
    /* 存不下就只管这一次 */
  }
}
function loadLevels() {
  try {
    const rec = JSON.parse(localStorage.getItem(MIX_KEY) ?? 'null') as
      | (Partial<Record<Channel, number>> & { last?: Partial<Record<Channel, number>> })
      | null;
    if (!rec) return;
    const ok = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1;
    for (const c of CHANNELS) {
      if (ok(rec[c])) levels[c] = rec[c];
      if (ok(rec.last?.[c])) lastLevels[c] = rec.last[c];
    }
  } catch {
    /* 读不到就都从 0 起 */
  }
}

/** 闲时把另一态的 loop 取回来（换面要交叉，到时才取就晚了）。页面常驻动画会把
    requestIdleCallback 饿住，故带 timeout 兜底，再补一道定时器；load 自身去重。 */
function prefetchRest() {
  const later = () => {
    for (const f of FORMS) void load(f, 'loop');
  };
  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (ric) ric(later, { timeout: 2500 });
  else setTimeout(later, 1500);
  setTimeout(later, 3000);
}

/* ── 醒度跟手：长按那两秒里，声音与线一起走 ────────────── */
function startPoll() {
  stopPoll();
  pollTimer = setInterval(() => {
    if (!ctx || !on || ctx.state !== 'running') return;
    ensureBed();
    const m = clamp(wakeMix(), 0, 1);
    if (Math.abs(m - mixWanted) > 0.008) {
      mixWanted = m;
      setMix(m);
    }
    // 开场还在演、人已换到对面：
    // intro 段内 → 收掉开场，bed 从 loop 0 接上（这半段弧线抹掉）；
    // 已在开场自带的 loop 一遍里 → bed 按当前相位无缝续上（弧线向后挪一整个 loop），
    // 音乐不回头、不重播刚听过的那一段
    if (openSrc && Math.abs(mixWanted - (openForm === 'wake' ? 1 : 0)) > 0.55) {
      const at = now() + 0.5;
      const pos = openAt ? openAt.offset + (at - openAt.ctx) : arcNow();
      const { seam } = TRACKS[track];
      if (pos < seam) {
        stopOpen(0.45);
        anchorBed(at, openDur());
      } else {
        stopOpen(0, at);
        anchorBed(at, openDur() + mod(pos - seam, loopDur()));
      }
      for (const f of FORMS) stopLoop(f); // 预排的 bed 作废，按新锚点重排
      bedAtCtx = at;
      ensureBed();
      persist();
    }
  }, MIX_POLL);
}
function stopPoll() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = 0;
}

/* ── 存储与外观 ───────────────────────────────────── */
function persist() {
  if (epoch === null) return;
  const rec: Stored = { on, epoch, track };
  if (offAt !== null) rec.offAt = offAt;
  if (storedDurs.open || storedDurs.loop) {
    rec.durs = { open: storedDurs.open, loop: storedDurs.loop };
  }
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(rec));
  } catch {
    /* 隐私模式静默 */
  }
}
function paint() {
  // html[data-sound="on"]：有三路里任一路开着（工具栏图标、样张的弦据此起伏、微章亮 ON）。
  // 说的是「开着」，不是「此刻真有样本在流」——见 isLive / isSounding 的分工
  if (CHANNELS.some(isLive)) document.documentElement.dataset.sound = 'on';
  else delete document.documentElement.dataset.sound;
  for (const b of els) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  for (const cb of levelSubs) cb();
}

/* ── 初始化 ───────────────────────────────────────── */
export function initSound(): void {
  // 可能不止一颗（样式预览页把它当样张又摆了一份）：都接上，状态由 html[data-sound] 统一驱动
  // 旧的单颗开关（只剩样式预览页的样张）：开关环境声那一路
  els = [...document.querySelectorAll<HTMLButtonElement>('[data-sound-toggle]')];
  hidden = document.hidden;
  pageGain = document.body.dataset.bgm === 'reading' ? 10 ** (READING_TRIM_DB / 20) : 1;
  loadLevels();
  try {
    const t = localStorage.getItem(TRACK_KEY);
    if (t && t in TRACKS) track = t as TrackId;
  } catch {
    /* 读不到就用默认那首 */
  }

  for (const b of els) b.addEventListener('click', () => toggleLevel('bgm'));
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    if (ctx && on) applyMix(mixApplied, HIDDEN_TAU);
  });
  addEventListener('pagehide', persist);

  if (import.meta.env.DEV) {
    let probeNode: AnalyserNode | null = null;
    (window as unknown as { __sound?: unknown }).__sound = {
      state: () => ({
        on,
        levels: { ...levels },
        ctx: ctx?.state ?? null,
        arc: +arcNow().toFixed(2),
        mix: +mixApplied.toFixed(3),
        duck: +duckDepth.toFixed(3),
        loaded: [...buffers.keys()],
        loops: FORMS.map((f) => `${f}:${chain[f]?.src ? 'run' : '-'}`),
        /* 真实落下的值（gain 参数），与 mix 的目标值区分开看 */
        gains: FORMS.map((f) => +(chain[f]?.gain.gain.value ?? 0).toFixed(3)),
        head: +(headroom?.gain.value ?? 0).toFixed(3),
        master: +(master?.gain.value ?? 0).toFixed(4),
        scene: +(scene?.gain.value ?? 1).toFixed(3),
        pageGain: +pageGain.toFixed(4),
        bed: +(bedGain?.gain.value ?? 0).toFixed(3),
        open: +(gOpen?.gain.value ?? 0).toFixed(3),
        bedIn: bedAtCtx === null ? null : +(bedAtCtx - now()).toFixed(2),
        bedPhase: +bedPhase.toFixed(3),
        offFor: offAt === null ? null : +((Date.now() - offAt) / 1000).toFixed(2),
        /* Ave 人声与交互音效整包预取进度 */
        voices: `${voiceBufs.size}/${voicePool.length}`,
        voicesWarming: voiceWarming,
        track,
        fx: fxBufs.size,
        fxWarming,
        rawCached: rawAudio.size,
      }),
      playFx,
      setTrack,
      /* 量输出端实际电平：只看调度不算数，要看到样本在流 */
      probe: async (ms = 320) => {
        if (!ctx || !master) return null;
        if (!probeNode) {
          probeNode = ctx.createAnalyser();
          probeNode.fftSize = 2048;
          master.connect(probeNode);
        }
        const buf = new Float32Array(probeNode.fftSize);
        let peak = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < ms) {
          probeNode.getFloatTimeDomainData(buf);
          for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
          await new Promise((r) => setTimeout(r, 25));
        }
        return { peak: +peak.toFixed(5), peakDb: peak > 0 ? +(20 * Math.log10(peak)).toFixed(2) : -Infinity };
      },
    };
  }

  // 弧线（相位）只记在这次来访里；音量跨来访记着。
  // 记着的音量不为 0 就试着接上：浏览器若拦（这一页还没有用户激活），等第一次点按 / 敲键
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) {
      const rec = JSON.parse(raw) as Stored;
      if (rec.track === track) {
        epoch = rec.epoch;
        offAt = rec.offAt ?? null;
        storedDurs = { open: rec.durs?.open || undefined, loop: rec.durs?.loop || undefined };
      }
    }
  } catch {
    /* 隐私模式静默 */
  }
  if (levels.bgm > 0) void turnOn();
  if (levels.voice > 0)
    void ensureCtx().then((ok) => {
      if (!ok) return armUnlock();
      warmVoices();
      paint();
    });
  if (levels.fx > 0)
    void ensureCtx().then((ok) => {
      if (!ok) return armUnlock();
      warmFx();
      paint();
    });
  paint();
}
