/* 第二轮：从「声音」那一圈点开的样子。装置平时缩成一小颗坐在圆盘边上；点开后离开圆盘长大，星沿再外一圈排开。两种形制：八面 / 磁带机 */
import { createGround, euler, bipyramid, shard, cubeClean, NIGHTS, QUIETS } from '../../../src/scripts/ground.js';
const $ = (i) => document.getElementById(i), $$ = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180;
const ground = createGround($('g')), O = $('o'), g2 = O.getContext('2d'), RM = matchMedia('(prefers-reduced-motion: reduce)');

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

/* 倒角的盒子：中心 c、半长 h、倒角 b（只倒正面一圈） */
function box(c, h, b = 0.04) {
  const P = [], B = [], at = (x, y, z) => [c[0] + x, c[1] + y, c[2] + z], S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const rim = (z, k) => S.map(([x, y]) => at(x * (h[0] - k), y * (h[1] - k), z)), F = rim(h[2], b), M = rim(h[2] - b, 0), K = rim(-h[2], 0);
  const quad = (a, b, c, d) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); B.push(1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1); };
  quad(...F); quad(...K);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(M[i], M[j], F[j], F[i]); quad(K[i], K[j], M[j], M[i]); }
  return { P: new Float32Array(P), B: new Float32Array(B), n: P.length / 3 };
}
const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return r; };

/* ── 状态 ── */
const STARS = [
  { id: 'piano', w: 0.125, tint: [0.58, 0.80, 1.0], hue: [150, 196, 255] },
  { id: 'site', w: 0.215, tint: [0.84, 0.60, 1.0], hue: [206, 160, 255] },
].map((s, i) => ({ ...s, i, mesh: starKite(s.w), x: 0, y: 0, size: 30, a: 0, b: 0, state: 'home', near: 0, lock: 0, btn: $$('.star')[i], name: $$('.name')[i] }));
let held = STARS[0], drag = null, mode = 1, day = 1, dayT = 1, muted = false, paused = true, want = 0, p = 0; // 站上本来就有一颗在里面
held.state = 'in'; held.lock = 1; held.rung = true;
[['e', bipyramid(6, 1, 0.8, 0.42)], ['m', shard(3)], ['c', cubeClean()]].forEach(([n, m]) => ground.mesh(n, m));

