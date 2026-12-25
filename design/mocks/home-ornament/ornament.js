/* 主页装饰稿。由 shots.cjs 在浏览器里拼到 ground.js 末尾（不改 src）：
   包住 createGround，把装饰喂进原来的管线——光走 under 层（落地成像素），物走晶体那一遍。
   window.__orn = { ring, star, jewel } */
export function createGround(canvas) {
  const G = __createGround(canvas);
  const O = window.__orn || {};
  G.mesh('o-star', starMesh(1, 0.088));
  G.mesh('o-shard', shard(11));
  G.mesh('o-needle', bipyramid(4, 1, 0.7, 0.3));
  G.mesh('o-four', fourMesh(0.075, 0.1));
  /* 小星：x, 臂长, 歪角, 色, 离线多远（缺省 = 落在线上） */
  const STARS = [[300, 68, 14, 'g'], [92, 20, 14, 'i'], [688, 28, 14, 'r'], [966, 18, 31, 'g'], [1312, 48, 14, 'r'], [1120, 38, 14, 'i', -390], [1236, 15, 31, 'g', -330], [1010, 13, 14, 'r', -300]];
  let day = 0; // 昼：光芯不走白（乘上去等于没有），改走色本身
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  const ROSE = [255, 176, 206], GOLD = [255, 222, 164], ICE = [190, 214, 255], LILAC = [206, 190, 255], WHITE = [255, 250, 248];
  const rgba = (k, a) => `rgba(${k[0]},${k[1]},${k[2]},${Math.max(0, Math.min(1, a))})`;
  const lineY = (x) => innerHeight * 0.58 + (x - innerWidth / 2) * 0.2493;
  /* 环：与 14° 线相切于 T；圆心在线的下方 */
  const geo = () => {
    const u = innerWidth / 1440, tx = 300 * u, R = 620 * u, a = Math.atan(0.2493);
    return { u, R, tx, ty: lineY(tx), cx: tx - Math.sin(a) * R, cy: lineY(tx) + Math.cos(a) * R };
  };
  function glow(x, y, r, col, a, sx = 1, sy = 1, rot = 0) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(sx, sy);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(day > 0.5 ? col : WHITE, a)); g.addColorStop(0.3, rgba(col, a * 0.55)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore();
  }
  function ring(x, y, r, wi, wo, inner, outer, a) {
    const R = r + wo, g = c.createRadialGradient(x, y, 0, x, y, R), m = r / R;
    g.addColorStop(0, rgba(inner, 0)); g.addColorStop((r - wi) / R, rgba(inner, 0)); g.addColorStop(m, rgba(inner, a));
    for (const [k, v] of [[0.12, 0.6], [0.34, 0.27], [0.62, 0.09]]) g.addColorStop(m + (1 - m) * k, rgba(outer, a * v));
    g.addColorStop(1, rgba(outer, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
  }
  /* 像素四芒星：逐格算亮度，正落在地面的格上 */
  function pixelStar(x, y, L, rot, col) {
    const q = 4, X = Math.floor(x / q) * q + 2, Y = Math.floor(y / q) * q + 2, cs = Math.cos(rot), sn = Math.sin(rot), n = Math.ceil(L / q);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const px = i * q, py = j * q, a = Math.abs(px * cs + py * sn), b = Math.abs(-px * sn + py * cs);
      const arm = (al, ac) => { const k = 1 - al / L; if (k <= 0) return 0; const w = 2.1 + 5 * k * k * k * (L / 60); return ac <= w ? Math.pow(k, 0.8) : 0; };
      const v = Math.max(arm(a, b), arm(b, a)); if (v < 0.04) continue;
      c.fillStyle = rgba(day > 0.5 ? col : v > 0.72 ? WHITE : col, v); c.fillRect(X + px - 2, Y + py - 2, q, q);
    }
  }
  function paint(under) {
    const W = innerWidth, H = innerHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    if (under) c.drawImage(under, 0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    const g = geo(), u = g.u;
    if (O.ring) {
      ring(g.cx, g.cy, g.R, 16 * u, 84 * u, day > 0.5 ? ROSE : GOLD, LILAC, 0.5 + day * 0.35);
      ring(g.cx, g.cy, g.R * 0.86, 7 * u, 22 * u, ROSE, ROSE, 0.26 + day * 0.3);
      ring(g.cx, g.cy, g.R * 0.62, 6 * u, 16 * u, ICE, ICE, 0.2 + day * 0.3);
      // 切点与右肩各一枚幻日，顺着环的切向拉长
      const at = (deg, r, col, a, sx) => { const t = deg * Math.PI / 180; glow(g.cx + Math.cos(t) * g.R, g.cy + Math.sin(t) * g.R, r * u, col, a, sx, 1, t + Math.PI / 2); };
      at(-76, 46, GOLD, 0.75, 2.3); at(-31, 34, ROSE, 0.6, 2);
    }
    if (O.star) { const s = O.ring ? [220 * u, H * 0.82] : [215 * u, H * 0.978]; glow(s[0], s[1], (O.ring ? 230 : 400) * u, ROSE, 0.2); }
    if (O.small) {
      const N = { g: [255, 214, 140], r: [255, 160, 198], i: [176, 206, 255] }, D = { g: [255, 176, 84], r: [255, 120, 172], i: [104, 150, 255] };
      for (const [x, L, rot, k, dy] of STARS) {
        const X = x * u, Y = lineY(X) + (dy || 0) * u, col = (day > 0.5 ? D : N)[k];
        glow(X, Y, L * u * (O.small === 'px' ? 0.5 : 0.8), col, O.small === 'px' ? 0.4 : 0.42);
        if (O.small === 'px') pixelStar(X, Y, L * u, rot * Math.PI / 180, col);
      }
    }
    return cv;
  }
  const deg = Math.PI / 180;
  function extras() {
    const u = innerWidth / 1440, H = innerHeight, g = geo(), out = [];
    if (O.star) {
      // 星尖投影长 ≈ 0.925 × size。单独一颗：尖正好顶到线上那颗金星；和环一起：整颗收在环里，尖抵着粉环、指着切点
      const ax = Math.atan(0.2493), k = 290 * u; // 环心 → 切点那条轴上
      const x = O.ring ? g.cx + Math.sin(ax) * k : 215 * u, y = O.ring ? g.cy - Math.cos(ax) * k : H * 0.978;
      const dx = g.tx - x, dy = y - g.ty, reach = O.ring ? g.R * 0.86 - k : Math.hypot(dx, dy);
      const s = { x, y, size: reach / 0.925, rot: euler(35.264 * deg, 45 * deg, -Math.atan2(dx, dy)), a: 0.5 };
      out.push({ mesh: 'o-star', tint: [1, 0.77, 0.87], glow: 0.1, ...s });
    }
    if (O.small === 'xt') {
      const T = { g: [1, 0.86, 0.6], r: [1, 0.72, 0.85], i: [0.76, 0.87, 1] };
      for (const [x, L, rot, k, dy] of STARS) out.push({ mesh: 'o-four', x: x * u, y: lineY(x * u) + (dy || 0) * u, size: L * u * 1.05, rot: euler(0.3, 0.34, -rot * deg), a: 1, tint: T[k], glow: 0.9 });
    }
    if (O.jewel) {
      const chips = [ // x, 离线多远, 大小, 形, 色, 转
        [462, -34, 9, 'o-shard', 1, 0.4], [497, 30, 6, 'o-needle', 0, 0.9], [596, -26, 13, 'o-needle', 0, 0.5], [630, -52, 5, 'o-shard', 2, 1.4],
        [738, -46, 7, 'o-needle', 2, 2.4], [752, 34, 11, 'o-needle', 0, 1.1], [878, -40, 15, 'o-needle', 1, 2.2], [916, -72, 6, 'o-needle', 0, 0.2],
        [1010, 34, 8, 'o-needle', 1, 1.8], [1026, -42, 11, 'o-needle', 2, 0.7], [1160, -44, 13, 'o-needle', 1, 2.8], [1206, -20, 6, 'o-shard', 0, 0.3],
      ];
      const T = [[1, 0.74, 0.84], [1, 0.87, 0.64], [0.78, 0.88, 1]];
      for (const [x, dy, s, m, t, r] of chips) out.push({ mesh: m, x: x * u, y: lineY(x * u) + dy * u, size: s * u, rot: euler(r, r * 1.7, r * 0.9), a: 0.95, tint: T[t], glow: 0.35 });
    }
    return out;
  }
  return { ...G, draw(f) {
    if (window.__orn) { f.time = 21; day = f.day; f.crystals = [...extras(), ...f.crystals]; if (O.ring || O.star || O.small) f.under = paint(f.under); }
    G.draw(f);
  } };
}

/* 四芒晶星：四支等长细锥，正反各起一道脊，一体 */
function fourMesh(w, z) {
  const tris = [], d = w * 0.7071;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, at = (x, y) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, 0];
    for (const s of [1, -1]) { const t = at(1, 0), c = [0, 0, z * s]; tris.push([t, at(d, d), c], [t, c, at(d, -d)]); }
  }
  return flatten(tris);
}
