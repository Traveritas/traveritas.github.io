import { createGround, euler, NIGHTS, QUIETS } from '../../../src/scripts/ground.js';
const $ = (i) => document.getElementById(i), root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180;
const ground = createGround($('g')), O = $('o'), g2 = O.getContext('2d');
const RM = matchMedia('(prefers-reduced-motion: reduce)');

/* ── 几何 ── */
/* 一体的三轴星（与 Ave 那颗同一种切法）：24 片平风筝，只在尖到凹棱的真棱上画线，中心不画 */
function starKite(w) {
  const P = [], B = [], v = w / (2 - w);
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    const V = [v * x, v * y, v * z], xy = [w * x, w * y, 0], yz = [0, w * y, w * z], zx = [w * x, 0, w * z];
    for (const [t, a, b] of [[[x, 0, 0], xy, zx], [[0, y, 0], yz, xy], [[0, 0, z], zx, yz]])
      for (const e of [a, b]) { P.push(...t, ...e, ...V); B.push(1, 1, 0, 1, 1, 0, 1, 1, 1); }
  }
  return { P: new Float32Array(P), B: new Float32Array(B), n: P.length / 3 };
}
/* 正八面体的八片：各是一枚薄玻璃，沿自己的法线离开 out 那么远 */
const SIGNS = [];
for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) SIGNS.push([x, y, z]);
const TH = 0.045;
function plateVerts([x, y, z], out, inset = 0.95) {
  const n = [x, y, z].map((q) => q / Math.sqrt(3)), c = [x / 3, y / 3, z / 3];
  const at = (d) => [[x, 0, 0], [0, y, 0], [0, 0, z]].map((p) => p.map((q, i) => c[i] + (q - c[i]) * inset + n[i] * d));
  return [at(out), at(out - TH)];
}
function plate(s, out) {
  const [A, C] = plateVerts(s, out), P = [], B = [];
  const tri = (a, b, c, m) => { P.push(...a, ...b, ...c); B.push(1, m, 0, 0, 1, 0, 0, m, 1); };
  tri(...A, 0); tri(...C, 0);
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; tri(A[i], A[j], C[j], 1); tri(A[i], C[j], C[i], 1); }
  return { P: new Float32Array(P), B: new Float32Array(B), n: P.length / 3 };
}
const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
const FLAT = 0.85, ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const flat = (m, v) => { const p = apply(m, v), k = 1 - p[2] * 0.22 * FLAT; return [p[0] * k, p[1] * k, p[2]]; };
function posed(mesh, m) { const P = new Float32Array(mesh.P.length); for (let i = 0; i < P.length; i += 3) P.set(flat(m, [mesh.P[i], mesh.P[i + 1], mesh.P[i + 2]]), i); return { ...mesh, P }; }
const REST = [35.264 * D, 45 * D];

/* ── 两颗星 ── */
const STARS = [
  { id: 'piano', w: 0.125, tint: [0.58, 0.80, 1.0], hue: [150, 196, 255] },
  { id: 'site', w: 0.215, tint: [0.84, 0.60, 1.0], hue: [206, 160, 255] },
].map((s, i) => ({ ...s, i, x: 0, y: 0, size: 50, a: 0, b: 0, state: 'home', near: 0, hover: false, btn: document.querySelectorAll('.star')[i], name: document.querySelectorAll('.name')[i], placed: false }));
STARS.forEach((s) => { s.mesh = starKite(s.w); });
let held = null; // 装置里的那颗
let drag = null, mode = 0, day = 1, dayT = 1, muted = false;

/* ── 布局 ── */
let W = 0, H = 0, L = {};
function layout() {
  W = innerWidth; H = innerHeight;
  const d = Math.min(devicePixelRatio || 1, 2);
  O.width = W * d; O.height = H * d;
  const nar = W < 760, h = H - $('bar').offsetHeight;
  const R = Math.min(nar ? W * 0.27 : W * 0.115, h * 0.23);
  const slots = [
    { x: nar ? W / 2 : W * 0.6, y: h * (nar ? 0.36 : 0.5), size: R },
    { x: nar ? W * 0.24 : W * 0.4, y: h * (nar ? 0.3 : 0.42), size: R * 0.62 },
    { x: nar ? W * 0.56 : W * 0.6, y: h * (nar ? 0.38 : 0.5), size: R * 0.55 },
  ];
  L = { nar, h, R, slots, home: STARS.map((_, i) => (nar ? { x: W * (0.28 + 0.44 * i), y: h * 0.8 } : { x: W * 0.17, y: h * (mode === 2 ? 0.6 + 0.24 * i : 0.33 + 0.32 * i) })), hs: nar ? 38 : 48 };
}
addEventListener('resize', layout);

