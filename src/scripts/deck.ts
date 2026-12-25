/* ─────────────────────────────────────────────────────────────
   听歌的小装置：一首曲子是一颗星，放进去就响（原型 design/mocks/star-listen/）
   · 左下打开「声音」就展开：页面退下去，八面浮在圆盘右边，星沿外圈轨道转下来；离开「声音」就收走。
     点八面 = 放 / 停；点星或把星拖进去 = 换曲；星也能取出来（里面空着，就停）。
   · 八面与星都画在整站那张画布里，与各处的晶体同一种玻璃。那张画布在正文底下：
     画完以后把它们所在的那几块原样抄到上面一层（copyDeck），才压得住正文。
   · 曲子、开关都走 sound.ts：放 / 停就是环境声那一路的开关，和圆盘里那圈弧是同一个。
   · 还做过一种像素收音机与拼它的工作台，收在 design/mocks/star-listen/machine-in-site/。
   ───────────────────────────────────────────────────────────── */
import { euler } from './ground.js';
import { clamp, lerp, motionReduce } from './lib';
import { bgmAnalyser, getLevel, getTrack, isSounding, onLevels, playFx, playTrack, toggleLevel, type TrackId } from './sound';
import { TRACKS } from '../data/tracks';
import { currentLang, uiOf } from '../lib/i18n';

type V3 = number[];
interface Mesh { P: Float32Array; B: Float32Array; n: number }
interface Crystal { a: number; [k: string]: unknown }
const D = Math.PI / 180;

/* ── 几何 ── */
/* 一体的三轴星（与左下、Ave 身后那颗同一种切法）：24 片平风筝，只在尖到凹棱的真棱上画线 */
function starKite(w: number): Mesh {
  const P: number[] = [], B: number[] = [], v = w / (2 - w);
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    const V = [v * x, v * y, v * z], xy = [w * x, w * y, 0], yz = [0, w * y, w * z], zx = [w * x, 0, w * z];
    for (const [t, a, b] of [[[x, 0, 0], xy, zx], [[0, y, 0], yz, xy], [[0, 0, z], zx, yz]])
      for (const e of [a, b]) {
        P.push(...t, ...e, ...V);
        B.push(1, 1, 0, 1, 1, 0, 1, 1, 1);
      }
  }
  return { P: new Float32Array(P), B: new Float32Array(B), n: P.length / 3 };
}
/* 正八面体的八片：各是一枚薄玻璃，沿自己的法线离开 out 那么远 */
const SIGNS: V3[] = [];
for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) SIGNS.push([x, y, z]);
function plateVerts([x, y, z]: V3, out: number): [V3[], V3[]] {
  const n = [x, y, z].map((q) => q / Math.sqrt(3)), c = [x / 3, y / 3, z / 3];
  const at = (d: number) => [[x, 0, 0], [0, y, 0], [0, 0, z]].map((p) => p.map((q, i) => c[i] + (q - c[i]) * 0.95 + n[i] * d));
  return [at(out), at(out - 0.045)];
}
function plate(s: V3, out: number): Mesh {
  const [A, C] = plateVerts(s, out), P: number[] = [], B: number[] = [];
  const tri = (a: V3, b: V3, c: V3, m: number) => {
    P.push(...a, ...b, ...c);
    B.push(1, m, 0, 0, 1, 0, 0, m, 1);
  };
  tri(A[0], A[1], A[2], 0);
  tri(C[0], C[1], C[2], 0);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    tri(A[i], A[j], C[j], 1);
    tri(A[i], C[j], C[i], 1);
  }
  return { P: new Float32Array(P), B: new Float32Array(B), n: P.length / 3 };
}
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/* 画布的透视在小物件上太重，先把它抵掉八成半 */
const flat = (m: number[], p: ArrayLike<number>): V3 => {
  const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2], y = m[3] * p[0] + m[4] * p[1] + m[5] * p[2], z = m[6] * p[0] + m[7] * p[1] + m[8] * p[2], k = 1 - z * 0.187;
  return [x * k, y * k, z];
};
function posed(mesh: Mesh, m: number[]): Mesh {
  const P = new Float32Array(mesh.P.length);
  for (let i = 0; i < P.length; i += 3) P.set(flat(m, mesh.P.subarray(i, i + 3)), i);
  return { ...mesh, P };
}
const REST = [35.264 * D, 45 * D]; // 体对角线朝前：六芒