/* ── 布局 ── */
let W, H, L = {};
function layout() {
  W = innerWidth; H = innerHeight; const d = Math.min(devicePixelRatio || 1, 2); O.width = W * d; O.height = H * d;
  const nar = W < 760, k = clamp(Math.min(W, H * 1.2) / 760, 0.72, 1), c = { x: 46, y: H - 46 }, R = 258 * k, Rs = R + (nar ? 74 : 92);
  const on = (r, t) => ({ x: c.x + Math.cos(t * D) * r, y: c.y - Math.sin(t * D) * r });
  const big = nar ? { x: W / 2, y: H * 0.27, size: mode ? W * 0.3 : W * 0.27 } : { x: W * 0.58, y: H * 0.43, size: mode ? Math.min(W * 0.135, H * 0.24) : Math.min(W * 0.115, H * 0.22) };
  L = { nar, k, c, R, Rs, big, tiny: { ...on(R, 47), size: mode ? 17 : 21 }, home: [on(Rs, nar ? 64 : 58), on(Rs, nar ? 30 : 32)], hs: nar ? 27 : 32 };
  const x0 = nar ? 26 : W * 0.09, y0 = H * (nar ? 0.12 : 0.16); $('t').style.transform = `translate(${x0}px,${y0}px)`;
  L.door = [0.38, 0.565, 0.755].map((f, i) => ({ x: W * (nar ? [0.2, 0.5, 0.8][i] : f), y: H * (nar ? 0.36 : 0.4) + W * f * 0.2493 * (nar ? 0.8 : 1) }));
  $$('.d').forEach((e, i) => (e.style.transform = `translate(${L.door[i].x + (nar ? -20 : 40)}px,${L.door[i].y + (nar ? 44 : 34)}px)`));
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
/* 频带：对数分 NB 条，各按自己近来的最响处归一，所以低音高音都看得见 */
const NB = 24, band = new Float32Array(NB), peak = new Float32Array(NB).fill(0.12), spec = new Float32Array(2048);
const HN = 420, hist = Array.from({ length: HN }, () => new Float32Array(NB)); let hi = 0, hAcc = 0;
function listen(dt) {
  const o = held && ac && songs[held.id], live = o?.src && held.lock > 0.6 && !muted && !paused;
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
function mixAudio() {
  if (!ac) return;
  const t = ac.currentTime, near = drag?.moved ? drag.s.near : 0;
  for (const s of STARS) {
    const o = songs[s.id], inn = held === s, peek = drag?.s === s && drag.moved ? 0.1 + 0.32 * s.near : 0;
    const lv = inn ? (paused || s.lock < 0.4 ? 0 : 1 - 0.8 * near) : peek;
    if (lv > 0) { run(o); o.idle = 0; } else if (o.on && (o.idle = (o.idle || 0) + 1) > 90) halt(o);
    o.gain.gain.setTargetAtTime(lv * (s.id === 'site' ? 0.78 : 1), t, 0.25);
    o.hp.frequency.setTargetAtTime(inn ? 20 : 520, t, 0.35); o.lp.frequency.setTargetAtTime(inn ? 20000 : 2400, t, 0.4);
    if (o.face.wake?.g && o.face.dream?.g) { o.face.wake.g.gain.setTargetAtTime(Math.sin(day * Math.PI / 2), t, 0.05); o.face.dream.g.gain.setTargetAtTime(Math.cos(day * Math.PI / 2), t, 0.05); }
  }
}
/* 右边那只盘：每颗星听过的部分一圈圈收上去，每圈的起伏就是当时的响度 */
const TURNS = 13, SEG = 72, tape = Object.fromEntries(STARS.map((s) => [s.id, new Float32Array(TURNS * SEG)]));
const progress = (s) => { const o = songs[s.id], b = o?.face.wake?.buf; return !b ? 0 : ((o.src ? Math.max(0, ac.currentTime - o.t0) : o.pos) % b.duration) / b.duration; };

/* ── 收与放 ── */
const twist = (s) => { s.a += 180 * (Math.random() < 0.5 ? 1 : -1); s.b += 90; };
function take(s) { if (held === s) return; if (held) give(held, false); held = s; s.state = 'in'; s.lock = 0; s.rung = false; paused = false; twist(s); sync(); }
function give(s, snd = true) { s.state = 'home'; if (held === s) held = null; twist(s); if (snd) fx(s, 'star-close', 0.7); sync(); }
function sync() { STARS.forEach((s) => s.btn.setAttribute('aria-pressed', held === s)); $('dev').setAttribute('aria-expanded', !!want); $('dev').hidden = !!want; $$('.star').forEach((b) => (b.hidden = !want)); $$('.key').forEach((b) => (b.hidden = !want || !mode)); }
function show(v) { want = v; if (v && held) { fx(held, 'tap', 0.6); } sync(); if (!v) $('dev').focus({ preventScroll: true }); }
$('dev').onclick = () => { audio(); if (paused && held) paused = false; show(1); };
addEventListener('keydown', (e) => e.key === 'Escape' && want && show(0));
addEventListener('click', (e) => { if (want && !e.target.closest('button') && Math.hypot(e.clientX - L.big.x, (e.clientY - L.big.y) * 1.3) > L.big.size * 1.5) show(0); });
for (const s of STARS) {
  const b = s.btn;
  b.onpointerdown = (e) => { if (e.button) return; audio(); b.setPointerCapture(e.pointerId); drag = { s, x0: e.clientX, y0: e.clientY, dx: s.x - e.clientX, dy: s.y - e.clientY, px: e.clientX, py: e.clientY, moved: false }; };
  b.onpointermove = (e) => { if (drag?.s !== s) return; drag.px = e.clientX; drag.py = e.clientY; if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; fx(s, 'tap', 0.7); if (held === s) held = null; s.state = 'drag'; sync(); } };
  b.onpointerup = () => { if (drag?.s !== s) return; const m = drag.moved; drag = null; if (m) { b._skip = true; setTimeout(() => (b._skip = false)); s.near > 0.35 ? take(s) : give(s); } };
  b.onpointercancel = () => { if (drag?.s === s) { const m = drag.moved; drag = null; if (m) give(s, false); } };
  b.onclick = () => { if (b._skip) return; audio(); held === s ? give(s) : take(s); };
}
const KEYS = $$('.key'), press = [0, 0, 0];
KEYS.forEach((b, i) => (b.onclick = () => { audio(); press[i] = 1; if (held) fx(held, 'tap', 0.8); if (i === 0 && held) give(held); if (i === 1) held ? (paused = !paused) : take(STARS[0]); if (i === 2) take(STARS[held ? 1 - held.i : 0]); }));
$$('[data-m]').forEach((b) => (b.onclick = () => { mode = +b.dataset.m; layout(); sync(); $$('[data-m]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
$('face').onclick = () => { dayT = 1 - dayT; root.dataset.face = dayT ? 'wake' : 'dream'; };
$('mute').onclick = () => { muted = !muted; $('mute').setAttribute('aria-pressed', muted); if (ac) bus.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.06); };

/* ── 六束落在地上的光（八面） ── */
const U = document.createElement('canvas'), ug = U.getContext('2d'); let img, rays = {};
function light(o) {
  if (mode || p < 0.97) return null;
  const w = Math.ceil(W / 4), h = Math.ceil(H / 4), v = Math.max(110, W * 0.1), key = [w, h, L.big.x, L.big.y, L.big.size].join();
  if (rays.key !== key) {
    U.width = w; U.height = h; img = ug.createImageData(w, h); rays = { key, px: [], s: [], w: [], k: [] };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x * 4 + 2 - L.big.x, dy = y * 4 + 2 - L.big.y, q = dy * 0.8660254, d = Math.max(Math.abs(dx), Math.abs(dx / 2 + q), Math.abs(dx / 2 - q)) / 0.8660254 - L.big.size * 0.84;
      if (d < 0) continue;
      const th = Math.atan2(dy, dx) + Math.PI / 2, n = Math.round(th / (Math.PI / 3)), off = Math.abs(th - n * Math.PI / 3) * Math.hypot(dx, dy), wd = 6 + d * 0.13;
      const wt = (Math.exp(-(off * off) / (wd * wd)) * 0.95 + 0.1) * Math.exp(-d / (v * 1.3)); if (wt < 0.03) continue;
      rays.px.push(y * w + x); rays.s.push(d); rays.k.push(((n % 3) + 3) % 3); rays.w.push(wt);
    }
  }
  const A = img.data; A.fill(0);
  for (let i = 0; i < rays.px.length; i++) { const T = RM.matches ? 0 : rays.s[i] / v, k = rays.k[i] * 7, e = Math.max(past(T, k + 2), past(T, k + 5), past(T, k + 8)) * rays.w[i] * lerp(1, 0.72, day), q = rays.px[i] * 4; if (e > 0.03) { A[q] = hue[0]; A[q + 1] = hue[1]; A[q + 2] = hue[2]; A[q + 3] = clamp(e) * 255; } }
  ug.putImageData(img, 0, 0); return U;
}

/* ── 每帧 ── */
let last = performance.now(), gt = 40, open = 0.01, lid = 0, spin = 0, hue = [...STARS[0].hue], placed = false;
layout(); sync();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; gt += dt; day += (dayT - day) * Math.min(1, dt * 4);
  const ez = (r) => (RM.matches ? 1 : 1 - Math.exp(-dt * r)), sw = RM.matches ? 0 : 1;
  p += (want - p) * ez(want ? 4.6 : 6); if (Math.abs(want - p) < 0.002) p = want;
  const arc = Math.sin(p * Math.PI) * 0.12, dev = { x: lerp(L.tiny.x, L.big.x, p) - W * arc * 0.3, y: lerp(L.tiny.y, L.big.y, p) - H * arc, size: lerp(L.tiny.size, L.big.size, p) };
  const near = drag?.moved ? drag.s.near : 0, playing = held && !paused && held.lock > 0.6;

  /* 机身的姿态；星落在左盘的那个点上 */
  const body = euler(13 * D + Math.sin(gt * 0.23) * 0.03 * sw, -21 * D + Math.sin(gt * 0.31) * 0.05 * sw, 0);
  const at = (v) => { const q = flat(body, v), k = dev.size / (1 - q[2] * 0.22); return [dev.x + q[0] * k, dev.y - q[1] * k]; };
  const WL = [-0.6, 0.17, 0.25], WR = [0.6, 0.17, 0.215], slot = mode ? at(WL) : [dev.x, dev.y], ss = mode ? dev.size * 0.47 : dev.size;
  if (playing && !RM.matches) spin -= dt * 0.55;

  for (const s of STARS) {
    const h = L.home[s.i], e = clamp(p * 1.25 - 0.25), hx = lerp(L.c.x, h.x, 0.72 + 0.28 * e), hy = lerp(L.c.y, h.y, 0.72 + 0.28 * e), c = s.state === 'in' ? { x: slot[0], y: slot[1], size: ss } : { x: hx, y: hy, size: L.hs * (0.3 + 0.7 * e) };
    if (s.state === 'drag') {
      c.x = drag.px + drag.dx; c.y = drag.py + drag.dy; s.near = clamp(1.4 - Math.hypot(c.x - slot[0], c.y - slot[1]) / (L.big.size * 1.3));
      const q = s.near * s.near * 0.45; c.x = lerp(c.x, slot[0], q); c.y = lerp(c.y, slot[1], q); c.size = lerp(L.hs, ss, s.near * 0.7);
    } else s.near += (0 - s.near) * ez(6);
    const left = Math.hypot(s.x - c.x, s.y - c.y) + Math.abs(s.size - c.size);
    const k = !placed || (s.state === 'in' && s.lock > 0.985) ? 1 : ez(s.state === 'drag' ? 26 : 5.4); // 落定以后就跟着装置走，不再滞后
    s.x += (c.x - s.x) * k; s.y += (c.y - s.y) * k; s.size += (c.size - s.size) * k;
    s.a -= s.a * ez(3.4); s.b -= s.b * ez(3.4);
    if (s.state === 'in' && s.lock <= 0.985) { s.lock += (clamp(1.2 - left / (L.big.size * 0.5)) - s.lock) * ez(7); if (!s.rung && s.lock > 0.75) { s.rung = true; fx(s, 'confirm', 0.75); } } else if (s.state !== 'in') s.lock = 0;
    s.al = s.state === 'home' ? e : 1;
    s.btn.style.transform = `translate(${s.x}px,${s.y}px)`; s.name.style.opacity = e * (s === held ? 0.62 : 1);
    s.name.style.transform = L.nar ? `translate(${h.x}px,${h.y + 28}px) translateX(-50%)` : `translate(${h.x + 46}px,${h.y - 14}px)`;
  }
  placed = true;
  if (held) hue = hue.map((x, i) => x + (held.hue[i] - x) * ez(4));
  mixAudio(); listen(dt);
  if (playing && !muted) tape[held.id][Math.floor(progress(held) * TURNS * SEG) % (TURNS * SEG)] = avg(2, 18);

  const page = 1 - 0.86 * p; $$('.p').forEach((e) => (e.style.opacity = page));
  $('dev').style.transform = `translate(${L.tiny.x}px,${L.tiny.y}px)`;
  const crystals = L.door.map((q, i) => ({ mesh: 'emc'[i], x: q.x, y: q.y, size: L.nar ? 26 : 42, rot: euler(0.3, gt * 0.12 + i, 0.05), a: page, tint: [[0.8, 0.9, 1], [1, 0.86, 0.95], [0.86, 0.92, 1]][i], glow: 0 }));
  const fore = [], edges = [], put = (name, m, rot, a, tint, glow = 0, x = dev.x, y = dev.y, size = dev.size) => { ground.mesh(name, posed(m, rot)); fore.push({ mesh: name, x, y, size, rot: ID, a, tint, glow }); };
  const star = (s) => { const inn = s.state === 'in' ? s.lock : 0, r = euler(REST[0] + s.b * D, REST[1] + s.a * D, 0); put('s' + s.i, s.mesh, mode && inn ? mul(mul(body, euler(0, 0, spin)), mul([1, 0, 0, 0, 1, 0, 0, 0, lerp(1, 0.38, inn)], r)) : r, s.al, s.tint, inn * avg(2, 16) * lerp(1.1, 0.35, day), s.x, s.y, s.size * lerp(1, 0.97, inn)); };
  const tint = held ? held.tint : [0.86, 0.84, 1], moving = STARS.filter((s) => s === held || s === drag?.s);
  STARS.filter((s) => !moving.includes(s) && s.al > 0.01).forEach(star);
  let ringsAt = null;
  if (!mode) {
    open += ((held ? lerp(0.62, 0.012, clamp((held.lock - 0.35) / 0.6)) : 0.34 + 0.3 * near) - open) * ez(5.5);
    const rot = euler(REST[0] + Math.sin(gt * 0.23) * 0.04 * sw, REST[1] + Math.sin(gt * 0.32) * 0.07 * sw, 0);
    const P = SIGNS.map((sg, i) => { const e = (band[i * 3] + band[i * 3 + 1] + band[i * 3 + 2]) / 3; return { i, sg, out: open + e * 0.13, e, z: apply(rot, sg)[2] }; }).sort((a, b) => a.z - b.z);
    const pl = (q, a) => { put('p' + q.i, plate(q.sg, q.out), rot, a, tint, q.e * lerp(1.4, 0.5, day)); edges.push({ v: plateVerts(q.sg, q.out)[0].map((v) => { const f = flat(rot, v), k = dev.size / (1 - f[2] * 0.22); return [dev.x + f[0] * k, dev.y - f[1] * k]; }), a: (q.z > 0 ? 0.5 : 0.2) + q.e * 0.4 }); };
    P.filter((q) => q.z < 0).forEach((q) => pl(q, 0.5)); moving.forEach(star); P.filter((q) => q.z >= 0).forEach((q) => pl(q, held || near > 0.2 ? 0.13 : 0.42));
  } else {
    lid += ((held ? 1 - clamp((held.lock - 0.45) / 0.5) : 0.55 + 0.45 * near) - lid) * ez(6);
    put('body', box([0, 0, 0], [1.32, 0.86, 0.2], 0.075), body, 0.86, [0.8, 0.82, 1]);
    put('head', box([0, -0.4, 0.25], [0.13, 0.075, 0.07], 0.02), body, 1, tint, avg(0, 20) * 1.2);
    for (let i = 0; i < 3; i++) { press[i] *= Math.exp(-dt * 7); const dn = i === 1 && playing ? 0.045 : 0; put('k' + i, box([0.52 + i * 0.27, -0.68, 0.24 - Math.max(dn, press[i] * 0.05)], [0.115, 0.075, 0.05], 0.018), body, 1, [0.92, 0.9, 1]); KEYS[i].style.transform = `translate(${at([0.52 + i * 0.27, -0.68, 0.26]).map((v) => v + 'px')})`; }
    moving.forEach(star);
    /* 盖子：一整片薄玻璃，下沿是轴，空着时向外倾 */
    const th = lid * 34 * D, cs = Math.cos(th), sn = Math.sin(th), G = box([0, 0.53, 0], [1.17, 0.53, 0.014], 0.01), tilt = ([x, y, z]) => [x, -0.3 + y * cs - z * sn, 0.35 + y * sn + z * cs]; // 盖沿离面够远，合上时盖得住星
    const Q = { ...G, P: new Float32Array(G.P.length) }; for (let i = 0; i < G.P.length; i += 3) Q.P.set(tilt([G.P[i], G.P[i + 1], G.P[i + 2]]), i);
    put('lid', Q, body, 0.12, tint); edges.push({ v: [[-1.17, 0], [1.17, 0], [1.17, 1.06], [-1.17, 1.06]].map(([x, y]) => at(tilt([x, y, 0.014]))), a: 0.45 });
  }
  const hot = p * (playing ? 0.2 + avg(0, 12) * 0.6 : 0.1);
  ground.draw({ time: gt, night: NIGHTS.home.flat(), quiet: QUIETS.home, pan: [0.2, 0.1], hot: [dev.x, dev.y, hot], mouse: [-999, -999], day, coarse: 1, veil: 1, place: [0, 0, 0], gain: 0.9, glass: [{ x: L.c.x - L.R, y: L.c.y - L.R, w: 2 * L.R, h: 2 * L.R, r: L.R, a: 1, fill: 0.9 }], crystals: [...crystals, ...fore], under: light() });

  /* 细线 */
  const d = O.width / W; g2.setTransform(d, 0, 0, d, 0, 0); g2.clearRect(0, 0, W, H); g2.lineJoin = 'round';
  const rgb = [lerp(226, 52, day), lerp(222, 48, day), lerp(244, 84, day)].map(Math.round), ink = (a) => `rgba(${rgb},${a})`, acc = (a) => `rgba(${hue.map((v) => Math.round(lerp(v, v * 0.5, day)))},${a})`;
  const path = (pts, close) => { g2.beginPath(); pts.forEach((q) => g2.lineTo(...q)); if (close) g2.closePath(); };
  path([[0, L.door[1].y - L.door[1].x * 0.2493], [W, L.door[1].y + (W - L.door[1].x) * 0.2493]]); g2.strokeStyle = ink((L.nar ? 0 : 0.4) * page); g2.lineWidth = 1; g2.stroke();
  [150, 188, 226].forEach((r, i) => { const R = r * L.k, a0 = -8.4 * (150 / r), len = 90 * (150 / r), f = [paused ? 0 : 0.62, 0.5, 0.4][i]; const arcTo = (t) => { g2.beginPath(); g2.arc(L.c.x, L.c.y, R, a0 * D, (a0 - len * t) * D, true); }; arcTo(1); g2.strokeStyle = ink(0.18); g2.lineWidth = 1.25; g2.stroke(); if (f) { arcTo(f); g2.strokeStyle = '#9a86c4'; g2.lineWidth = 1.5; g2.stroke(); } const t = (a0 - len * f) * D; g2.beginPath(); g2.arc(L.c.x + Math.cos(t) * R, L.c.y + Math.sin(t) * R, 3.5, 0, 7); g2.fillStyle = '#9a86c4'; g2.fill(); });
  g2.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? 4.6 : 18, t = (i * 30 - 90) * D; g2.lineTo(L.c.x + Math.cos(t) * r, L.c.y + Math.sin(t) * r); } g2.closePath(); g2.fillStyle = '#8078b4'; g2.fill();
  if (p > 0.02) { g2.beginPath(); g2.arc(L.c.x, L.c.y, lerp(L.R, L.Rs, p), 0, -Math.PI * 0.62, true); g2.strokeStyle = ink(0.2 * p); g2.lineWidth = 1; g2.stroke(); }
  if (mode) {
    const fine = clamp((dev.size - 40) / 50), circ = (c, r, z = c[2]) => { path(Array.from({ length: 73 }, (_, i) => at([c[0] + Math.cos(i * 5 * D) * r, c[1] + Math.sin(i * 5 * D) * r, z]))); };
    g2.lineWidth = 1; circ(WR, 0.47); g2.strokeStyle = ink(0.42); g2.stroke(); circ([WL[0], WL[1], 0.215], 0.47); g2.stroke();
    if (fine > 0) {
      circ(WR, 0.09); g2.strokeStyle = ink(0.5 * fine); g2.stroke();
      const n = held ? progress(held) * TURNS * SEG : 0, T = held && tape[held.id];
      if (n > 1) { path(Array.from({ length: Math.ceil(n) }, (_, i) => { const t = i / SEG * 2 * Math.PI + spin, r = 0.12 + (i / SEG) * 0.0255 + T[i] * 0.022; return at([WR[0] + Math.cos(t) * r, WR[1] + Math.sin(t) * r, WR[2]]); })); g2.strokeStyle = acc(0.85 * fine); g2.lineWidth = 1; g2.stroke(); }
      if (held) { // 从星上出来，过磁头，收到右盘
        const lk = clamp((held.lock - 0.6) / 0.4) * fine, a = [-0.6 + Math.cos(-125 * D) * 0.36, 0.17 + Math.sin(-125 * D) * 0.36], rr = 0.12 + (n / SEG) * 0.0255, b = [0.6 + Math.cos(-100 * D) * rr, 0.17 + Math.sin(-100 * D) * rr], pts = [];
        const seg = (u, v, s0) => { for (let i = 0; i <= 40; i++) { const t = i / 40, w = Math.sin(t * Math.PI); let q = 0; for (let k = 0; k < 6; k++) q += band[k * 3 + 1] * Math.sin(t * (k + 2) * Math.PI) * Math.sin(gt * (7 + k * 3) * sw + k + s0); pts.push(at([lerp(u[0], v[0], t), lerp(u[1], v[1], t) + q * w * 0.022, 0.25])); } };
        seg(a, [-0.1, -0.33], 0); seg([0.1, -0.33], b, 2); path(pts); g2.strokeStyle = acc(0.95 * lk); g2.lineWidth = 1.3; g2.stroke();
      }
      const icon = (i, shapes) => shapes.forEach((q) => { path(q.map(([x, y]) => at([0.52 + i * 0.27 + x * 0.034, -0.68 + y * 0.034, 0.295 - (i === 1 && playing ? 0.045 : 0)])), true); g2.fillStyle = ink(0.85 * fine); g2.fill(); });
      icon(0, [[[-1, -0.1], [1, -0.1], [0, 1]], [[-1, -0.9], [1, -0.9], [1, -0.5], [-1, -0.5]]]);
      icon(1, playing ? [[[-0.8, -1], [-0.2, -1], [-0.2, 1], [-0.8, 1]], [[0.2, -1], [0.8, -1], [0.8, 1], [0.2, 1]]] : [[[-0.7, -1], [1, 0], [-0.7, 1]]]);
      icon(2, [[[-1, -1], [0.4, 0], [-1, 1]], [[0.5, -1], [0.9, -1], [0.9, 1], [0.5, 1]]]);
    }
  }
  for (const e of edges) { path(e.v, true); g2.strokeStyle = ink(e.a); g2.lineWidth = 0.9; g2.stroke(); }
  for (const s of STARS) if (s.state !== 'home' && p > 0.05) { const h = L.home[s.i]; g2.beginPath(); for (let i = 0; i < 12; i++) { const r = L.hs * 0.8 * (i % 2 ? 0.22 : 1), t = (i * 30 - 90) * D; g2.lineTo(h.x + Math.cos(t) * r, h.y + Math.sin(t) * r); } g2.closePath(); g2.strokeStyle = ink(0.35 * p); g2.lineWidth = 1; g2.stroke(); }
  window.__s = { mode, p, held: held?.id, lock: held?.lock, lid, open, paused, ac: ac?.state, prog: held ? progress(held) : 0, loud: avg(0, NB) };
}
requestAnimationFrame(frame);