/* ── 声音 ── */
let ac, bus;
const songs = {};
const dec = (s) => ac.decodeAudioData(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
function audio() {
  if (!ac) {
    ac = new AudioContext(); bus = ac.createGain(); bus.gain.value = muted ? 0 : 1; bus.connect(ac.destination);
    for (const s of STARS) {
      const o = (songs[s.id] = { pos: 0, on: false, face: {}, fx: {}, lv: 0 });
      o.hp = new BiquadFilterNode(ac, { type: 'highpass', frequency: 520, Q: 0.4 });
      o.lp = new BiquadFilterNode(ac, { type: 'lowpass', frequency: 2400, Q: 0.4 });
      o.gain = ac.createGain(); o.gain.gain.value = 0;
      o.an = new AnalyserNode(ac, { fftSize: 4096, smoothingTimeConstant: 0.55 });
      o.hp.connect(o.lp).connect(o.gain).connect(bus); o.hp.connect(o.an);
      o.ready = Promise.all(['wake', 'dream'].map(async (f) => {
        const g = ac.createGain(); g.connect(o.hp);
        o.face[f] = { g, buf: await dec(SND[s.id][f].loop) };
        for (const n of ['tap', 'confirm', 'star-close']) o.fx[n + f] = await dec(SND[s.id][f][n]);
      }));
    }
  }
  if (ac.state !== 'running') ac.resume();
}
/* 每颗星里的曲子各走各的：取回时停在那儿，下次从那儿接着响 */
function run(o) {
  if (o.on) return; o.on = true;
  o.ready.then(() => {
    if (!o.on || o.src) return;
    const t = ac.currentTime + 0.03; o.t0 = t - o.pos;
    o.src = Object.values(o.face).map(({ g, buf }) => { const s = new AudioBufferSourceNode(ac, { buffer: buf, loop: true }); s.connect(g); s.start(t, o.pos % buf.duration); return s; });
  });
}
function halt(o) {
  o.on = false; if (!o.src) return;
  o.pos = (ac.currentTime - o.t0) % o.face.wake.buf.duration; o.src.forEach((s) => s.stop()); o.src = null;
}
function fx(s, n, vol = 0.8) { if (!ac) return; const o = songs[s.id], b = o.fx[n + (dayT ? 'wake' : 'dream')]; if (!b) return; const src = new AudioBufferSourceNode(ac, { buffer: b }), g = new GainNode(ac, { gain: vol }); src.connect(g).connect(bus); src.start(); }
/* 还在星里：又薄又小；进了装置：两头的滤波在一秒里打开，声音出来 */
function mixAudio() {
  if (!ac) return;
  const t = ac.currentTime, near = drag?.moved && drag.s !== held ? drag.s.near : 0;
  for (const s of STARS) {
    const o = songs[s.id], inn = held === s, other = held && held !== s;
    const peek = drag?.s === s && drag.moved ? 0.1 + 0.32 * s.near : s.hover && !other ? 0.14 : 0;
    const lv = inn ? 1 - 0.8 * near : peek;
    if (lv > 0) { run(o); o.idle = 0; } else if (o.on && (o.idle = (o.idle || 0) + 1) > 90) halt(o);
    o.gain.gain.setTargetAtTime(lv * (s.id === 'site' ? 0.78 : 1), t, lv > 0 ? 0.22 : 0.3);
    o.hp.frequency.setTargetAtTime(inn ? 20 : 520, t, 0.35);
    o.lp.frequency.setTargetAtTime(inn ? 20000 : 2400, t, 0.4);
    if (o.face.wake?.g && o.face.dream?.g) { o.face.wake.g.gain.setTargetAtTime(Math.sin(day * Math.PI / 2), t, 0.05); o.face.dream.g.gain.setTargetAtTime(Math.cos(day * Math.PI / 2), t, 0.05); }
  }
}
/* 频带：对数分 NB 条，各按自己近来的最响处归一，所以低音高音都看得见 */
const NB = 24, band = new Float32Array(NB), peak = new Float32Array(NB).fill(0.12), spec = new Float32Array(2048);
const HN = 420, hist = Array.from({ length: HN }, () => new Float32Array(NB)); let hi = 0, hAcc = 0;
function listen(dt) {
  const o = held && ac && songs[held.id], live = o?.src && held.lock > 0.6 && !muted;
  if (live) o.an.getFloatFrequencyData(spec);
  const hz = (ac?.sampleRate || 48000) / 4096;
  for (let k = 0; k < NB; k++) {
    let v = 0;
    if (live) {
      const a = Math.max(2, Math.floor(70 * 2 ** (k * 6 / NB) / hz)), b = Math.max(a + 1, Math.ceil(70 * 2 ** ((k + 1) * 6 / NB) / hz));
      let m = -120; for (let i = a; i < b; i++) m = Math.max(m, spec[i]);
      v = clamp((m + 78) / 52);
      peak[k] = Math.max(0.12, v, peak[k] * (1 - dt * 0.05)); v = Math.pow(v / peak[k], 3.2);
    }
    band[k] += (v - band[k]) * Math.min(1, dt * (v > band[k] ? 26 : 5));
  }
  for (hAcc += dt; hAcc > 1 / 60; hAcc -= 1 / 60) { hi = (hi + 1) % HN; hist[hi].set(band); }
}
const past = (sec, k) => { const f = Math.round(sec * 60); return f < 0 || f >= HN ? 0 : hist[(hi - f + HN * 2) % HN][k]; };
const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += band[i]; return s / (b - a); };

