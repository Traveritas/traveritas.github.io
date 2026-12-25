/* ─────────────────────────────────────────────────────────────
   晶体身后的「晕」：不是图形，是晶体落在地面上的光。
   空中的冰晶本来就会生出这些——日晕、幻日、光柱、华环；这里每颗晶体各取一种。
   这张画布只画柔的光（径向渐变，没有线），交给 ground.js 的 under 层：
   按地面同一套格取样、同一套抖动量化——光落到地上就成了像素，跟流光是一种东西。
   夜里是加上去的光，昼里是透过晶体的一层淡彩影。
   锚点上写 data-halo 就有：
     data-halo="articles"   断章 · 日晕：一圈内沿偏暖的光环，环上左右各一枚幻日；
                            data-halo-dir="down" 整个转 90°，光朝下（窄屏：题目在晶体下面）；
                            data-halo-f 焦点（可带小数）。落定时右边那枚亮起、朝右拖出一道光，指着焦点那篇
     data-halo="moments"    闪念 · 华：贴着晶体的几圈彩色光晕；
                            data-halo-lock 0–1：吸住时收拢、清楚，走动时散开、变淡
     data-halo="projects"   造物 · 光柱：上下一道竖的光，横向一道短的，交在晶体上；
                            data-halo-col 在时光柱上下淡出到屏边
   通用：data-halo-k 0–1 整体亮度（页面自己决定什么时候亮；不写就是 1）
   ───────────────────────────────────────────────────────────── */

export interface Halo {
  kind: string;
  x: number;
  y: number;
  s: number; // 晶体的半径（css px）
  a: number;
  glow: number;
  p: DOMStringMap;
}

type RGB = [number, number, number];
type C = CanvasRenderingContext2D;

// 各自的光色：跟晶体的 tint 同一色相，略浓一点（落到地上还要被量化压淡）
const TINT: Record<string, RGB> = {
  articles: [196, 220, 255],
  moments: [255, 204, 228],
  projects: [255, 230, 190],
};
const WARM: RGB = [255, 214, 196];
const WHITE: RGB = [255, 252, 250];

const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/* 一团柔光：stops = [位置 0–1, 颜色, 浓度]；sx / sy 把圆拉成椭圆 */
function glow(c: C, x: number, y: number, r: number, stops: [number, RGB, number][], sx = 1, sy = 1) {
  if (r <= 0.5) return;
  c.save();
  c.translate(x, y);
  c.scale(sx, sy);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [o, col, a] of stops) g.addColorStop(o, rgba(col, a));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/* 一圈光环：半径 r，内沿 r·(1-wi) 处起，外沿 r·(1+wo) 处尽 */
function ring(c: C, x: number, y: number, r: number, wi: number, wo: number, inner: RGB, outer: RGB, a: number) {
  const R = r * (1 + wo);
  const i0 = (r * (1 - wi)) / R,
    m = r / R;
  // 外尾按缓出收：线性收到 0 的话，落到地上量化以后外沿会是一道硬边
  const tail = (k: number) => m + (1 - m) * k;
  glow(c, x, y, R, [
    [0, outer, 0],
    [i0, inner, 0],
    [m, inner, a],
    [tail(0.14), outer, a * 0.62],
    [tail(0.36), outer, a * 0.26],
    [tail(0.62), outer, a * 0.08],
    [1, outer, 0],
  ]);
}

