/* ─────────────────────────────────────────────────────────────
   AveritA 首页晶构铭文 · 离线精确欧氏 SDF 烘焙器
   · 直接以自定义几何字形（title-glyphs.ts）烘焙 4 通道 RGBA8 纹理，
     不依赖任何 WebFont 载入时机，挂载即刻可烘（~3–5ms 一次性开销）。
   · 通道语义：
       R：高分抗锯齿原始晶构轮廓（保留 2.4px 极细建筑发丝与 14° 锐角切锋）
       G：精确欧氏有向距离场（0.5 = 边，＜0.5 = 内，＞0.5 = 外）
       B：逐字归属索引（0..6 对应 A v e r i t A，驱动错峰凝晶与双 A 镜像共鸣）
       A：字内核心深度归一化（区分 1px 轮廓银棱与字芯折射面）
   ───────────────────────────────────────────────────────────── */

import { drawCustomAveritA, TITLE_CHARS, TITLE_STAR, TITLE_VB } from './title-glyphs';

export interface TitleBake {
  data: Uint8Array;
  width: number;
  height: number;
  /** 纹理相对舞台（.title-stage）四周的外扩留白（CSS px） */
  padX: number;
  padY: number;
  boxW: number;
  boxH: number;
  /** i 顶四芒星在纹理中的精确归一化坐标 [u, v] */
  dotUv: [number, number];
  /** 7 个字各自中心在纹理中的归一化坐标 [u, v] */
  charCenters: [number, number][];
}

const INF = 1e20;

/** Felzenszwalb & Huttenlocher O(N) 一维精确平方距离变换 */
function edt1d(
  f: Float32Array,
  d: Float32Array,
  v: Int32Array,
  z: Float32Array,
  n: number,
) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

/** 二维欧氏距离变换 */
function edt2d(grid: Float32Array, w: number, h: number) {
  const maxDim = Math.max(w, h);
  const f = new Float32Array(maxDim);
  const d = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, d, v, z, h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[row + x];
    edt1d(f, d, v, z, w);
    for (let x = 0; x < w; x++) grid[row + x] = Math.sqrt(d[x]);
  }
}

/** 按 .title-stage 当前尺寸一次性烘焙自定义晶构 `AveritA` 的 4 通道纹理 */
export function bakeTitleTexture(stage: HTMLElement): TitleBake | null {
  const rect = stage.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 12) return null;

  // 外扩留白：容下浮动折射影、点击碎晶微尘漂移、连点散开微尘团与 i 点星芒
  const padX = Math.round(Math.max(32, rect.width * 0.085));
  const padY = Math.round(Math.max(30, rect.height * 0.28));
  const boxW = Math.ceil(rect.width) + padX * 2;
  const boxH = Math.ceil(rect.height) + padY * 2;

  // 采样倍率：高分抗锯齿同时严控内存与烘焙时间（宽封顶 1024px）
  const dpr = Math.min(devicePixelRatio || 1, 1.75);
  const scale = Math.max(1, Math.min(dpr, 1024 / Math.max(boxW, 1)));
  const W = Math.max(32, Math.round(boxW * scale));
  const H = Math.max(32, Math.round(boxH * scale));

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(padX, padY);
  // 与 <svg viewBox="0 0 680 180"> 严格 1:1 映射
  const sx = rect.width / TITLE_VB.w;
  const sy = rect.height / TITLE_VB.h;
  ctx.scale(sx, sy);
  drawCustomAveritA(ctx);
  ctx.restore();

  const img = ctx.getImageData(0, 0, W, H).data;
  const N = W * H;
  const outer = new Float32Array(N);
  const inner = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const a = img[i * 4 + 3] / 255;
    if (a >= 0.5) {
      outer[i] = 0;
      inner[i] = INF;
    } else {
      outer[i] = INF;
      inner[i] = 0;
    }
  }

  edt2d(outer, W, H);
  edt2d(inner, W, H);

  // 逐列归属到 7 个字符（0..6）
  const colChar = new Uint8Array(W);
  const count = TITLE_CHARS.length;
  for (let x = 0; x < W; x++) {
    const vbX = (x / scale - padX) / sx;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const d = Math.abs(vbX - TITLE_CHARS[i].cx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    colChar[x] = Math.round(((best + 0.5) / count) * 255);
  }

  const spread = Math.max(16, rect.height * 0.18) * scale;
  const coreMax = Math.max(3.0, rect.height * 0.055) * scale;
  const out = new Uint8Array(N * 4);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const idx = row + x;
      const aByte = img[idx * 4 + 3];
      const a = aByte / 255;
      const sd = outer[idx] - inner[idx] + (0.5 - a);
      const sdNorm = Math.max(0, Math.min(1, 0.5 + (sd / spread) * 0.5));
      const core = Math.max(0, Math.min(1, (inner[idx] + a * 0.5) / coreMax));

      const o4 = idx * 4;
      out[o4] = aByte;
      out[o4 + 1] = Math.round(sdNorm * 255);
      out[o4 + 2] = colChar[x];
      out[o4 + 3] = Math.round(core * 255);
    }
  }

  const dotUv: [number, number] = [
    (padX + TITLE_STAR.x * sx) / boxW,
    (padY + TITLE_STAR.y * sy) / boxH,
  ];
  const charCenters: [number, number][] = TITLE_CHARS.map((c) => [
    (padX + c.cx * sx) / boxW,
    (padY + c.cy * sy) / boxH,
  ]);

  return {
    data: out,
    width: W,
    height: H,
    padX,
    padY,
    boxW,
    boxH,
    dotUv,
    charCenters,
  };
}