/* ── 收与放 ── */
const twist = (s) => { s.a += 180 * (Math.random() < 0.5 ? 1 : -1); s.b += 90; }; // 落定时都是自身的对称位
function take(s) {
  if (held === s) return;
  if (held) give(held, false);
  held = s; s.state = 'in'; s.lock = 0; s.rung = false; twist(s); sync();
}
function give(s, sound = true) { s.state = 'home'; if (held === s) held = null; twist(s); if (sound) fx(s, 'star-close', 0.7); sync(); }
function sync() { STARS.forEach((s) => { s.btn.setAttribute('aria-pressed', held === s); s.name.classList.toggle('in', held === s); }); }

for (const s of STARS) {
  const b = s.btn;
  b.onpointerenter = (e) => { s.hover = e.pointerType === 'mouse'; };
  b.onpointerleave = () => { s.hover = false; };
  b.onpointerdown = (e) => { if (e.button) return; audio(); b.setPointerCapture(e.pointerId); drag = { s, x0: e.clientX, y0: e.clientY, dx: s.x - e.clientX, dy: s.y - e.clientY, px: e.clientX, py: e.clientY, moved: false }; };
  b.onpointermove = (e) => {
    if (drag?.s !== s) return; drag.px = e.clientX; drag.py = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; fx(s, 'tap', 0.7); if (held === s) { held = null; sync(); } s.state = 'drag'; }
  };
  b.onpointerup = () => { if (drag?.s !== s) return; const m = drag.moved; drag = null; if (m) { b._skip = true; setTimeout(() => (b._skip = false)); s.near > 0.35 ? take(s) : give(s); } };
  b.onpointercancel = () => { if (drag?.s === s) { const m = drag.moved; drag = null; if (m) give(s, false); } };
  b.onclick = () => { if (b._skip) return; audio(); held === s ? give(s) : take(s); };
}
for (const b of document.querySelectorAll('[data-m]')) b.onclick = () => { mode = +b.dataset.m; layout(); hist.forEach((h) => h.fill(0)); for (const x of document.querySelectorAll('[data-m]')) x.setAttribute('aria-pressed', x === b); };
$('face').onclick = () => { dayT = 1 - dayT; root.dataset.face = dayT ? 'wake' : 'dream'; };
$('mute').onclick = () => { muted = !muted; $('mute').setAttribute('aria-pressed', muted); if (ac) bus.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.06); };