/* 断章 · 日晕 */
function articles(c: C, h: Halo, t: number) {
  if (h.p.haloDir === 'down') {
    c.save();
    c.translate(h.x, h.y);
    c.rotate(Math.PI / 2);
    articles(c, { ...h, x: 0, y: 0, p: { ...h.p, haloDir: undefined } }, t);
    c.restore();
    return;
  }
  const { x, y, s } = h;
  const A = h.a * (0.8 + h.glow * 0.45);
  const T = TINT.articles;
  const f = Number(h.p.haloF || 0);
  const off = Math.abs(f - Math.round(f)) * 2; // 0 落定，1 正在两篇之间
  const settle = 1 - off;
  const R = s * 2.15 * (1 + off * 0.05) + Math.sin(t * 0.4) * s * 0.02;

  // 贴着晶体的一层淡光
  glow(c, x, y, s * 1.7, [
    [0, WHITE, 0.2 * A],
    [0.5, T, 0.1 * A],
    [1, T, 0],
  ]);
  // 日晕：内沿偏暖、边界清楚，往外慢慢散
  ring(c, x, y, R, 0.1, 0.36, WARM, T, (0.42 - off * 0.1) * A);
  // 幻日：环上左右各一枚，横向略拉长
  const pr = s * 0.42;
  glow(c, x - R, y, pr, [[0, WHITE, 0.45 * A], [0.4, WARM, 0.26 * A], [1, T, 0]], 1.5, 1);
  const kR = 0.45 + settle * 0.55;
  glow(c, x + R, y, pr * (1 + settle * 0.25), [[0, WHITE, 0.7 * A * kR], [0.4, WARM, 0.36 * A * kR], [1, T, 0]], 1.6, 1);
  // 落定时右边那枚朝右拖出一道光（指着焦点那篇的题目）
  if (settle > 0.02) {
    const L = s * 3.2 * (0.4 + 0.6 * settle);
    glow(c, x + R, y, L, [[0, WHITE, 0.32 * A * settle], [0.35, T, 0.16 * A * settle], [1, T, 0]], 1, 0.07);
  }
}

/* 闪念 · 华 */
function moments(c: C, h: Halo, t: number) {
  const { x, y, s } = h;
  const A = h.a * (0.8 + h.glow * 0.45);
  const T = TINT.moments;
  const lock = Math.max(0, Math.min(1, Number(h.p.haloLock ?? 1)));
  const spread = 1 + (1 - lock) * 0.45; // 走动时散开
  const sharp = 0.45 + lock * 0.55; // 吸住时清楚
  const breathe = 1 + Math.sin(t * 0.6) * 0.015;

  // 中心那一团（华的内晕）：偏白
  glow(c, x, y, s * 1.55 * spread * breathe, [
    [0, WHITE, 0.32 * A * sharp],
    [0.55, T, 0.16 * A * sharp],
    [1, T, 0],
  ]);
  // 外面几圈：粉、淡紫、淡青轮着来，一圈比一圈淡、一圈比一圈宽
  const RINGS: [number, RGB, number][] = [
    [1.85, [255, 196, 222], 0.34],
    [2.55, [214, 200, 255], 0.24],
    [3.3, [196, 236, 232], 0.15],
  ];
  for (const [k, col, a] of RINGS) {
    const r = s * k * spread * breathe;
    ring(c, x, y, r, 0.1 / sharp, 0.16 / sharp, col, col, a * A * sharp);
  }
}

/* 造物 · 光柱 */
function projects(c: C, h: Halo, t: number, H: number) {
  const { x, y, s } = h;
  const A = h.a * (0.8 + h.glow * 0.45);
  const T = TINT.projects;
  const column = h.p.haloCol !== undefined;
  const w = s * 0.55;
  // 竖的光柱：一团光竖着拉长；column 时拉到屏边
  const reach = column ? Math.max(y, H - y) * 1.05 : s * 4.2;
  const flick = 1 + Math.sin(t * 0.35) * 0.04;
  glow(c, x, y, w, [[0, WHITE, 0.4 * A], [0.35, T, 0.24 * A], [1, T, 0]], 1, (reach / w) * flick);
  // 外面一层更宽更淡的
  glow(c, x, y, w * 2.4, [[0, T, 0.1 * A], [1, T, 0]], 1, reach / (w * 2.4) * 0.8);
  // 横的一道：短，淡
  const across = s * 3.4;
  glow(c, x, y, w * 0.8, [[0, WHITE, 0.28 * A], [0.4, T, 0.14 * A], [1, T, 0]], across / (w * 0.8), 1);
  // 交点上的一团
  glow(c, x, y, s * 1.5, [[0, WHITE, 0.26 * A], [0.5, T, 0.12 * A], [1, T, 0]]);
}

const KINDS: Record<string, (c: C, h: Halo, t: number, H: number) => void> = { articles, moments, projects };

/* c 已经按 css px 设好了变换；W / H 是 css px */
export function paintHalos(c: C, list: Halo[], t: number, _day: number, W: number, H: number) {
  c.clearRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  for (const h of list) {
    const k = h.p.haloK !== undefined ? Number(h.p.haloK) : 1;
    if (h.a * k > 0.01 && h.s > 2) KINDS[h.kind]?.(c, { ...h, a: h.a * k }, t, H);
  }
  c.globalCompositeOperation = 'source-over';
}
