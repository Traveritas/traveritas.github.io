/* ─────────────────────────────────────────────────────────────
   离站：外链不直接跳走，走 NEXUS 那扇门的九拍，到第七拍停住，问一句「留下 / 前往」。
   · 画面是三种独立的效果（exit-fx.js：蚀 / 光隙 / 层层），洗牌着轮；全是「走到哪」的函数，所以能原样倒放。
   · 留下 / Esc：画面和声音从此刻一起倒回，最后一声落在原来的链接上。点空白不取消。
   · 前往：走完最后两拍，化白，在当前页跳转。浏览器后退回来（bfcache）时从白里倒着走回原页。
   · 同一次来访里去过的站点不再停（设置里可改成每次都问）；带修饰键 / 中键照旧开新标签，不经过这里；RSS 不走这里。
   · 去 NEXUS 是单独的一种（nexus-fx.js：地面躺下来成了原野），不进洗牌、每次都停；停住的那一幕就是门。
     站内链接写 /gate/：有这套就地演，没有（无 JS / 无 WebGL2）就真的走到 /gate/ 那一页。直接打开 /gate/ 也演到停住，留下 = 回主页。
   · 减弱动态：不演效果，只淡入停住的那一幕。没有画布（WebGL2 不可用）时整件事不插手，链接照常走。
   原型与取舍：design/mocks/exit-door/
   ───────────────────────────────────────────────────────────── */
import { navigate } from 'astro:transitions/client';
import { currentLang, stripLang, withLang } from '../lib/i18n';
import { createExit } from './exit-fx.js';
import { createNexusFx } from './nexus-fx.js';
import { motionReduce } from './lib';
import { playExit, setSoundScene, type Voice } from './sound';