/* ── 落在地上的光（与地面同一套像素格） ── */
const U = document.createElement('canvas'), ug = U.getContext('2d'); let img;
let rays = {};
let hue = [190, 190, 255];
function groundLight(slot, time) {
  const w = Math.ceil(W / 4), h = Math.ceil(H / 4);
  if (U.width !== w || U.height !== h || !img) { U.width = w; U.height = h; img = ug.createImageData(w, h); }
  const A = img.data; A.fill(0);
  if (mode === 2) return null;
  let any = held ? 1 : 0; if (!any) for (let i = 0; i < 40 && !any; i++) for (let k = 0; k < NB; k += 5) if (past(i / 6, k) > 0.02) any = 1;
  if (!any) return null;
  const put = (x, y, a, c = hue) => { const p = (y * w + x) * 4; A[p] = c[0]; A[p + 1] = c[1]; A[p + 2] = c[2]; A[p + 3] = clamp(a) * 255; };
  if (mode === 0) {
    /* 六个尖各放出一束，三根轴分走低、中、高；越往外越是先前的声音 */
    const v = Math.max(150, W * 0.16), key = [w, h, slot.x, slot.y, slot.size].join();
    if (rays.key !== key) {
      rays = { key, px: [], s: [], w: [], k: [] };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x * 4 + 2 - slot.x, dy = y * 4 + 2 - slot.y, q = dy * 0.8660254;
        const d = Math.max(Math.abs(dx), Math.abs(dx / 2 + q), Math.abs(dx / 2 - q)) / 0.8660254 - slot.size * 0.84;
        if (d < 0 || d > v * 4) continue;
        const th = Math.atan2(dy, dx) + Math.PI / 2, n = Math.round(th / (Math.PI / 3)), off = Math.abs(th - n * Math.PI / 3) * Math.hypot(dx, dy), wd = 6 + d * 0.13;
        rays.px.push(y * w + x); rays.s.push(d); rays.k.push(((n % 3) + 3) % 3);
        rays.w.push((Math.exp(-(off * off) / (wd * wd)) * 0.95 + 0.1) * Math.exp(-d / (v * 1.5)));
      }
    }
    for (let i = 0; i < rays.px.length; i++) {
      const wt = rays.w[i]; if (wt < 0.03) continue;
      const T = RM.matches ? 0 : rays.s[i] / v, k = rays.k[i] * 7;
      const e = Math.max(past(T, k + 2), past(T, k + 5), past(T, k + 8)) * wt * lerp(1, 0.72, day);
      if (e > 0.03) put(rays.px[i] % w, Math.floor(rays.px[i] / w), e);
    }
  } else {
    /* 从玻璃的另一侧淌出去：上高下低，一条频带一行，顺着 14° 往外走 */
    const p = pane(slot), x0 = p.x + p.w, v = Math.max(90, (W - x0) / 5.2), rh = p.h / NB;
    for (let x = Math.max(0, Math.ceil(x0 / 4)); x < w; x++) {
      const s = x * 4 - x0, T = RM.matches ? 0 : s / v, fan = 1 + s / (p.h * 2.6), fade = Math.exp(-s / (v * 3.4));
      for (let k = 0; k < NB; k++) {
        const e = past(T, k) * fade; if (e < 0.04) continue;
        const cy = p.y + p.h / 2 + ((NB / 2 - k - 0.5) * rh) * fan + s * 0.2493, half = rh * fan * (0.16 + 0.3 * e);
        const c = [lerp(hue[0], 255, k / NB * 0.35), lerp(hue[1], 236, 0.25 * k / NB), lerp(hue[2], 255, 0.2)];
        for (let y = Math.max(0, Math.round((cy - half) / 4)); y <= Math.min(h - 1, Math.round((cy + half) / 4)); y++) put(x, y, e, c);
      }
    }
  }
  ug.putImageData(img, 0, 0); return U;
}
const pane = (s) => ({ x: s.x - s.size * 0.12, y: s.y - s.size * 1.75, w: s.size * 0.95, h: s.size * 3.5 });

