/* ─────────────────────────────────────────────────────────────
   离站：外链不直接跳走，走 NEXUS 那扇门的九拍，到第七拍停住，问一句「留下 / 前往」。
   · 画面是三种独立的效果（exit-fx.js：蚀 / 光隙 / 层层），洗牌着轮；全是「走到哪」的函数，所以能原样倒放。
   · 留下 / Esc：画面和声音从此刻一起倒回，最后一声落在原来的链接上。点空白不取消。
   · 前往：走完最后两拍，化白，在当前页跳转。浏览器后退回来（bfcache）时从白里倒着走回原页。
   · 同一次来访里去过的站点不再停（设置里可改成每次都问）；带修饰键 / 中键照旧开新标签，不经过这里；RSS 与 NEXUS 也不走这里。
   · 减弱动态：不演效果，只淡入停住的那一幕。没有画布（WebGL2 不可用）时整件事不插手，链接照常走。
   原型与取舍：design/mocks/exit-door/
   ───────────────────────────────────────────────────────────── */
import { createExit } from './exit-fx.js';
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
];
const BEEN_KEY = 'xm-out';
/** 设置里的「外链」：没存 = 同一站点只问一次；'always' = 每次都问 */
const ASK_KEY = 'xm-exit-ask';

type Mode = 'idle' | 'in' | 'hold' | 'out' | 'gone' | 'back';
const html = document.documentElement;
const mqReduce = motionReduce;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

let fx: ReturnType<typeof createExit> | null = null;
let canvas: HTMLCanvasElement | null = null;
let failed = false;
let warm = 0;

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
  m = pick();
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
    sessionStorage.setItem(BEEN_KEY, JSON.stringify([...new Set([...been(), host])]));
  } catch {
    /* 记不住就下次再问一遍 */
  }
  location.href = href;
}
function comeBack() {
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
  else pace(ms);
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
  const page = mqReduce.matches ? 1 - fade : clamp(1 - t / 0.26);
  html.style.setProperty('--leave', page.toFixed(3));
  return { page, coarse: mqReduce.matches ? 1 : COARSE[m][Math.min(8, Math.floor(t / BEAT))], q };
}

/* 每一拍先冲后缓 */
const kick = (b: number) => Math.floor(b) + 1 - Math.pow(1 - (b - Math.floor(b)), 3);
/** 紧跟在 ground.draw() 之后：离站时把效果画上去 */
export function drawExit(dpr: number, day: number): void {
  if (mode === 'idle' || !ready()) return;
  const x = clamp((t - HOLD) / (END - HOLD));
  fx!({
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
/** 进站后闲下来时各画一遍（随即被地面盖掉），第一次点才不卡。返回 true 表示这一帧画过、地面要重画 */
export function warmExit(dpr: number, day: number): boolean {
  if (warm > 2 || mode !== 'idle' || !ready()) return false;
  fx!({ dpr, e: 0.5, x: 0, h: 0, day, o: [0, 0], m: warm++, k: 1 });
  return true;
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
  if (!/^https?:$/.test(a.protocol) || a.origin === location.origin || a.hasAttribute('download') || a.hasAttribute('data-gate')) return;
  if (html.classList.contains('booting') || !ready()) return;
  e.preventDefault();
  if (mode === 'idle') leave(a);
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