const BEAT = 0.12;
const HOLD = 7 * BEAT;
const END = 9 * BEAT + 0.26;
/** 各效果下地面每一拍的格子倍数 */
const COARSE = [
  [1, 2, 3, 3, 4, 5, 5, 6, 8],
  [1, 2, 3, 5, 8, 12, 18, 26, 40],
  [1, 1, 2, 2, 3, 3, 4, 5, 6],
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const FADE = 0.26; // 正文退开用多久
/** 去 NEXUS 的那一种 */
const NEXUS = 3;
const NEXUS_HREF = '/nexus/?from=blog';
const BEEN_KEY = 'xm-out';
/** 设置里的「外链」：没存 = 同一站点只问一次；'always' = 每次都问 */
const ASK_KEY = 'xm-exit-ask';

type Mode = 'idle' | 'in' | 'hold' | 'out' | 'gone' | 'back';
const html = document.documentElement;
const mqReduce = motionReduce;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

let fx: ReturnType<typeof createExit> | null = null;
let nx: ReturnType<typeof createNexusFx> | null = null;
let direct = false; // 直接打开的 /gate/：身后没有原来那一页
let painted = ''; // 地面上一次画时的画布尺寸
let clean = false; // 手里那张地面是正文退完以后的，可以一直用
let covered = false; // 这一帧地面没有重画
let canvas: HTMLCanvasElement | null = null;
let failed = false;
let warmDone = false;
const warmedFx = [false, false, false];
let warmedFont = false;
let warmedNx = false;
let warmProgress: ((p: number) => void) | null = null;
let warmResolve: (() => void) | null = null;
let warmPromise: Promise<void> | null = null;

let mode: Mode = 'idle';
let t = 0; // 门走到第几秒
let h = 0; // 停着时的漂移
let fade = 1; // 减弱动态：只用淡入淡出
let m = 0;
let link: HTMLAnchorElement | null = null;
let href = '';
let host = '';
let nonstop = false;
let from: [number, number] = [0, 0];
let last = 0;
let press: [number, number] = [innerWidth / 2, innerHeight / 2];
let one: Voice | null = null;
let loop: Voice | null = null;
let shutTimer = 0;

const $ = (id: string) => document.getElementById(id)!;
const others = () => ['view', 'crumb', 'nav', 'ts', 'ave'].map((id) => document.getElementById(id)).filter((e) => !!e);

/* 洗牌：三种轮完再洗，接缝处也不重样 */
let bag: number[] = [];
function pick(): number {
  if (!bag.length) {
    bag = [0, 1, 2].sort(() => Math.random() - 0.5);
    if (bag[2] === m) bag.reverse();
  }
  return bag.pop()!;
}

const been = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(BEEN_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const askOnce = () => {
  try {
    return localStorage.getItem(ASK_KEY) !== 'always';
  } catch {
    return true;
  }
};

/* 掉帧时才降画布精度：连着几帧超时降一档，回到原页就还原，下次从这一档起 */
let q = 1;
let slow = 0;
let seen = 0;
function pace(ms: number) {
  if (++seen < 4) return;
  slow = slow * 0.75 + (ms > 21 ? Math.min(ms, 34) - 16.7 : 0) * 0.25;
  if (slow > 8 && Math.min(devicePixelRatio, 2) * q > 0.85) {
    q *= 0.8;
    slow = 0;
    seen = 0;
  }
}

/** 画布建好以后交进来（没有就不接管外链） */
export function attachExit(cv: HTMLCanvasElement): void {
  canvas = cv;
}
function ready(): boolean {
  if (!fx && canvas && !failed) {
    try {
      fx = createExit(canvas);
      nx = createNexusFx(canvas);
    } catch (e) {
      failed = true;
      console.warn('[exit]', e);
    }
  }
  return !!fx;
}

function leave(a: HTMLAnchorElement) {
  const u = new URL(a.href);
  link = a;
  href = a.href;
  host = u.host;
  direct = false;
  const r = a.getBoundingClientRect();
  from = [r.left + r.width / 2, r.top + r.height / 2];
  if (!r.width || from[0] < 0 || from[1] < 0 || from[0] > innerWidth || from[1] > innerHeight) from = [...press];
  nonstop = askOnce() && been().includes(host);
  // 域名只在点号前断行
  $('exit-host').replaceChildren(
    ...u.host.replace(/^www\./, '').split(/(?=\.)/).flatMap((s, i) => (i ? [document.createElement('wbr'), s] : [s])),
  );
  let path = u.pathname + u.search;
  try {
    path = decodeURI(path);
  } catch {
    /* 编码不合规就照原样写 */
  }
  $('exit-path').textContent = path.replace(/\/$/, '');
  $('exit-host').removeAttribute('aria-label');
  m = pick();
  begin();
}
/** 去 NEXUS：a 是点的那个链接；null = 直接打开了 /gate/ */
function toNexus(a: HTMLAnchorElement | null) {
  link = a;
  href = new URL(NEXUS_HREF, location.href).href;
  direct = !a;
  nonstop = false;
  $('exit-host').textContent = 'ℕ𝔼𝕏𝕌𝕊';
  $('exit-host').setAttribute('aria-label', 'NEXUS');
  $('exit-path').textContent = '';
  m = NEXUS;
  begin();
}
/** /gate/ 那一页开好以后由 site.ts 叫一次。返回 false = 这里演不了，页上的链接照常用 */
export function openGate(): boolean {
  if (!ready()) return false;
  if (mode === 'idle') toNexus(null);
  return true;
}
function begin() {
  html.dataset.exit = String(m);
  t = 0;
  h = 0;
  fade = 1;
  mode = 'in';
  last = performance.now();
  html.classList.add('leaving');
  for (const e of others()) e.inert = true;
  setSoundScene(0.5);
  one = playExit(nonstop ? 'exit-full' : 'exit-in');
  if (mqReduce.matches) {
    t = nonstop ? END : HOLD;
    fade = 0;
  }
}

function hold() {
  mode = 'hold';
  clearTimeout(shutTimer);
  const ask = $('exit');
  ask.hidden = false;
  void ask.offsetWidth;
  ask.classList.add('on');
  $('exit-go').focus({ preventScroll: true });
  loop = playExit('exit-hold', { loop: true, fadeIn: 0.9 });
}
function shut() {
  $('exit').classList.remove('on');
  clearTimeout(shutTimer);
  shutTimer = window.setTimeout(() => ($('exit').hidden = true), 160);
}
function go() {
  if (mode !== 'hold') return;
  mode = 'out';
  if (mqReduce.matches) t = END;
  shut();
  loop?.stop(0.5);
  setSoundScene(0);
  one = playExit('exit-out');
}
/** 从此刻倒回去 */
function stay() {
  if (mode === 'gone') {
    window.stop(); // 对面迟迟没来：不等了
    return comeBack();
  }
  if (mode !== 'in' && mode !== 'hold' && mode !== 'out') return;
  const long = nonstop || mode === 'out';
  loop?.stop(0.3);
  one?.stop();
  one = long ? playExit('exit-fullback', { offset: END - t }) : playExit('exit-back', { offset: HOLD - t });
  if (!$('exit').hidden) shut();
  setSoundScene(1);
  mode = 'back';
}
function arrive() {
  mode = 'gone';
  try {
    if (m !== NEXUS) sessionStorage.setItem(BEEN_KEY, JSON.stringify([...new Set([...been(), host])]));
  } catch {
    /* 记不住就下次再问一遍 */
  }
  location.href = href;
}
function comeBack() {
  if (direct) {
    // 从 NEXUS 后退到 /gate/：身后没有别的页，回到停住的那一幕
    t = HOLD;
    fade = 1;
    last = performance.now();
    setSoundScene(0.5);
    return hold();
  }
  t = END;
  mode = 'back';
  last = performance.now();
  one?.stop();
  one = playExit('exit-fullback');
  setSoundScene(1);
}
function done() {
  mode = 'idle';
  t = 0;
  html.classList.remove('leaving');
  html.style.removeProperty('--leave');
  delete html.dataset.exit;
  for (const e of others()) e.inert = false;
  setSoundScene(1);
  if (direct) {
    direct = false;
    if (stripLang(location.pathname).startsWith('/gate')) void navigate(withLang('/', currentLang()));
    return;
  }
  if (link?.isConnected) {
    link.focus({ preventScroll: true });
    if (!mqReduce.matches) link.animate([{ textShadow: '0 0 16px currentColor' }, { textShadow: '0 0 16px transparent' }], 700);
  }
}

/** 每帧先问一次：不在离站就是 null；在就给出页面还剩几分（正文、玻璃、晶体一起退）与地面的格子、画布精度 */
export function stepExit(now: number): { page: number; coarse: number; q: number } | null {
  if (mode === 'idle') return null;
  const ms = now - last;
  const dt = clamp(ms / 1000, 0, 0.3); // 跟真实时间走：掉帧时画面不落后于声音
  last = now;
  if (mode === 'gone') seen = slow = 0;
  else if (m !== NEXUS) pace(ms); // NEXUS 那一种按格画，降精度帮不上，换画布反而卡一下
  if (mode === 'in' || mode === 'out') {
    t += dt;
    if (!nonstop && mode === 'in' && t >= HOLD) {
      t = HOLD;
      hold();
    }
    if (t >= END) {
      t = END;
      arrive();
    }
  } else if (mode === 'back' && !mqReduce.matches) {
    t -= dt;
  }
  if (mqReduce.matches) {
    fade = clamp(fade + (mode === 'back' ? -dt : dt) * 5);
    if (mode === 'back' && fade <= 0) t = 0;
  } else fade = 1;
  if (mode === 'back' && t <= 0) {
    done();
    return null;
  }
  h += dt;
  const page = mqReduce.matches ? 1 - fade : clamp(1 - t / FADE);
  html.style.setProperty('--leave', page.toFixed(3));
  return { page, coarse: mqReduce.matches ? 1 : COARSE[m][Math.min(8, Math.floor(t / BEAT))], q: m === NEXUS ? 1 : q };
}

/* 每一拍先冲后缓 */
const kick = (b: number) => Math.floor(b) + 1 - Math.pow(1 - (b - Math.floor(b)), 3);
/** 去 NEXUS 时地面只在正文退开的那 0.26 秒里逐帧画，退完留一张给原野接着翻；落定以后全被盖住，也不用画。
    倒回来时先补一张新的；画布尺寸变了也补一次（尺寸由 ground.draw() 定） */
export function exitCovers(): boolean {
  covered = false;
  if (m !== NEXUS || mode === 'idle' || mqReduce.matches) return false;
  const size = `${innerWidth}x${innerHeight}x${devicePixelRatio}`;
  const held = t >= HOLD;
  if (size === painted && t >= FADE && (held || clean)) covered = true;
  clean = !held && t >= FADE;
  painted = size;
  return covered;
}
function settleWarm() {
  warmDone = true;
  warmProgress?.(1);
  if (warmResolve) {
    const r = warmResolve;
    warmResolve = null;
    r();
  }
}

/** 开屏加载期间发起离站与 NEXUS 着色器的后台并行编译，由每帧 warmExit 非阻塞推进直至预热完成 */
export function prepareExit(onProgress?: (p: number) => void): Promise<void> {
  if (onProgress) warmProgress = onProgress;
  if (warmDone) {
    onProgress?.(1);
    return Promise.resolve();
  }
  if (!ready()) {
    settleWarm();
    return Promise.resolve();
  }
  warmPromise ??= new Promise<void>((res) => {
    warmResolve = res;
  });
  return warmPromise;
}

/** 紧跟在 ground.draw() 之后：离站时把效果画上去 */
export function drawExit(dpr: number, day: number, time: number, pan: number[]): void {
  if (mode === 'idle' || !ready()) return;
  const x = clamp((t - HOLD) / (END - HOLD));
  if (m === NEXUS) {
    const still = mqReduce.matches;
    return nx!.draw({ dpr, e: clamp(kick(Math.min(t / BEAT, 6.999)) / 7), x: still ? 0 : x, h: still ? 2 : h, time, pan, day, k: fade, copy: !covered });
  }
  fx!.draw({
    dpr,
    e: clamp(kick(Math.min(t / BEAT, 6.999)) / 7),
    x: x <= 0 ? 0 : clamp(0.35 * Math.min(1, (t - HOLD) / BEAT / 2) + 0.65 * x),
    h,
    day,
    o: from,
    m,
    k: fade,
  });
}
/** 逐帧非阻塞轮询后台编译并各预热一遍（随即被地面盖掉），第一次点才不卡。返回 true 表示这一帧画过、地面要重画 */
export function warmExit(dpr: number, day: number, time: number, pan: number[]): boolean {
  if (warmDone || mode !== 'idle' || !ready()) return false;
  try {
    const compiled = fx!.poll() + nx!.poll();
    const report = () => {
      const doneSteps =
        (warmedFx[0] ? 1 : 0) +
        (warmedFx[1] ? 1 : 0) +
        (warmedFx[2] ? 1 : 0) +
        (warmedFont ? 1 : 0) +
        (warmedNx ? 1 : 0);
      warmProgress?.((compiled / 5) * 0.7 + (doneSteps / 5) * 0.3);
    };
    for (let i = 0; i < 3; i++) {
      if (!warmedFx[i] && fx!.isReady(i)) {
        fx!.draw({ dpr, e: 0.5, x: 0, h: 0, day, o: [0, 0], m: i, k: 1 });
        warmedFx[i] = true;
        report();
        return true;
      }
    }
    if (!warmedFont) {
      // 圆环里那几个字用的是系统里的后备字体，先找好，免得停住那一刻才去找
      document.createElement('canvas').getContext('2d')?.fillText('ℕ𝔼𝕏𝕌𝕊', 0, 9);
      warmedFont = true;
      report();
      return false;
    }
    if (!warmedNx && nx!.isReady()) {
      nx!.draw({ dpr, e: 0.5, x: 0, h: 0, time, pan, day, k: 1 });
      warmedNx = true;
      settleWarm();
      return true;
    }
    report();
    return false;
  } catch (e) {
    failed = true;
    settleWarm();
    console.warn('[exit]', e);
    return false;
  }
}

export function initExit(): void {
  $('exit-go').addEventListener('click', go);
  $('exit-stay').addEventListener('click', stay);
  // 工具栏「设置 · 界面 · 外链」（循环圈里的复制件会把点击转给原件）
  const opts = document.querySelectorAll<HTMLButtonElement>('[data-exit-once]');
  const sync = () => opts.forEach((b) => b.setAttribute('aria-pressed', String(askOnce())));
  sync();
  opts.forEach((b) =>
    b.addEventListener('click', () => {
      try {
        if (askOnce()) localStorage.setItem(ASK_KEY, 'always');
        else localStorage.removeItem(ASK_KEY);
      } catch {
        /* 存不下就算了 */
      }
      sync();
    }),
  );
}

addEventListener('pointerdown', (e) => (press = [e.clientX, e.clientY]), true);
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (!/^https?:$/.test(a.protocol) || a.origin === location.origin || a.hasAttribute('download')) return;
  if (html.classList.contains('booting') || !ready()) return;
  e.preventDefault();
  if (mode === 'idle') leave(a);
});
// 去 NEXUS 的站内链接。挂在 <html> 上，比 Astro 的换页（挂在 document 上）先到
html.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.origin !== location.origin || !/^\/(?:gate|nexus)\/?$/.test(stripLang(a.pathname))) return;
  if (html.classList.contains('booting') || !ready()) return;
  e.preventDefault();
  if (mode === 'idle') toNexus(a);
});
// 停着时用浏览器的后退 / 前进换了页：不再问，倒回去就停在新的那一页
document.addEventListener('astro:before-preparation', () => {
  if (mode !== 'in' && mode !== 'hold') return;
  direct = false;
  stay();
});
// 停着的时候：点空白不取消、也不把焦点点丢；页面不跟着滚
addEventListener(
  'mousedown',
  (e) => {
    if (mode !== 'idle' && !(e.target as Element).closest?.('#exit button')) e.preventDefault();
  },
  true,
);
for (const ev of ['wheel', 'touchmove'] as const)
  addEventListener(ev, (e) => mode !== 'idle' && e.cancelable && e.preventDefault(), { passive: false });
addEventListener(
  'keydown',
  (e) => {
    if (mode === 'idle') return;
    const onBtn = document.activeElement?.closest?.('#exit');
    if (e.key === 'Escape') {
      e.preventDefault();
      stay();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (mode === 'hold') (document.activeElement === $('exit-go') ? $('exit-stay') : $('exit-go')).focus();
    } else if (!(onBtn && (e.key === 'Enter' || e.key === ' '))) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey) e.preventDefault();
    }
    e.stopImmediatePropagation(); // 别的快捷键（工具栏、名录的方向键）先歇着
  },
  true,
);
// 从外面后退回来
addEventListener('pageshow', (e) => {
  if (e.persisted && mode === 'gone') comeBack();
});