/* ── 状态 ── */
const LAPSE = 60; // 星从轨道上方多少度转下来
const STARS = (Object.keys(TRACKS) as TrackId[]).map((id, i) => ({
  id, i, look: TRACKS[id].star, mesh: starKite(TRACKS[id].star.w), ang: 58 - i * 26,
  x: 0, y: 0, size: 0, a: 0, off: LAPSE, rolling: true, ta: 0, tb: 0, near: 0, el: null as HTMLButtonElement | null, name: null as HTMLElement | null,
}));
type Star = (typeof STARS)[number];
let shown = false;
let C = { x: 46, y: 0 };
let discR = 256;
let empty = false; // 星被取出来了（里面空着）
let drag: { s: Star; x0: number; y0: number; x: number; y: number; dx: number; dy: number; moved: boolean; out: boolean } | null = null;
let root: HTMLElement | null = null;
let btn: HTMLButtonElement, cv: HTMLCanvasElement, g2: CanvasRenderingContext2D;
const held = (): Star | null => (empty ? null : STARS.find((s) => s.id === getTrack()) ?? null);
const playing = () => !empty && getLevel('bgm') > 0;

/* ── 操作 ── */
function sync() {
  if (!root) return;
  const ui = uiOf(currentLang()).deck, h = held();
  root.classList.toggle('on', shown);
  document.documentElement.classList.toggle('deck-on', shown);
  for (const s of STARS) {
    s.el!.setAttribute('aria-pressed', String(s === h));
    s.el!.tabIndex = shown ? 0 : -1;
  }
  btn.tabIndex = shown ? 0 : -1;
  btn.setAttribute('aria-label', playing() ? ui.stop : ui.play);
}
const twist = (s: Star) => {
  s.ta += 180 * (Math.random() < 0.5 ? 1 : -1);
  s.tb += 90;
};
function take(s: Star) {
  empty = false;
  lock = 0;
  twist(s);
  playTrack(s.id);
  playFx('confirm');
  sync();
}
function give(s: Star) {
  if (held() === s) {
    empty = true;
    if (getLevel('bgm') > 0) toggleLevel('bgm');
  }
  twist(s);
  playFx('star-close');
  sync();
}
function toggle() {
  if (empty) {
    const s = STARS.find((x) => x.id === getTrack());
    if (s) take(s);
    return;
  }
  playFx(playing() ? 'back' : 'tap');
  toggleLevel('bgm');
}

/** 工具栏每次重排都告诉一声：「声音」开着没有、圆盘的心与半径 */
export function deckTool(on: boolean, c: { x: number; y: number }, r: number) {
  C = { x: c.x, y: c.y };
  if (on) discR = r;
  if (!root || on === shown) return;
  shown = on;
  if (on) for (const s of STARS) Object.assign(s, { off: LAPSE + s.i * -8, rolling: true, a: 0 });
  else drag = null;
  sync();
}

/* ── 摆位 ── */
const q4 = (v: number) => Math.floor(v / 4) * 4;
const orbit = (r: number, t: number) => ({ x: C.x + Math.cos(t * D) * r, y: C.y - Math.sin(t * D) * r });
function spots() {
  const W = innerWidth, H = innerHeight, nar = W <= 760;
  const rs = discR + (nar ? 66 : 92);
  return { nar, rs, dev: nar ? { x: W / 2, y: H * 0.26, s: q4(Math.min(W * 0.86, H * 0.42)) } : { x: Math.min(W - 230, C.x + 670), y: Math.max(230, C.y - 234), s: 400 } };
}
/** 星落进去的那一点与大小 */
const octaR = () => dev.s * 0.27;
const slot = () => ({ x: dev.x, y: dev.y, size: octaR() });

