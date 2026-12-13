/* ─────────────────────────────────────────────────────────────
   AveritA · 原创半抽象建筑晶构铭文（680 × 180 设计坐标系）
   设计语汇：
   · 与全站 14° 斜线严格同角（tan 14° ≈ 0.2493）：横梁、切角与悬浮断笔皆沿 14°。
   · 首尾双 A 互为镜像：左 A 细线起势、右刃厚切；右 A 左刃厚切、右线收势，
     两座水晶尖塔把居中的 verit 轻托在中间。
   · v 为 A 的倒映，两道厚晶刃在 A–v 之间构成一道凌厉的折光谷。
   · e 为悬浮切开的光学环镜；r 为居中的静默立柱与浮月弧；
     i 顶弃圆点，悬一枚与左下工具星同源的尖锐四芒晶星；
     t 为高挑尖塔，被一道微悬的 14° 细梁穿过。
   ───────────────────────────────────────────────────────────── */

export const TITLE_VB = { w: 680, h: 180 } as const;

/** 7 个字在 680×180 中的水平区间与中心（供逐字索引、双 A 共鸣与悬停命中） */
export const TITLE_CHARS: readonly { ch: string; x0: number; x1: number; cx: number; cy: number }[] = [
  { ch: 'A', x0: 20, x1: 132, cx: 76, cy: 90 },
  { ch: 'v', x0: 138, x1: 218, cx: 178, cy: 108 },
  { ch: 'e', x0: 226, x1: 312, cx: 269, cy: 106 },
  { ch: 'r', x0: 326, x1: 386, cx: 356, cy: 106 },
  { ch: 'i', x0: 398, x1: 438, cx: 418, cy: 96 },
  { ch: 't', x0: 452, x1: 522, cx: 484, cy: 96 },
  { ch: 'A', x0: 530, x1: 642, cx: 586, cy: 90 },
];

/** 字母 i 顶部四芒星的精确中心（与 SVG 星芒层严格同坐标） */
export const TITLE_STAR = { x: 418, y: 34 } as const;

/** 首尾双 A 顶峰坐标（用于镜像共鸣光弧） */
export const TITLE_APEX = {
  left: { x: 76, y: 20 },
  right: { x: 586, y: 20 },
} as const;

/** 沿 14° 画一道细长平行四边形光刃（用于悬浮横梁与切角衬脚） */
function tiltedBar(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (thickness * 0.5);
  const ny = (dx / len) * (thickness * 0.5);
  ctx.beginPath();
  ctx.moveTo(x0 + nx, y0 + ny);
  ctx.lineTo(x1 + nx, y1 + ny);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.lineTo(x0 - nx, y0 - ny);
  ctx.closePath();
  ctx.fill();
}

/** 画一枚纤细四芒晶星（在 SDF 中落出微微的折射星核，外层由 SVG 叠加锐利针芒） */
function drawStarCore(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, waist: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + waist, cy - waist);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx + waist, cy + waist);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - waist, cy + waist);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx - waist, cy - waist);
  ctx.closePath();
  ctx.fill();
}

/**
 * 在已做好平移缩放的 Canvas2D 上下文中绘制原创半抽象晶构 `AveritA`（纯白实体，供 SDF 烘焙）。
 */
