/* ─────────────────────────────────────────────────────────────
   左下角的星：一颗小晶体（±x ±y ±z 六支，与 Ave 身后那颗同形），直接落在地面上，不垫圆片。
   · 2D 画布画平面刻面，不另开 WebGL 上下文；光的方向与棱线的明暗取自 ground.js 的晶体。
   · 几何：每支四片风筝形，凹点取 v = wL / (2L − w) 时四点恰好共面（推导见 ave-star.ts）。
   · 遮挡：六支各占一个以星心为顶、以 45° 面为界的锥，正投影下谁的尖更近谁就在前，
     所以按尖的深度排整支就是准确的次序（按单片的中心排会互相穿插）。同一支朝前的几片不会互相遮。
   · 平时停在六芒的角度；悬停、开合时转，两根轴叠着走、先快后慢，停下来正好是自身的对称位。
   · 原型与对照：design/mocks/toolstar-crystal/
   ───────────────────────────────────────────────────────────── */
import { clamp } from './lib';

type V3 = [number, number, number];
type Face = { q: V3[]; n: V3 };

const D = Math.PI / 180;
const SIZE = 48; // 画布边长（CSS px），与 .ts-star 同大
const R = 23; // 支长；停着时投影约 19px
const W = 0.12;
const V = W / (2 - W);

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c: V3, a = 1) => `rgba(${c.map((x) => Math.round(clamp(x, 0, 1) * 255)).join(',')},${a})`;

/* 六支，每支四片：尖、两侧凹棱、凹点 */
const ARMS: { tip: V3; faces: Face[] }[] = [];
for (let ax = 0; ax < 3; ax++)
  for (const s of [1, -1]) {
    const put = (a: number, b: number, c: number): V3 => {
      const v: V3 = [0, 0, 0];
      v[ax] = a * s;
      v[(ax + 1) % 3] = b;
      v[(ax + 2) % 3] = c;
      return v;
    };
    const tip = put(1, 0, 0);
    const faces: Face[] = [];
    for (const b of [1, -1])
      for (const c of [1, -1]) {
        const q = [tip, put(W, W * b, 0), put(V, V * b, V * c), put(W, 0, W * c)];
        // 平面 n·p = 1：过尖得 n[ax] = s，过两侧凹棱得另外两个分量
        const k = (1 - W) / W;
        faces.push({ q, n: norm(put(1, k * b, k * c)) });
      }
    ARMS.push({ tip, faces });
  }

/* 一支的四条棱：[一侧的面, 另一侧的面, 棱的另一头在前一面 q 里的序号]（面的次序 ++ +− −+ −−） */
const EDGES = [[0, 1, 1], [2, 3, 1], [0, 2, 3], [1, 3, 3]] as const;

const L = norm([-0.48, 0.72, 0.5]);
const H = norm([-0.48, 0.72, 1.5]);

/** 先绕自身 x 转 b、再绕自身 y 转 a，最后摆到停着的那个角度（yaw −45°、pitch 35.264°） */
function pose(a: number, b: number) {
  const ca = Math.cos((a - 45) * D), sa = Math.sin((a - 45) * D);
  const cb = Math.cos(b * D), sb = Math.sin(b * D);
  const cp = Math.cos(35.264 * D), sp = Math.sin(35.264 * D);
  return ([x, y, z]: V3): V3 => {
    const y1 = y * cb - z * sb;
    const z1 = y * sb + z * cb;
    const x2 = x * ca + z1 * sa;
    const z2 = -x * sa + z1 * ca;
    return [x2, y1 * cp - z2 * sp, y1 * sp + z2 * cp];
  };
}