/* ── 听：对数分 24 条，各按自己近来的最响处归一，低音高音都看得见 ── */
const NB = 24, HN = 420, band = new Float32Array(NB), peak = new Float32Array(NB).fill(0.12);
const spec = new Float32Array(2048);
const hist = Array.from({ length: HN }, () => new Float32Array(NB));
let hi = 0, hAcc = 0, quiet = 99; // quiet：静下来多久了（秒）
function listen(dt: number) {
  const an = playing() && isSounding('bgm') && lock > 0.6 ? bgmAnalyser() : null;
  if (an) an.getFloatFrequencyData(spec);
  const hz = (an?.context.sampleRate ?? 48000) / 4096;
  for (let k = 0; k < NB; k++) {
    let v = 0;
    if (an) {
      const a = Math.max(2, Math.floor((70 * 2 ** ((k * 6) / NB)) / hz)), b = Math.max(a + 1, Math.ceil((70 * 2 ** (((k + 1) * 6) / NB)) / hz));
      let m = -120;
      for (let i = a; i < b; i++) m = Math.max(m, spec[i]);
      v = clamp((m + 78) / 52, 0, 1);
      peak[k] = Math.max(0.12, v, peak[k] * (1 - dt * 0.05));
      v = Math.pow(v / peak[k], 3.2);
    }
    band[k] += (v - band[k]) * Math.min(1, dt * (v > band[k] ? 26 : an ? 5 : 1.8));
    if (band[k] > 0.03) quiet = 0;
  }
  quiet += dt;
  for (hAcc += dt; hAcc > 1 / 60; hAcc -= 1 / 60) hist[(hi = (hi + 1) % HN)].set(band);
}
const past = (sec: number, k: number) => {
  const f = Math.round(sec * 60);
  return f >= HN ? 0 : hist[(hi - f + HN) % HN][k];
};
const avg = (a: number, b: number) => {
  let s = 0;
  for (let i = a; i < b; i++) s += band[i];
  return s / (b - a);
};

/* ── 八面张开时，声音沿六个方向落在地上 ── */
let U: HTMLCanvasElement | null = null, ug: CanvasRenderingContext2D, img: ImageData;
let rayA = 0;
let rays = { key: '', px: [] as number[], s: [] as number[], w: [] as number[], k: [] as number[] };
function light(day: number, dt: number): HTMLCanvasElement | null {
  // 停了以后，已经发出去的那几束接着往外走完；收走、挪位置时原地淡掉，不跟着跑
  const on = shown && moving <= 1 && quiet < HN / 60;
  if (!U) {
    U = document.createElement('canvas');
    ug = U.getContext('2d')!;
  }
  const W = innerWidth, w = Math.ceil(W / 4), h = Math.ceil(innerHeight / 4), v = Math.max(110, W * 0.1), R = octaR(), key = [w, h, Math.round(dev.x), Math.round(dev.y), R].join();
  const here = on && (rays.key === key || rayA < 0.02);
  rayA += ((here ? 1 : 0) - rayA) * (1 - Math.exp(-dt * 7));
  if (rayA < 0.01 && !here) return null;
  if (here && rays.key !== key) {
    U.width = w;
    U.height = h;
    img = ug.createImageData(w, h);
    rays = { key, px: [], s: [], w: [], k: [] };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x * 4 + 2 - dev.x, dy = y * 4 + 2 - dev.y, q = dy * 0.8660254;
      const d = Math.max(Math.abs(dx), Math.abs(dx / 2 + q), Math.abs(dx / 2 - q)) / 0.8660254 - R * 0.84;
      if (d < 0) continue;
      const th = Math.atan2(dy, dx) + Math.PI / 2, n = Math.round(th / (Math.PI / 3)), off = Math.abs(th - (n * Math.PI) / 3) * Math.hypot(dx, dy), wd = 6 + d * 0.13;
      const wt = (Math.exp(-(off * off) / (wd * wd)) * 0.95 + 0.1) * Math.exp(-d / (v * 1.3));
      if (wt < 0.03) continue;
      rays.px.push(y * w + x);
      rays.s.push(d);
      rays.k.push(((n % 3) + 3) % 3);
      rays.w.push(wt);
    }
  }
  const A = img.data;
  A.fill(0);
  for (let i = 0; i < rays.px.length; i++) {
    const T = motionReduce.matches ? 0 : rays.s[i] / v, k = rays.k[i] * 7;
    const e = Math.max(past(T, k + 2), past(T, k + 5), past(T, k + 8)) * rays.w[i] * lerp(1, 0.72, day), q = rays.px[i] * 4;
    if (e > 0.03) {
      A[q] = hue[0];
      A[q + 1] = hue[1];
      A[q + 2] = hue[2];
      A[q + 3] = clamp(e, 0, 1) * rayA * 255;
    }
  }
  ug.putImageData(img, 0, 0);
  return U;
}