/* ── 细线（压在晶体之上的一层） ── */
function hexagram(x, y, R, w, a, ink) { // 空位：星的轮廓
  g2.beginPath();
  for (let i = 0; i < 12; i++) { const r = i % 2 ? R * w : R, t = (i * 30 - 90) * D; g2.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); }
  g2.closePath(); g2.strokeStyle = ink(a); g2.lineWidth = 1; g2.stroke();
}
let open = 1, phase = 0;
function drawString(slot, ink) {
  const m = 0.2493, len = Math.hypot(W, W * m), N = Math.round(W / 3), on = held ? clamp((held.lock - 0.4) / 0.5) : 0, cut = slot.size * 0.71 * on;
  const y = (x) => slot.y + (x - slot.x) * m;
  const pull = drag?.moved ? drag.s.near : 0;
  const line = (ph, a, lw) => {
    g2.beginPath(); let pen = false;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * W, side = x < slot.x, far = Math.abs(x - slot.x) - cut; if (far < 0) { pen = false; if (cut) continue; }
      const l = (side ? slot.x : W - slot.x) - cut, u = clamp(far / l);
      let d = 0; for (let k = 0; k < 9; k++) d += Math.max(band[k * 2 + 1], band[k * 2 + 2]) * (k % 2 ? -1 : 1) * Math.sin(Math.PI * (k + 1) * u) * Math.sin(ph * (1 + k * 0.62) + k * 1.7 + (side ? 0.6 : 0)) / (1 + k * 0.34);
      d *= Math.min(L.h * 0.085, W * 0.06, 74);
      d += (side ? -1 : 1) * slot.size * 0.232 * on * Math.exp(-Math.max(0, far) / 130);
      d += pull * 16 * Math.exp(-(((x - slot.x) / 120) ** 2)) * Math.sign(drag?.py - y(x) || 1);
      pen ? g2.lineTo(x, y(x) + d) : g2.moveTo(x, y(x) + d); pen = true;
    }
    g2.strokeStyle = ink(a); g2.lineWidth = lw; g2.stroke();
  };
  const loud = avg(0, NB);
  if (loud > 0.01 && !RM.matches) for (let j = 7; j > 0; j--) line(phase - j * 0.16, 0.3 * (1 - j / 8), 0.8);
  line(phase, 0.62, 1.1);
}