export function createToolStar(cv: HTMLCanvasElement) {
  const g = cv.getContext('2d');
  let a = 0, b = 0, aTo = 0, bTo = 0;
  let day = 1, dayTo = 1;
  let turn = 1;

  // 先画在 4 倍大的底稿上，再两次对半缩到恰好一格对一格屏幕像素：
  // 尖端不足一像素宽，直接画会断成一截一截；让浏览器按非整数比例去缩（125% / 150% 缩放）也会毛
  const big = document.createElement('canvas');
  const half = document.createElement('canvas');
  const bg = big.getContext('2d');
  const hg = half.getContext('2d');

  function draw() {
    if (!g || !bg || !hg) return;
    drawn = devicePixelRatio;
    const px = Math.round(SIZE * (devicePixelRatio || 1));
    if (cv.width !== px || big.width !== px * 4) {
      cv.width = cv.height = px;
      half.width = half.height = px * 2;
      big.width = big.height = px * 4;
    }
    paint(bg, px * 4);
    hg.clearRect(0, 0, px * 2, px * 2);
    hg.drawImage(big, 0, 0, px * 2, px * 2);
    // 最后一步错开一点叠四次取平均：低倍屏上斜尖的台阶就化开了；高倍屏像素够细，错得很少
    const o = devicePixelRatio >= 2 ? 0.12 : 0.3;
    g.clearRect(0, 0, px, px);
    [[-o, -o], [o, -o], [-o, o], [o, o]].forEach(([x, y], i) => {
      // 逐层按 1/(i+1) 混进去：先把已有的压淡，再加上这一层，四层等权
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = `rgba(0,0,0,${i / (i + 1)})`;
      g.fillRect(0, 0, px, px);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 1 / (i + 1);
      g.drawImage(half, x, y, px, px);
      g.globalAlpha = 1;
    });
    g.globalCompositeOperation = 'source-over';
  }

  // 换了缩放或换了屏幕：按新的像素密度重画一遍
  let drawn = 0;
  addEventListener('resize', () => drawn !== devicePixelRatio && draw());

  function paint(g: CanvasRenderingContext2D, px: number) {
    g.setTransform(px / SIZE, 0, 0, px / SIZE, px / 2, px / 2);
    g.clearRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);

    // 身后一圈很淡的底色：地面亮到同一个明度时，棱线也还分得出来
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, SIZE / 2);
    const hc = mix([0.027, 0.039, 0.075], [0.925, 0.937, 0.98], day);
    halo.addColorStop(0, rgb(hc, 0.66));
    halo.addColorStop(0.5, rgb(hc, 0.34));
    halo.addColorStop(1, rgb(hc, 0));
    g.fillStyle = halo;
    g.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);

    const at = pose(a, b);
    const xy = (v: V3) => { const p = at(v); return [p[0] * R, -p[1] * R] as const; };
    g.lineJoin = 'round';
    // 停着时三支一样近：深度取到百分位，再按屏幕上的方位排，次序只看位置、不看是哪一支
    const arms = ARMS.map((m) => {
      const t = at(m.tip);
      return { m, z: Math.round(t[2] * 100), w: Math.atan2(t[1], t[0]) };
    }).sort((p, q) => p.z - q.z || p.w - q.w);
    for (const { m } of arms) {
      const front = m.faces.map((f) => ({ f, n: at(f.n) })).filter((o) => o.n[2] > 1e-3);
      const fills = front.map(({ f, n }) => {
        const lam = dot(n, L);
        const k = 0.5 + 0.5 * lam;
        const sp = 0.3 * Math.pow(Math.max(dot(n, H), 0), 14);
        const night = mix([0.17, 0.17, 0.33], [0.8, 0.77, 0.95], k * k);
        const wake = mix([0.27, 0.28, 0.48], [0.9, 0.9, 1], k * k * k);
        const tipC = mix(night, wake, day).map((x) => x + sp) as V3;
        const hubC = mix(mix(night, [0.44, 0.4, 0.68], 0.5), mix(wake, [0.5, 0.47, 0.72], 0.5), day);
        const P = f.q.map(xy);
        const fill = g.createLinearGradient(P[2][0], P[2][1], P[0][0], P[0][1]);
        fill.addColorStop(0, rgb(hubC));
        fill.addColorStop(1, rgb(tipC));
        const path = new Path2D();
        P.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
        path.closePath();
        return { path, fill };
      });
      // 先各描一道同色边垫底，盖住相邻两片之间抗锯齿漏出来的缝；面全部后填，谁也不压谁
      g.lineWidth = 0.3;
      for (const { path, fill } of fills) {
        g.strokeStyle = fill;
        g.stroke(path);
      }
      for (const { path, fill } of fills) {
        g.fillStyle = fill;
        g.fill(path);
      }
      // 棱线在这一支的面都铺完之后画，到中心淡掉。一条棱只描一次，颜色取两侧两片按朝向的加权：
      // 各描一遍的话谁后描谁盖住谁，转完归零、两片对调时高光会跳一下
      const T = xy(m.tip);
      const lines: { c: V3; on: number; x: number; y: number }[] = [];
      for (let i = 0; i < 4; i++) {
        let sum = 0;
        let c: V3 = [0, 0, 0];
        for (const f of [m.faces[EDGES[i][0]], m.faces[EDGES[i][1]]]) {
          const n = at(f.n);
          if (n[2] <= 0) continue;
          const lam = dot(n, L);
          const fr = Math.pow(1 - n[2], 2.1);
          const e = mix(
            mix([0.46, 0.45, 0.66], [1, 0.98, 1], clamp(0.24 + 0.7 * lam + 0.45 * fr, 0, 1)),
            mix([0.22, 0.22, 0.4], [0.46, 0.45, 0.66], clamp(lam, 0, 1)),
            day,
          );
          c = c.map((x, k) => x + e[k] * n[2]) as V3;
          sum += n[2];
        }
        if (!sum) continue;
        c = c.map((x) => x / sum) as V3;
        const on = Math.min(1, sum / 0.05); // 快转到背面的棱慢慢淡掉
        const [x, y] = xy(m.faces[EDGES[i][0]].q[EDGES[i][2]]);
        lines.push({ c, on, x, y });
      }
      // 几条棱在尖上叠在一起：尖上共用一个颜色，往里再各归各的
      const all = lines.reduce((t, l) => t + l.on, 0) || 1;
      const tipC = [0, 1, 2].map((k) => lines.reduce((t, l) => t + l.c[k] * l.on, 0) / all) as V3;
      for (const { c, on, x, y } of lines) {
        const s = g.createLinearGradient(T[0], T[1], x, y);
        s.addColorStop(0, rgb(tipC, 0.8 * on));
        s.addColorStop(0.16, rgb(c, 0.78 * on));
        s.addColorStop(0.6, rgb(c, 0.62 * on));
        s.addColorStop(1, rgb(c, 0));
        g.strokeStyle = s;
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(T[0], T[1]);
        g.lineTo(x, y);
        g.stroke();
      }
    }
  }

  const moving = () => Math.abs(aTo - a) + Math.abs(bTo - b) > 0.02;

  return {
    draw,
    /** 走一帧；还在动就返回 true */
    step(dt: number, still: boolean) {
      const was = moving() || Math.abs(dayTo - day) > 0.004;
      if (!was) return false;
      const k = still ? 1 : 1 - Math.exp(-dt * 4.2);
      a += (aTo - a) * k;
      b += (bTo - b) * k;
      day += (dayTo - day) * (still ? 1 : 1 - Math.exp(-dt * 7));
      if (!moving()) a = b = aTo = bTo = 0; // 90° 的整数倍都是同一个样子，归零不跳
      if (Math.abs(dayTo - day) <= 0.004) day = dayTo;
      draw();
      return moving() || day !== dayTo;
    },
    /** 悬停：转一下；还在转就不叠 */
    nudge() {
      if (moving()) return;
      turn = -turn;
      aTo += 90 * turn;
      bTo += 90;
    },
    /** 开合：接着当前的位姿再转过去 */
    flip() {
      aTo += 90 * turn;
      bTo += 90;
    },
    look(isDay: boolean) {
      dayTo = isDay ? 1 : 0;
    },
  };
}