/* ── 每帧 ── */
const dev = { x: 0, y: 0, s: 0, a: 0 };
let dim = 0, lock = 1, open = 0.012, hue = [...TRACKS[getTrack()].star.rgb], clock = 40, moving = 0, warm = 0.1;
/** 要抄到正文上面去的那几块：轮廓与线 */
let cuts: { tris: V3[][]; edges: { v: V3[]; a: number }[]; ghosts: { x: number; y: number; a: number }[]; ink: string } | null = null;

export function stepDeck(dt: number, day: number, ground: { mesh(n: string, m: Mesh): void } | null): { page: number; crystals: Crystal[]; under: HTMLCanvasElement | null; hot: V3 | null } | null {
  if (!root) return null;
  dt = Math.max(0, dt); // 开屏第一帧的时间差可能是负的，会把尺寸算飞
  if (!shown && dev.a < 0.01 && dim < 0.005) {
    if (dev.a !== 0) {
      dev.a = dim = 0;
      dev.s = 0;
      root.style.visibility = 'hidden';
      g2.clearRect(0, 0, cv.width, cv.height);
      cuts = null;
    }
    return null;
  }
  const rm = motionReduce.matches, ez = (r: number) => (rm ? 1 : 1 - Math.exp(-dt * r));
  root.style.visibility = 'visible';
  clock += dt;
  const L = spots(), T = L.dev, h = held();

  // 八面：在原位由小浮大，收走时原地淡掉
  if (dev.s === 0) Object.assign(dev, { x: T.x, y: T.y, s: T.s * 0.72 });
  const kp = shown ? ez(7) : 0, px = dev.x, py = dev.y;
  dev.x += (T.x - dev.x) * kp;
  dev.y += (T.y - dev.y) * kp;
  dev.s += (T.s - dev.s) * kp;
  if (Math.abs(T.s - dev.s) < 0.5) dev.s = T.s;
  moving = Math.hypot(dev.x - px, dev.y - py) + (shown ? Math.abs(T.s - dev.s) : 0);
  dev.a += ((shown ? 1 : 0) - dev.a) * ez(shown ? 6 : 11);
  dim += ((shown ? 1 : 0) - dim) * ez(6);

  const near = drag?.moved ? drag.s.near : 0, on = playing() && lock > 0.6;
  if (h) {
    lock += (1 - lock) * ez(3.2);
    hue = hue.map((x, i) => x + (h.look.rgb[i] - x) * ez(5));
  }
  listen(dt);

  const crystals: Crystal[] = [], tris: V3[][] = [], edges: { v: V3[]; a: number }[] = [], ghosts: { x: number; y: number; a: number }[] = [];
  const put = (name: string, mesh: Mesh, x: number, y: number, size: number, a: number, tint: number[], glow: number) => {
    if (a < 0.01 || size < 1) return;
    ground?.mesh(name, mesh);
    crystals.push({ mesh: name, x, y, size, rot: ID, a, tint, glow });
    const p = mesh.P, at2 = (i: number) => {
      const k = size / (1 - p[i + 2] * 0.22);
      return [x + p[i] * k, y - p[i + 1] * k];
    };
    for (let i = 0; i < p.length; i += 9) tris.push([at2(i), at2(i + 3), at2(i + 6)]);
  };

  /* 星 */
  const S = slot(), hs = L.nar ? 26 : 32;
  const drawStar = (s: Star, inn: number) => put(`dk-s${s.i}`, posed(s.mesh, euler(REST[0] + s.tb * D, REST[1] + s.ta * D, 0)), s.x, s.y, s.size, s.a, s.look.tint, inn * avg(2, 16) * lerp(1.1, 0.35, day));
  const fore: Star[] = [];
  for (const s of STARS) {
    s.off += ((shown ? 0 : -30) - s.off) * ez(shown ? 4 : 10);
    const H = orbit(L.rs, s.ang + s.off);
    const inn = s === h, dr = drag?.moved && drag.s === s;
    let tx = H.x, ty = H.y, ts = hs, ta = shown ? 1 : 0;
    if (inn) {
      [tx, ty, ts] = [S.x, S.y, S.size];
      ta = dev.a;
    } else if (dr) {
      const cx = drag!.x + drag!.dx, cy = drag!.y + drag!.dy;
      s.near = clamp(1.4 - Math.hypot(cx - S.x, cy - S.y) / (dev.s * 0.34), 0, 1);
      const q = s.near * s.near * 0.45;
      [tx, ty, ts, ta] = [lerp(cx, S.x, q), lerp(cy, S.y, q), lerp(hs, Math.max(S.size, 20), s.near * 0.6), 1];
    }
    if (!dr) s.near += (0 - s.near) * ez(6);
    // 沿轨道转着的、与落定在装置里的，直接跟住；其余（取出、放进）飘过去
    const pin = (inn && lock > 0.93) || (!inn && !dr && s.rolling);
    const k = s.size === 0 || pin ? 1 : ez(dr ? 26 : 6);
    s.x += (tx - s.x) * k;
    s.y += (ty - s.y) * k;
    s.size += (ts - s.size) * k;
    if (inn || dr) s.rolling = false;
    s.a += (ta - s.a) * ez(8);
    s.ta -= s.ta * ez(3.4);
    s.tb -= s.tb * ez(3.4);
    if (inn || dr) fore.push(s);
    else drawStar(s, 0);
    if (inn || dr) ghosts.push({ x: H.x, y: H.y, a: 0.6 * dev.a * clamp(1 - Math.abs(s.off) / 60, 0, 1) * clamp(Math.hypot(s.x - H.x, s.y - H.y) / 50 - 0.4, 0, 1) });
    // 按钮：放进去以后留在原位（点空位 = 取回）
    const bx = inn ? H.x : s.x, by = inn ? H.y : s.y;
    s.el!.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px) translate(-50%,-50%)`;
    s.el!.style.visibility = shown ? 'visible' : 'hidden';
    const flatName = !L.nar;
    s.name!.classList.toggle('is-under', !flatName);
    s.name!.classList.toggle('is-in', inn);
    s.name!.style.transform = flatName ? `translate(${(H.x + 48).toFixed(1)}px,${H.y.toFixed(1)}px) translate(0,-50%)` : `translate(${H.x.toFixed(1)}px,${(H.y + 38).toFixed(1)}px) translate(-50%,0)`;
    s.name!.style.opacity = String((shown ? 1 : dev.a) * clamp(1 - Math.abs(s.off) / 24, 0, 1));
  }

  /* 八面 */
  open += ((h ? lerp(0.62, 0.012, clamp((lock - 0.35) / 0.6, 0, 1)) : 0.34 + 0.3 * near) - open) * ez(5.5);
  const R = octaR(), sw = rm ? 0 : 1, tint = h ? h.look.tint : [0.86, 0.84, 1];
  const rot = euler(REST[0] + Math.sin(clock * 0.23) * 0.04 * sw, REST[1] + Math.sin(clock * 0.32) * 0.07 * sw, 0);
  const P = SIGNS.map((sg, i) => {
    const e = (band[i * 3] + band[i * 3 + 1] + band[i * 3 + 2]) / 3;
    return { i, sg, out: open + e * 0.13, e, z: flat(rot, sg)[2] };
  }).sort((a, b) => a.z - b.z);
  const pl = (q: (typeof P)[number], a: number) => {
    put(`dk-p${q.i}`, posed(plate(q.sg, q.out), rot), dev.x, dev.y, R, a * dev.a, tint, q.e * lerp(1.4, 0.5, day));
    edges.push({
      v: plateVerts(q.sg, q.out)[0].map((v) => {
        const f = flat(rot, v), k = R / (1 - f[2] * 0.22);
        return [dev.x + f[0] * k, dev.y - f[1] * k];
      }),
      a: ((q.z > 0 ? 0.5 : 0.2) + q.e * 0.4) * dev.a,
    });
  };
  P.filter((q) => q.z < 0).forEach((q) => pl(q, 0.5));
  fore.forEach((s) => drawStar(s, s === h ? lock : 0));
  P.filter((q) => q.z >= 0).forEach((q) => pl(q, h || near > 0.2 ? 0.13 : 0.42));

  btn.style.width = btn.style.height = `${dev.s}px`;
  btn.style.transform = `translate(${dev.x - dev.s / 2}px,${dev.y - dev.s / 2}px)`;
  ring?.setAttribute('cx', String(C.x));
  ring?.setAttribute('cy', String(C.y));
  ring?.setAttribute('r', lerp(discR, L.rs, dim).toFixed(1));
  if (ring) ring.style.opacity = dim.toFixed(3);

  const ink = [226, 222, 244].map((x, i) => Math.round(lerp(x, [52, 48, 84][i], day))).join();
  cuts = { tris, edges, ghosts, ink };
  warm += ((on ? 0.2 : 0.1) - warm) * ez(2.5);
  const hot = shown ? [dev.x, dev.y, warm + avg(0, 12) * 0.6] : null;
  const under = light(day, dt);
  return { page: 1 - 0.9 * dim, crystals, under, hot };
}
let ring: SVGCircleElement | null = null;

/** 整站那张画布刚画完：把八面与星的那几块抄到正文上面，再描线 */
export function copyDeck(src: HTMLCanvasElement) {
  if (!cuts) return;
  const W = innerWidth, H = innerHeight, d = src.width / W;
  if (cv.width !== src.width || cv.height !== src.height) {
    cv.width = src.width;
    cv.height = src.height;
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
  }
  g2.setTransform(1, 0, 0, 1, 0, 0);
  g2.clearRect(0, 0, cv.width, cv.height);
  g2.setTransform(d, 0, 0, d, 0, 0);
  if (cuts.tris.length) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    g2.save();
    g2.beginPath();
    for (const t of cuts.tris) {
      // 三角的绕向统一，叠在一起才不会互相抵掉
      const cw = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]) > 0, q = cw ? t : [t[0], t[2], t[1]];
      g2.moveTo(q[0][0], q[0][1]);
      g2.lineTo(q[1][0], q[1][1]);
      g2.lineTo(q[2][0], q[2][1]);
      g2.closePath();
      for (const [x, y] of t) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    g2.clip();
    [x0, y0] = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0))];
    [x1, y1] = [Math.min(W, Math.ceil(x1)), Math.min(H, Math.ceil(y1))];
    if (x1 > x0 && y1 > y0) g2.drawImage(src, x0 * d, y0 * d, (x1 - x0) * d, (y1 - y0) * d, x0, y0, x1 - x0, y1 - y0);
    g2.restore();
  }
  g2.lineJoin = 'round';
  for (const e of cuts.edges) {
    g2.beginPath();
    for (const [x, y] of e.v) g2.lineTo(x, y);
    g2.closePath();
    g2.strokeStyle = `rgba(${cuts.ink},${e.a.toFixed(3)})`;
    g2.lineWidth = 0.9;
    g2.stroke();
  }
  // 星不在时，轨道上留一个小点（与圆盘里各圈弧上的点同一种）
  for (const o of cuts.ghosts) {
    g2.beginPath();
    g2.arc(o.x, o.y, 3, 0, Math.PI * 2);
    g2.fillStyle = `rgba(${cuts.ink},${o.a.toFixed(3)})`;
    g2.fill();
  }
}

/* ── 起 ── */
export function initDeck() {
  root = document.getElementById('deck');
  if (!root) return;
  btn = root.querySelector<HTMLButtonElement>('.dk-dev')!;
  cv = root.querySelector<HTMLCanvasElement>('.dk-over')!;
  g2 = cv.getContext('2d')!;
  ring = root.querySelector<SVGCircleElement>('.dk-ring circle');
  const begin = (s: Star, e: PointerEvent, el: HTMLElement, out: boolean) => {
    el.setPointerCapture(e.pointerId);
    drag = { s, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: out ? 0 : s.x - e.clientX, dy: out ? 0 : s.y - e.clientY, moved: false, out };
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.moved || Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
    drag.moved = true;
    if (held() === drag.s) {
      empty = true;
      if (drag.out) [drag.s.x, drag.s.y] = [slot().x, slot().y];
      if (getLevel('bgm') > 0) toggleLevel('bgm');
    }
    playFx('tap');
    sync();
  };
  const end = (ok: boolean) => {
    const o = drag;
    drag = null;
    if (!o?.moved) return false;
    ok && o.s.near > 0.35 ? take(o.s) : give(o.s);
    return true;
  };
  const bind = (el: HTMLElement, start: (e: PointerEvent) => void, click: (e: MouseEvent) => void) => {
    let skip = false;
    el.addEventListener('pointerdown', (e) => {
      skip = false;
      if (e.button === 0) start(e);
    });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', () => (skip = end(true)));
    el.addEventListener('pointercancel', () => end(false));
    el.addEventListener('click', (e) => {
      if (skip) skip = false;
      else click(e);
    });
  };
  for (const s of STARS) {
    s.el = root.querySelector<HTMLButtonElement>(`[data-star="${s.id}"]`)!;
    s.name = root.querySelector<HTMLElement>(`[data-star-name="${s.id}"]`)!;
    bind(s.el, (e) => held() !== s && begin(s, e, s.el!, false), () => (held() === s ? give(s) : take(s)));
  }
  bind(
    btn,
    (e) => {
      const h = held(), q = slot();
      if (h && Math.hypot(e.clientX - q.x, e.clientY - q.y) < Math.max(26, q.size * 0.6)) begin(h, e, btn, true);
    },
    toggle,
  );
  onLevels(() => {
    if (getLevel('bgm') > 0) empty = false;
    sync();
  });
  sync();
  if (import.meta.env.DEV) Object.assign(window, { __deck: () => ({ shown, star: held()?.id ?? null, playing: playing(), rays: U && rayA > 0.01 ? Math.round(img.data.reduce((a, v, i) => a + (i % 4 === 3 ? v : 0), 0) / 255) : 0, loud: avg(0, NB), dev: { ...dev }, stars: STARS.map((s) => ({ x: s.x, y: s.y, a: s.a, off: s.off })) }) });
}