export function drawCustomAveritA(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#ffffff';

  /* ── 1. 首字母 A（左镜塔：左极细上升线 + 顶微悬断口 + 右厚切晶刃 + 14° 悬浮梁） ── */
  // 左腿：极细建筑斜线（离顶峰留 4.5px 悬浮气口）
  tiltedBar(ctx, 27, 150, 72.5, 31, 3.4);
  // 左足微衬线
  ctx.fillRect(18, 148, 22, 2.8);
  // 右腿：宽厚切割水晶刃（顶与底皆带利落 14° 切角）
  ctx.beginPath();
  ctx.moveTo(76, 19);
  ctx.lineTo(84.5, 21.2);
  ctx.lineTo(128, 150);
  ctx.lineTo(114.5, 150);
  ctx.closePath();
  ctx.fill();
  // 右足纤细延长衬线
  ctx.fillRect(108, 148, 25, 2.8);
  // 悬浮 14° 横梁（不碰两腿，悬于光中）
  tiltedBar(ctx, 52, 102, 97, 113.2, 3.6);

  /* ── 2. v（A 的倒影：左厚晶刃下行 + 底微悬断口 + 右细线扬起） ── */
  // 左腿：厚切晶刃，顶边 14° 斜切
  ctx.beginPath();
  ctx.moveTo(141, 64);
  ctx.lineTo(154.5, 67.4);
  ctx.lineTo(177.5, 148);
  ctx.lineTo(169.2, 149.8);
  ctx.closePath();
  ctx.fill();
  // 左顶发丝衬线
  ctx.fillRect(136, 64, 21, 2.6);
  // 右腿：极细建筑斜线，距底尖留 4px 悬浮气口
  tiltedBar(ctx, 181.5, 141.5, 212.5, 65.5, 3.2);
  // 右顶微衬线
  ctx.fillRect(202, 64, 17, 2.6);

  /* ── 3. e（半开光学透镜：厚左晶弧 + 细上下收锋 + 14° 悬浮切梁） ── */
  ctx.beginPath();
  // 外轮廓（逆时针从右上断点绕左至右下开口）
  ctx.moveTo(306, 98);
  ctx.bezierCurveTo(307, 73, 291, 61, 269, 61);
  ctx.bezierCurveTo(242, 61, 226, 80, 226, 106);
  ctx.bezierCurveTo(226, 134, 244, 151, 272, 151);
  ctx.bezierCurveTo(289, 151, 301, 144, 309, 133);
  // 右下收锋厚度
  ctx.lineTo(305.5, 130.5);
  // 内轮廓（左厚右薄，留出高对比水晶透镜弧度）
  ctx.bezierCurveTo(298, 139.5, 287, 145.5, 273, 145.5);
  ctx.bezierCurveTo(251, 145.5, 239.5, 130, 239.5, 106);
  ctx.bezierCurveTo(239.5, 81, 250.5, 66.2, 269.5, 66.2);
  ctx.bezierCurveTo(288.5, 66.2, 301.5, 77, 302.5, 98);
  ctx.closePath();
  ctx.fill();
  // 悬浮 14° 切光横梁（横穿镜腹，两侧微留气口）
  tiltedBar(ctx, 245, 97.5, 307, 113, 3.5);

  /* ── 4. r（居中的静默晶柱 + 悬浮月弧） ── */
  // 主晶柱：顶端 14° 利落斜切
  ctx.beginPath();
  ctx.moveTo(334, 63);
  ctx.lineTo(345.5, 65.9);
  ctx.lineTo(345.5, 150);
  ctx.lineTo(334, 150);
  ctx.closePath();
  ctx.fill();
  // 柱底极细衬脚
  ctx.fillRect(326, 148, 28, 2.8);
  // 右侧悬浮晶弧（与柱身隔 5px 气口，宛如一枚悬停的半月结晶）
  ctx.beginPath();
  ctx.moveTo(351, 79);
  ctx.bezierCurveTo(357, 67, 368, 61.5, 378, 63.5);
  ctx.bezierCurveTo(384.5, 65, 386.5, 70.5, 384, 76);
  ctx.bezierCurveTo(381.5, 80.5, 376, 80, 373.5, 76.5);
  ctx.bezierCurveTo(371, 73, 365.5, 70.5, 359, 73.5);
  ctx.bezierCurveTo(355.5, 75, 353, 77.5, 351.8, 81);
  ctx.closePath();
  ctx.fill();

  /* ── 5. i（纤长星柱 + 悬浮四芒星核） ── */
  // 晶柱：顶 14° 斜切
  ctx.beginPath();
  ctx.moveTo(412.5, 63);
  ctx.lineTo(423.5, 65.8);
  ctx.lineTo(423.5, 150);
  ctx.lineTo(412.5, 150);
  ctx.closePath();
  ctx.fill();
  // 底衬脚
  ctx.fillRect(403, 148, 30, 2.8);
  // 悬浮四芒晶星（取代传统圆点，呼应工具星与星环光标）
  drawStarCore(ctx, TITLE_STAR.x, TITLE_STAR.y, 14.5, 3.4);

  /* ── 6. t（高耸尖塔 + 微微飘逸的收脚 + 14° 悬浮横梁） ── */
  // 主尖塔：顶 14° 切峰，底部优雅折弯收锋
  ctx.beginPath();
  ctx.moveTo(471, 36);
  ctx.lineTo(482, 38.8);
  ctx.lineTo(482, 132);
  ctx.bezierCurveTo(482, 141.5, 487.5, 145.8, 496, 145.2);
  ctx.bezierCurveTo(503, 144.6, 508.5, 141, 513, 136);
  ctx.lineTo(515.5, 138.8);
  ctx.bezierCurveTo(509.5, 146.5, 501.5, 151, 491.5, 151);
  ctx.bezierCurveTo(478, 151, 471, 143.5, 471, 129.5);
  ctx.closePath();
  ctx.fill();
  // 14° 悬浮长横梁（被晶塔分成左右微悬两段，仿佛光线穿透塔身）
  tiltedBar(ctx, 452, 65.5, 467, 69.2, 3.4);
  tiltedBar(ctx, 486.5, 74.1, 519, 82.2, 3.4);

  /* ── 7. 末字母 A（右镜塔：与首 A 严格光学镜像——左厚切晶刃 + 顶微悬断口 + 右极细下行线） ── */
  // 左腿：宽厚切割水晶刃（与首 A 右腿互为镜面）
  ctx.beginPath();
  ctx.moveTo(577.5, 21.2);
  ctx.lineTo(586, 19);
  ctx.lineTo(547.5, 150);
  ctx.lineTo(534, 150);
  ctx.closePath();
  ctx.fill();
  // 左足纤细衬线
  ctx.fillRect(529, 148, 25, 2.8);
  // 右腿：极细建筑斜线（离顶峰留 4.5px 悬浮气口）
  tiltedBar(ctx, 589.5, 31, 635, 150, 3.4);
  // 右足微衬线
  ctx.fillRect(622, 148, 22, 2.8);
  // 悬浮 14° 横梁（呼应首 A）
  tiltedBar(ctx, 565, 102, 610, 113.2, 3.6);
}