/* ── 每帧 ── */
let last = performance.now(), gt = 40;
layout();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; gt += dt;
  day += (dayT - day) * Math.min(1, dt * 4);
  const slot = L.slots[mode], ez = (r) => (RM.matches ? 1 : 1 - Math.exp(-dt * r));
  const sway = RM.matches ? 0 : 1, yaw = Math.sin(gt * 0.32) * 0.07 * sway, pit = Math.sin(gt * 0.23 + 1) * 0.04 * sway;

  for (const s of STARS) {
    const home = L.home[s.i], c = s.state === 'in' ? { x: slot.x, y: slot.y, size: slot.size } : { ...home, size: L.hs };
    if (s.state === 'drag') {
      c.x = drag.px + drag.dx; c.y = drag.py + drag.dy;
      const dist = Math.hypot(mode === 2 ? (c.x - slot.x) * 0.55 : c.x - slot.x, c.y - slot.y);
      s.near = clamp(1.35 - dist / (L.R * 1.5));
      const pull = s.near * s.near * 0.45; c.x = lerp(c.x, slot.x, pull); c.y = lerp(c.y, slot.y, pull); c.size = lerp(L.hs, slot.size, s.near * 0.6);
    } else s.near += (0 - s.near) * ez(6);
    const r = s.state === 'drag' ? 26 : 5.2, k = s.placed ? ez(r) : 1; s.placed = true;
    s.x += (c.x - s.x) * k; s.y += (c.y - s.y) * k; s.size += (c.size - s.size) * k;
    const kr = ez(3.4); s.a -= s.a * kr; s.b -= s.b * kr;
    if (s.state === 'in') {
      const left = Math.hypot(s.x - slot.x, s.y - slot.y) + Math.abs(s.size - slot.size); s.lock += (clamp(1.2 - left / (L.R * 0.6)) - s.lock) * ez(7);
      if (!s.rung && s.lock > 0.75) { s.rung = true; fx(s, 'confirm', 0.75); }
    }
    s.btn.style.transform = `translate(${s.x}px,${s.y}px) scale(${Math.max(0.7, s.size / 58)})`;
    s.name.style.transform = L.nar ? `translate(${home.x}px,${home.y + 48}px) translateX(-50%)` : `translate(${home.x + 72}px,${home.y - 14}px)`;
  }
  if (held) hue = hue.map((x, i) => x + (held.hue[i] - x) * ez(4));
  mixAudio(); listen(dt);

  /* 八片：空着时散开、慢慢转；星近了让得更开；星落定就合拢，再各随自己的频带离开一点 */
  const near = drag?.moved ? drag.s.near : 0, lock = held ? held.lock : 0;
  const want = held ? lerp(0.62, 0.012, clamp((lock - 0.35) / 0.6)) : 0.34 + 0.3 * near;
  open += (want - open) * ez(5.5);
  const crystals = [], edges = [], draw = (s) => {
    const inn = s.state === 'in' ? s.lock : 0;
    ground.mesh('star' + s.i, posed(s.mesh, euler(REST[0] + s.b * D + pit, REST[1] + s.a * D + yaw, 0)));
    crystals.push({ mesh: 'star' + s.i, x: s.x, y: s.y, size: s.size * lerp(1, 0.97, inn), rot: ID, a: 1, tint: s.tint, glow: (s.hover ? 0.4 : 0) + inn * avg(2, 16) * lerp(1.1, 0.35, day) });
  };
  const back = STARS.filter((s) => s !== held && s !== drag?.s), front = STARS.filter((s) => s === held || s === drag?.s);
  back.forEach(draw);
  if (mode === 0) {
    const empty = clamp(open / 0.34), rot = euler(REST[0] + pit, REST[1] + yaw + (RM.matches ? 0 : Math.sin(gt * 0.21) * 0.28 * empty * (held ? 0 : 1)), 0);
    const tint = held ? held.tint : [0.86, 0.84, 1];
    const P = SIGNS.map((sg, i) => { const e = (band[i * 3] + band[i * 3 + 1] + band[i * 3 + 2]) / 3; const out = open + e * 0.13; ground.mesh('p' + i, posed(plate(sg, out), rot)); return { i, sg, out, e, z: apply(rot, sg)[2] }; }).sort((a, b) => a.z - b.z);
    const pl = (p, a) => { crystals.push({ mesh: 'p' + p.i, x: slot.x, y: slot.y, size: slot.size, rot: ID, a, tint, glow: p.e * lerp(1.4, 0.5, day) }); edges.push({ ...p, rot }); };
    P.filter((p) => p.z < 0).forEach((p) => pl(p, 0.5));
    front.forEach(draw);
    P.filter((p) => p.z >= 0).forEach((p) => pl(p, held || near > 0.2 ? 0.13 : 0.42));
  } else front.forEach(draw);

  const glass = [];
  if (mode === 1) { const p = pane(slot); glass.push({ ...p, r: 2, a: 1, fill: 0.35 }); }
  ground.draw({ time: gt, night: NIGHTS.home.flat(), quiet: QUIETS.home, pan: [0.2, 0.1], hot: [slot.x, slot.y, lock * (0.25 + avg(0, 12) * 0.9)], mouse: [-999, -999], day, coarse: 1, veil: 1, place: [0, 0, 0], gain: 0.9, glass, crystals, under: groundLight(slot, gt) });

  const d = O.width / W; g2.setTransform(d, 0, 0, d, 0, 0); g2.clearRect(0, 0, W, H);
  const rgb = [lerp(226, 52, day), lerp(222, 48, day), lerp(244, 84, day)].map(Math.round), ink = (a) => `rgba(${rgb},${a})`;
  if (mode === 0) for (const e of edges) {
    const pr = (v) => { const p = flat(e.rot, v), k = slot.size / (1 - p[2] * 0.22); return [slot.x + p[0] * k, slot.y - p[1] * k]; };
    const V = plateVerts(e.sg, e.out)[0].map(pr); g2.beginPath(); V.forEach((p) => g2.lineTo(...p)); g2.closePath();
    g2.strokeStyle = ink((e.z > 0 ? 0.5 : 0.2) + e.e * 0.4); g2.lineWidth = 0.9; g2.lineJoin = 'round'; g2.stroke();
  }
  if (mode === 1) { const p = pane(slot); g2.fillStyle = day > 0.5 ? `rgba(226,228,244,${0.34 * day})` : 'rgba(30,34,66,.42)'; g2.fillRect(p.x, p.y, p.w, p.h); g2.strokeStyle = ink(0.32); g2.lineWidth = 1; g2.strokeRect(p.x + 0.5, p.y + 0.5, p.w, p.h); }
  if (mode === 2) drawString(slot, ink);
  phase += dt * 9;
  const gap = held ? 1 - lock : 1; if (mode !== 0 && gap > 0.03) hexagram(slot.x, slot.y, slot.size * 0.87, 0.24, 0.5 * gap, ink);
  for (const s of STARS) { const h = L.home[s.i], far = clamp(Math.hypot(s.x - h.x, s.y - h.y) / 120); if (far > 0.03) hexagram(h.x, h.y, L.hs * 0.8, 0.22, 0.3 * far, ink); }
  window.__s = { mode, held: held?.id, lock, open, ac: ac?.state, band: [...band], near };
}
requestAnimationFrame(frame);
