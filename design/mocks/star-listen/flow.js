/* 整条路：左下角的小机器 → 原地展开（听、换星）→ 工作台（拼）→ 带着拼好的回来。
   三处是同一台机器、同一张画布，不重载；一首曲子对应一颗星，盒子的拼法另存、与星无关。
   加一种构件 = 在 PARTS 里添一个名字 + 在着色器对应的函数里添一支 */
import { createGround, euler, bipyramid, shard, cubeClean, NIGHTS, QUIETS } from '../../../src/scripts/ground.js';
const $ = (i) => document.getElementById(i), $$ = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180;
const ground = createGround($('g')), RM = matchMedia('(prefers-reduced-motion: reduce)');
const STARS = [{ id: 'piano', w: 0.2 }, { id: 'site', w: 0.32 }].map((s) => ({ ...s, lock: 1 }));
let held = STARS[0], drag = null, muted = false, paused = true, day = 1, dayT = 1;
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
  const o = held && ac && songs[held.id], live = o?.src && !paused;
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
const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += band[i]; return s / (b - a); };
/* 盒子里的星全响；拖着的星隔着一层，越近越清楚 */
function mixAudio() {
  if (!ac) return; const t = ac.currentTime, near = drag?.moved ? drag.near : 0;
  for (const s of STARS) {
    const o = songs[s.id], inn = held === s, lv = inn ? (paused ? 0 : 1 - 0.8 * near) : drag?.s === s && drag.moved ? 0.1 + 0.32 * near : 0;
    if (lv) { run(o); o.idle = 0; } else if (o.on && (o.idle = (o.idle || 0) + 1) > 90) halt(o);
    o.gain.gain.setTargetAtTime(lv * (s.id === 'site' ? 0.78 : 1), t, 0.2); o.hp.frequency.setTargetAtTime(inn ? 20 : 520, t, 0.35); o.lp.frequency.setTargetAtTime(inn ? (lv ? 20000 : 700) : 2400, t, 0.3);
    if (o.face.wake?.g && o.face.dream?.g) { o.face.wake.g.gain.setTargetAtTime(Math.sin(day * Math.PI / 2), t, 0.05); o.face.dream.g.gain.setTargetAtTime(Math.cos(day * Math.PI / 2), t, 0.05); }
  }
}

/* ── 两个实体：光线步进 ── */
/* 构件号是编译期常量：一套构件编一个小程序，没用到的构件不进去（全塞进一个里要编几十秒） */
const FS = (pick) => `#version 300 es
precision highp float;
${pick.length ? '' : '#define ONLY\n'}${(pick.length ? pick : [0, 0, 0, 0, 2, 2, 0]).map((k, i) => `#define S${i} ${k}`).join('\n')}
uniform vec2 uRes; uniform float uStyle, uSpin, uDay, uW, uPlay, uTime, uSway; uniform float uTurn, uPit, uHas, uFine; uniform float uG[7]; uniform float uB[8]; uniform vec3 uStar;
out vec4 o;
mat2 R(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float bx(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float b2(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
float cyl(vec3 p, float r, float h, float e){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h) + e; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - e; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// 站上那颗三轴星：六支菱形尖锥；看向体对角线时投影是正六芒
float star(vec3 p, float s){ p /= s; p.xz = R(-0.785398) * p.xz; vec3 a = abs(p); float t = a.x + a.y + a.z;
  float d = min(min(t - a.x + uW * a.x, t - a.y + uW * a.y), t - a.z + uW * a.z) - uW; return d / sqrt(2.0 + uW * uW) * s; }
vec3 faceOn(vec3 p){ p.yz = R(-0.61548) * p.yz; return p; } // 把体对角线转到正对前方
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }

const float YAW = 0.40;
vec3 C0 = vec3(0.0); // 星在哪儿
bool inside = false;   // 正在看窗里面（深窗）
const vec3 WC = vec3(0.40, 0.12, 0.0);
float starAt(vec3 p, float s, float sq){ p -= C0; if (!inside) { p.yz = R(uPit) * p.yz; p.xz = R(-YAW - uSway) * p.xz; } p.xy = R(uSpin) * p.xy; p.z /= sq; s *= max(uHas, 0.001); return max(star(faceOn(p), s), length(p) - s * 1.02) * sq; }
float lumi(){ return (uB[1] + uB[3] + uB[5]) / 3.0; }
// 窗：0 浅窗 1 深窗 2 穿洞 3 眼睑
float winCut(vec3 p){
  vec3 q = p - WC;
  if (S1 == 2) return length(q.xy) - 0.47;
  if (S1 == 3) { float a = 0.035 + uPlay * (0.25 + 0.26 * lumi()), R0 = (0.36 + a * a) / (2.0 * a); return max(length(vec2(q.x, abs(q.y) + R0 - a)) - R0, 0.12 - q.z); }
  return bx(q - vec3(0, 0, 0.42), vec3(0.62, 0.46, 0.30), 0.11);
}
vec2 shell(vec3 p){
  float b = bx(p, vec3(1.18, 0.80, 0.40), 0.12), w = -winCut(p), c = S2 == 0 ? -(length(p - vec3(-0.70, 0.12, 0.52)) - 0.39) : -9.0;
  float d = max(b, max(w, c)); vec2 r = vec2(d, d > b + 0.0005 ? (S1 == 2 && w > c ? 8.0 : 3.0) : p.y < -0.46 ? 2.0 : 1.0);
  vec3 q = p - vec3(0.0, -0.625, 0.40); float id = clamp(floor(q.x / 0.17 + 0.5), -5.0, 5.0); q.x -= id * 0.17;
  r = U(r, vec2(bx(q, vec3(0.055, 0.042, 0.022), 0.01), id + 5.0 < lumi() * uPlay * 13.0 ? 9.0 : 3.0));
  if (S1 == 1) r = U(r, vec2(max(b2(p.xy - WC.xy, vec2(0.63, 0.47), 0.11), abs(p.z - 0.30) - 0.02), 20.0));
  return r;
}
float ringZ(vec3 p, float R0, float w){ return b2(vec2(length(p.xy) - R0, p.z), vec2(w, 0.035), 0.015); }
// 喇叭：0 浮圈 1 花 2 柱阵
vec2 horn(vec3 p){
  vec2 r = vec2(9.0, 0.0); float g = (1.0 - uG[2]) * 0.12; vec3 q = p - vec3(-0.70, 0.12, 0.40);
  if (S2 == 0) { for (int i = 0; i < 4; i++) { float f = float(i); r = U(r, vec2(ringZ(q - vec3(0, 0, -0.15 + 0.03 * f + uPlay * (0.12 + f * 0.16 + 0.22 * uB[i * 2])), 0.345 - f * 0.093, 0.032) + g, i == 0 ? 4.0 : i == 1 ? 8.0 : i == 2 ? 2.0 : 5.0)); } }
  else if (S2 == 1) {
    float th = atan(q.y, q.x) + 0.2, k = floor(th / 1.0471976 + 0.5), a = th - k * 1.0471976, l = length(q.xy); int id = int(mod(k, 6.0));
    vec3 h = vec3(l * cos(a) - 0.05, l * sin(a), q.z - 0.02); float e = mix(1.32, 0.30, uPlay) - 0.35 * uPlay * uB[id]; h.xz = R(e) * h.xz;
    float d = max((length(vec2((h.x - 0.235) / 0.235, h.y / 0.150)) - 1.0) * 0.14, abs(h.z) - 0.028); r = vec2(d * 0.7 + g, h.z > 0.0 ? 8.0 : 5.0);
    r = U(r, vec2(length(q - vec3(0, 0, 0.08)) - 0.075 - 0.03 * uPlay * uB[1] + g, 9.0));
  } else {
    vec2 id = clamp(floor(q.xy / 0.15 + 0.5), -2.0, 2.0); float n = length(id), hh = 0.03 + uPlay * 0.42 * uB[int(clamp(n * 2.4, 0.0, 7.0))]; vec3 h = q; h.xy -= id * 0.15; h.z -= hh * 0.5;
    r = vec2(bx(h, vec3(0.052, 0.052, hh * 0.5 + 0.04), 0.015) * 0.8 + g, n < 0.5 ? 9.0 : mod(id.x + id.y, 2.0) < 0.5 ? 5.0 : 2.0);
  }
  return r;
}
// 盒子：0 完整 1 扭层 2 裂开
float lay(int i){ float f = float(i); return uPlay * (0.10 * sin(f * 1.1 + uTurn * 0.8) + (i % 2 == 0 ? 1.0 : -1.0) * (0.05 + 0.34 * uB[i] * uB[i])); }
vec2 body(vec3 p){
  if (S0 == 0) return U(shell(p), horn(p));
  if (S0 == 1) {
    vec2 r = vec2(9.0, 0.0); const float H = 0.2286; int n = int(clamp(floor((p.y + 0.8) / H), 0.0, 6.0));
    for (int i = max(n - 1, 0); i <= min(n + 1, 6); i++) { vec3 q = p; q.xz = R(lay(i)) * q.xz; vec2 s = U(shell(q), horn(q)); float y = abs(p.y + 0.8 - (float(i) + 0.5) * H) - H * 0.5 + 0.012 * uPlay; r = U(r, vec2(max(s.x, y), y > s.x && uPlay > 0.02 ? (i % 2 == 0 ? 8.0 : 2.0) : s.y)); }
    return r;
  }
  vec3 s = vec3(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0, p.z < 0.0 ? -1.0 : 1.0); int id = (s.x > 0.0 ? 1 : 0) + (s.y > 0.0 ? 2 : 0) + (s.z > 0.0 ? 4 : 0);
  vec3 q = p - s * vec3(0.9, 0.7, 0.6) * uPlay * (0.07 + 0.20 * uB[id]); vec2 t = U(shell(q), horn(q)); float cut = -min(s.x * q.x, min(s.y * q.y, s.z * q.z)) * step(0.02, uPlay) - 9.0 * step(uPlay, 0.02);
  if (cut > t.x) t = vec2(cut, 8.0); t.x = min(t.x, min(abs(p.x), min(abs(p.y), abs(p.z))) + 0.07); return t;
}
float lift(){ return S0 == 2 ? uPlay * 0.20 : 0.0; }
// 顶上：0 按键 1 空中台阶 2 六角柱 3 触须
vec2 crown(vec3 p){
  p.y -= lift(); if (S0 == 1) p.xz = R(lay(6)) * p.xz; float g = (1.0 - uG[3]) * 0.12; vec2 r = vec2(9.0, 0.0);
  if (S3 == 0) { for (int i = 0; i < 4; i++) r = U(r, vec2(bx(p - vec3(-0.02 + float(i) * 0.28, 0.84 - 0.07 * uPlay * (i == 1 ? 1.0 : step(0.75, uB[i * 2])), 0.17), vec3(0.11, 0.09, 0.12), 0.03) + g, i == 1 ? 5.0 : 4.0)); }
  else if (S3 == 1) { for (int i = 0; i < 7; i++) { float f = float(i); r = U(r, vec2(bx(p - vec3(-0.20 + f * 0.29, 0.91 + f * (0.05 + 0.07 * uPlay) + 0.16 * uPlay * uB[i], 0.14), vec3(0.12, 0.045, 0.17), 0.025) + g, i == 1 ? 5.0 : i == 4 ? 8.0 : 4.0)); } }
  else if (S3 == 2) { for (int i = 0; i < 9; i++) { float f = float(i); float h = 0.05 + uPlay * 0.62 * uB[(i * 3 + 1) % 8]; vec3 q = p - vec3(-0.10 + f * 0.133, 0.78 + h * 0.5, i % 2 == 0 ? 0.20 : -0.03); vec2 u = abs(q.xz); float d = max(max(u.x, u.x * 0.5 + u.y * 0.8660254) - 0.118, abs(q.y) - h * 0.5 - 0.04); r = U(r, vec2(d * 0.9 + g, q.y > h * 0.5 - 0.03 ? (i % 3 == 0 ? 9.0 : 5.0) : i % 2 == 0 ? 2.0 : 4.0)); } }
  else { for (int i = 0; i < 4; i++) { float f = float(i), b = uB[i * 2]; vec3 a = vec3(-0.05 + f * 0.30, 0.78, 0.12); float sw = sin(uTime * (0.8 + f * 0.13) + f * 1.9) * (0.10 + 0.14 * uPlay); vec3 m = a + vec3(sw * 0.5, 0.26 + 0.10 * uPlay * b, 0.0), e = m + vec3(sw * 1.5, 0.20 + 0.26 * uPlay * b, 0.08); r = U(r, vec2(smin(cap(p, a, m, 0.040), cap(p, m, e, 0.030), 0.08) + g, 3.0)); r = U(r, vec2(length(p - e) - 0.075 - 0.05 * uPlay * b + g, i % 2 == 0 ? 9.0 : 5.0)); } }
  return U(r, vec2(cyl(p - vec3(-0.78, 0.86 + (S3 == 1 ? 0.14 : 0.0), 0.10), 0.17, 0.07, 0.03) + g, 3.0));
}
// 提手：0 提手 1 断环 2 没有
vec2 grip(vec3 p){
  float g = (1.0 - uG[4]) * 0.1; if (S4 == 2) return vec2(9.0, 0.0);
  if (S4 == 0) { p.y -= lift(); if (S0 == 1) p.xz = R(lay(6)) * p.xz; return vec2(max(abs(b2(p.xy - vec2(0.0, 0.88), vec2(0.92, 0.36), 0.2)) - 0.055, abs(p.z + 0.14) - 0.08) + g, 3.0); }
  p.xy = R(0.24) * p.xy; p.xz = R(uTurn * 0.4 + 0.7) * p.xz; float d = b2(vec2(length(p.xz) - 1.62, p.y), vec2(0.045, 0.085), 0.03);
  return U(vec2(max(d, -max(abs(p.x) - 0.42, -p.z)) + g, 2.0), vec2(length(p - vec3(0, 0, 1.62)) - 0.10 + g, 9.0));
}
// 侧面：0 曲柄 1 抽屉 2 没有
vec2 flank(vec3 p){
  float g = (1.0 - uG[5]) * 0.1; if (S5 == 2) return vec2(9.0, 0.0); p.x -= S0 == 2 ? uPlay * 0.22 : 0.0;
  if (S5 == 0) { vec3 q = p - vec3(1.18, 0.05, 0.0); q.yz = R(uTurn * 1.6 + 0.6) * q.yz; float d = min(cap(q, vec3(0), vec3(0.17, 0, 0), 0.055), cap(q, vec3(0.17, 0, 0), vec3(0.17, 0.36, 0), 0.042)); return U(vec2(d + g, 3.0), vec2(cap(q, vec3(0.17, 0.36, 0), vec3(0.34, 0.36, 0), 0.075) + g, 5.0)); }
  float o1 = 0.06 + 0.52 * uPlay * (0.55 + 0.45 * uB[1]); vec3 q = p - vec3(1.02 + o1, -0.16, 0.0); float d = max(bx(q, vec3(0.30, 0.15, 0.25), 0.03), -bx(q - vec3(-0.02, 0.10, 0.0), vec3(0.23, 0.16, 0.19), 0.02));
  vec2 r = U(vec2(d + g, 4.0), vec2(length(q - vec3(0.33, 0.0, 0.0)) - 0.05 + g, 5.0)); for (int i = 0; i < 3; i++) { float f = float(i); r = U(r, vec2(length(q - vec3(-0.13 + f * 0.13, 0.05 + uPlay * 0.42 * uB[i * 2 + 1], (f - 1.0) * 0.07)) - 0.06 + g, i == 1 ? 7.0 : 9.0)); } return r;
}
// 底下：0 没有 1 滴落 2 腿
vec2 under(vec3 p){
  float g = (1.0 - uG[6]) * 0.1; if (S6 == 0) return vec2(9.0, 0.0); vec2 r = vec2(9.0, 0.0); p.y += lift();
  if (S6 == 1) { for (int i = 0; i < 7; i++) { float f = float(i), t = fract(uTurn * (0.16 + 0.05 * fract(f * 0.37)) + f * 0.381), z = (i % 2 == 0 ? 0.16 : -0.12), x = -0.96 + f * 0.32; r = U(r, vec2(bx(p - vec3(x, -0.82, z), vec3(0.10, 0.05 + 0.05 * (1.0 - t), 0.10), 0.01) + g, 2.0)); float a = 0.10 * (1.0 - t); r = U(r, vec2(bx(p - vec3(x, -0.88 - t * 0.85, z), vec3(a), 0.01) + g, i % 3 == 0 ? 9.0 : i % 3 == 1 ? 5.0 : 2.0)); } return r; }
  for (int i = 0; i < 4; i++) { float sx = i < 2 ? -1.0 : 1.0, sz = i % 2 == 0 ? 1.0 : -1.0, ph = uTurn * 3.2 + (sx * sz > 0.0 ? 0.0 : 3.14159), up = max(sin(ph), 0.0) * 0.16 * uPlay, fw = cos(ph) * 0.13 * uPlay; vec3 a = vec3(sx * 0.80, -0.76, sz * 0.20), k = a + vec3(sx * 0.10 + fw * 0.5, -0.22 + up * 0.6, sz * 0.10), e = vec3(a.x + fw, -1.26 + up, a.z + sz * 0.02); r = U(r, vec2(smin(cap(p, a, k, 0.055), cap(p, k, e, 0.050), 0.05) + g, 3.0)); r = U(r, vec2(bx(p - e - vec3(0.04, -0.02, 0.02), vec3(0.12, 0.05, 0.10), 0.03) + g, 5.0)); }
  return r;
}
vec2 deepIn(vec3 p){
  C0 = vec3(WC.xy, -1.55); vec2 r = vec2(starAt(p, 0.80, 0.6), 7.0); vec3 q = p - vec3(WC.xy, 0); q.xy = R(q.z * (0.05 + 0.13 * uPlay)) * q.xy;
  float z = q.z - uTurn * 0.35, id = floor(z / 0.72), zz = z - (id + 0.5) * 0.72, d = max(abs(b2(q.xy, vec2(0.74, 0.57), 0.05)) - 0.05, abs(zz) - 0.07);
  return U(r, vec2(d * 0.8, mod(id, 3.0) < 0.5 ? 8.0 : mod(id, 3.0) < 1.5 ? 2.0 : 4.0));
}
vec2 map(vec3 p){
#ifdef ONLY
  C0 = vec3(0); return vec2(starAt(p, 1.75, 0.6), 7.0);
#endif
  if (inside) return deepIn(p);
  C0 = WC + vec3(0, 0, S1 == 2 ? 0.05 : S1 == 3 ? 0.24 : 0.36); vec2 r = S1 == 1 ? vec2(9.0, 7.0) : vec2(starAt(p, S1 == 2 ? 0.50 : 0.48, 0.5), 7.0);
  return U(U(U(r, body(p)), U(crown(p), grip(p))), U(flank(p), under(p)));
}
vec3 nrm(vec3 p){ vec3 n = vec3(0); for (int i = min(0, int(uRes.x)); i < 4; i++) { vec3 e = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0); n += e * map(p + e * 0.0026).x; } return normalize(n); }
vec3 h3(int x){ return vec3(float((x >> 16) & 255), float((x >> 8) & 255), float(x & 255)) / 255.0; }

void main(){
  float Z = 4.0;
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * Z; uv += vec2(0.08, 0.02);
  vec3 ro = vec3(uv, 5.0), rd = vec3(0, 0, -1);
  ro.yz = R(uPit) * ro.yz; rd.yz = R(uPit) * rd.yz; ro.xz = R(YAW + uSway) * ro.xz; rd.xz = R(YAW + uSway) * rd.xz;
  float t = 1.5, mn = 9.0; vec2 h; bool hit = false;
  for (int i = 0; i < 110; i++) { h = map(ro + rd * t); mn = min(mn, h.x); if (h.x < 0.0012) { hit = true; break; } t += h.x * 0.82; if (t > 9.0) break; }
  float pw = Z / uRes.y;
  if (!hit && uFine > 0.5) { float a = 1.0 - smoothstep(0.0, pw * 1.5, mn); o = vec4(mix(h3(0x3a3458), h3(0x9a90ac), uDay) * a, a); return; } // 高清：只把边化开，没有轮廓
  if (!hit) { o = mn < pw * 0.75 ? vec4(mix(h3(0x14122a), h3(0x3b3553), uDay), 1.0) : vec4(0); return; }
  float fog = 0.0;
#if S1 == 1
  if (h.y > 19.0) { // 走进窗里：换成有透视的视线，里面随便多深
    inside = true; vec3 e = ro + rd * t; vec2 c = (e.xy - WC.xy); ro = vec3(e.xy, 0.0); rd = normalize(vec3(-c * 0.02 + c * 0.62 + vec2(-uSway * 0.5 - 0.10, -0.05), -1.0)); t = 0.02; hit = false;
    for (int i = 0; i < 90; i++) { h = deepIn(ro + rd * t); if (h.x < 0.003) { hit = true; break; } t += h.x * 0.85; if (t > 9.0) break; }
    if (!hit) { vec2 g = floor(gl_FragCoord.xy); float st = step(0.985, fract(sin(dot(g, vec2(12.9, 78.2))) * 43758.5)); o = vec4(mix(h3(0x1b1a33), h3(0x8f89b8), st), 1.0); return; }
    fog = clamp(t / 7.0, 0.0, 1.0);
  }
#endif
  vec3 p = ro + rd * t, n = nrm(p); float m = h.y;
  vec3 L = normalize(vec3(-0.55, 0.85, 0.55));
  float dif = max(dot(n, L), 0.0), sh = 1.0, k = 0.03, ao = 0.0;
  for (int i = min(0, int(uRes.x)); i < 22; i++) { // 前四步量遮蔽，后面走向光源；合在一处调用 map，编译才快
    float a = float(i + 1) * 0.06, d = map(i < 4 ? p + n * a : p + n * 0.012 + L * k).x;
    if (i < 4) ao += (a - d) / exp2(float(i + 1)); else { sh = min(sh, 9.0 * d / k); k += clamp(d, 0.03, 0.28); if (sh < 0.02 || k > 3.0) break; }
  }
  sh = clamp(sh, 0.0, 1.0); ao = clamp(1.0 - ao * 4.2, 0.0, 1.0);
  float lum = (uB[1] + uB[3] + uB[5]) / 3.0;

  // 每种料四档颜色，档与档之间用抖动过渡；星的光照到近处的东西上
  vec3 c0, c1, c2, c3; float v = 0.14 + 0.68 * dif * sh + 0.20 * ao, own = 0.0;
  float gd = length(p - C0); v += (0.05 + lum * 0.75) * exp(-gd * 2.1) * max(dot(n, normalize(C0 - p)) * 0.6 + 0.4, 0.0);
  if (m < 1.5)      { c0 = h3(0x6b5f80); c1 = h3(0xa597ae); c2 = h3(0xd9cdd3); c3 = h3(0xf4ece6); }
  else if (m < 2.5) { c0 = h3(0x4a3c5e); c1 = h3(0x78607f); c2 = h3(0xa98799); c3 = h3(0xcfaab0); }
  else if (m < 3.5) { c0 = h3(0x2c2844); c1 = h3(0x4b4666); c2 = h3(0x756f92); c3 = h3(0xa9a4c0); }
  else if (m < 4.5) { c0 = h3(0x5a5478); c1 = h3(0x8f89a8); c2 = h3(0xc4bdd0); c3 = h3(0xefe8ea); }
  else if (m < 5.5) { c0 = h3(0x8a4a58); c1 = h3(0xbc6f70); c2 = h3(0xdf9d8c); c3 = h3(0xf6cdb4); }
  else if (m < 7.5) { c0 = uStar * 0.34; c1 = uStar * 0.66; c2 = uStar; c3 = mix(uStar, vec3(1), 0.7); v += 0.10 + lum * 0.35; own = 1.0; }
  else if (m < 8.5) { c0 = h3(0x6a4664); c1 = h3(0xa06d84); c2 = h3(0xd29da2); c3 = h3(0xf3cfc4); }
  else              { c0 = h3(0x8f6a68); c1 = h3(0xd3a184); c2 = h3(0xf4cfa2); c3 = h3(0xffeccb); v += 0.15 + lum * 0.5; own = 0.7 * uPlay; }
  if (inside && m < 6.5) { v *= 1.0 - fog; c0 = h3(0x1b1a33); own = 0.6; }
  float q = clamp(v, 0.0, 0.999) * 3.0, f = uFine > 0.5 ? q : floor(q + 0.5); // 像素四档平涂；高清（备选的星）连续过渡
  vec3 c = f < 1.0 ? mix(c0, c1, f) : f < 2.0 ? mix(c1, c2, f - 1.0) : mix(c2, c3, f - 2.0);
  if (dot(n, -rd) < 0.16 && own < 0.5) c = mix(c, c0, 0.7);
  c = mix(c * vec3(0.52, 0.52, 0.74), c, max(uDay, own));
  o = vec4(c, 1.0);
}`;
const PARTS = [['盒子', '完整', '扭层', '裂开'], ['窗', '浅窗', '深窗', '穿洞', '眼睑'], ['喇叭', '浮圈', '花', '柱阵'], ['顶上', '按键', '空中台阶', '六角柱', '触须'], ['提手', '提手', '断环', '不要'], ['侧面', '曲柄', '抽屉', '不要'], ['底下', '不要', '滴落', '腿']];
let pick = [0, 3, 1, 1, 0, 1, 0]; const grow = new Float32Array(7).fill(1);
const NAMES = ['uRes', 'uSpin', 'uDay', 'uW', 'uPlay', 'uTime', 'uSway', 'uTurn', 'uPit', 'uB', 'uStar', 'uG', 'uHas', 'uFine'];
function solid(cv) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }), par = gl.getExtension('KHR_parallel_shader_compile'), made = new Map();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const make = (key) => { const P = gl.createProgram(), hs = [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, FS([...key])]].map(([t, q]) => { const h = gl.createShader(t); gl.shaderSource(h, q); gl.compileShader(h); gl.attachShader(P, h); return h; }); gl.bindAttribLocation(P, 0, 'a'); gl.linkProgram(P); return { P, hs, t0: performance.now(), ready: false }; };
  const check = (m) => { if (m.ready || m.bad || (par && !gl.getProgramParameter(m.P, par.COMPLETION_STATUS_KHR))) return m.ready; if (!gl.getProgramParameter(m.P, gl.LINK_STATUS)) { m.bad = true; console.error(gl.getShaderInfoLog(m.hs[1]) || gl.getProgramInfoLog(m.P)); return false; } m.l = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(m.P, n)])); m.ready = true; m.ms = Math.round(performance.now() - m.t0); return true; };
  let now = null; // 正画着的那套；新的编好以前一直是旧的
  const warm = (key) => { if (!made.has(key)) made.set(key, make(key)); return made.get(key); };
  const paint = (w, h, S, only) => {
    const key = only ? '' : pick.join(''), m = warm(key);
    if (now !== m && check(m)) { grow.forEach((_, i) => { if (now && !only && now.key[i] !== key[i]) grow[i] = 0; }); now = m; now.key = key; }
    if (!only) window.__c = { shown: now?.key, ms: now?.ms, made: made.size }; if (!now) return false;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const l = now.l; gl.viewport(0, 0, w, h); gl.useProgram(now.P);
    gl.uniform2f(l.uRes, w, h); gl.uniform1f(l.uSpin, S.spin); gl.uniform1f(l.uDay, day); gl.uniform1f(l.uW, S.w); gl.uniform1f(l.uPlay, S.play); gl.uniform1f(l.uSway, S.sway); gl.uniform1f(l.uTurn, S.turn); gl.uniform1f(l.uTime, S.time); gl.uniform1f(l.uPit, 0.3); gl.uniform1f(l.uHas, S.has); gl.uniform1f(l.uFine, only ? 1 : 0); gl.uniform1fv(l.uB, S.b); gl.uniform1fv(l.uG, grow); gl.uniform3fv(l.uStar, S.col.map((x) => x / 255)); gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  };
  return { paint, warm, ready: (key) => check(warm(key)) };
}

/* ── 记住：拼法与正在用的星 ── */
const KEY = 'xm-deck', valid = (k) => /^\d{7}$/.test(k || '') && [...k].every((c, i) => +c < PARTS[i].length - 1);
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (valid(o.pick)) pick = [...o.pick].map(Number); if ('star' in o) held = STARS.find((s) => s.id === o.star) || null; } catch { /* 读不到就用默认那台 */ }
const shared = location.hash.slice(1); if (valid(shared)) pick = [...shared].map(Number);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ pick: pick.join(''), star: held?.id ?? null })); } catch { /* 存不下就只管这一次 */ } };

/* ── 三处 ── */
let at = valid(shared) ? 'bench' : 'rim'; // rim 圆盘边上 / mini 原地展开 / bench 工作台
const cv = $('m'), big = solid(cv), small = document.createElement('canvas'), one = solid(small), box = { x: 0, y: 0, s: 0 }; let L = {}, still = 0;
$('parts').innerHTML = PARTS.map(([n, ...o], i) => `<div role="group" aria-label="${n}"><b>${n}</b>${o.map((x, k) => `<button data-p="${i}" data-k="${k}">${x}</button>`).join('')}</div>`).join('');
STARS.forEach((s, i) => { s.el = $$('.star')[i]; s.name = $$('.name')[i]; s.g = s.el.getContext('2d'); s.x = s.y = 0; s.size = 1; });
function layout() {
  const W = innerWidth, H = innerHeight, nar = W < 860, k = clamp(Math.min(W, H * 1.2) / 760, 0.72, 1), c = { x: 46, y: H - 46 }, R = 258 * k, Rs = R + (nar ? 74 : 92), on = (r, t) => ({ x: c.x + Math.cos(t * D) * r, y: c.y - Math.sin(t * D) * r }), q4 = (v) => Math.floor(v / 4) * 4;
  const pw = 390, bs = nar ? q4(Math.min(W, H * 0.45)) : q4(Math.min(W - pw - 60, H - 20, 900));
  L = { W, H, nar, k, c, R, Rs, rim: { x: c.x + R + (nar ? 66 : 84), y: H - (nar ? 64 : 72), s: nar ? 120 : 144, n: nar ? 60 : 72 }, mini: nar ? { x: W / 2, y: H * 0.25, s: q4(Math.min(W * 0.86, H * 0.42)) } : { x: Math.min(W - 230, 660), y: H - 280, s: 400 }, bench: nar ? { x: W / 2, y: bs / 2 + 34, s: bs } : { x: 60 + (W - pw - 60) / 2, y: H / 2, s: bs } };
  L.mini.n = L.mini.s / 4; L.bench.n = L.bench.s / 4;
  L.star = { rim: STARS.map(() => c), mini: [on(Rs, nar ? 64 : 58), on(Rs, nar ? 30 : 32)], bench: STARS.map((_, i) => (nar ? { x: 48 + i * (W - 96), y: H * 0.45 } : { x: 84, y: H / 2 - 90 + i * 170 })) };
  $('t').style.transform = `translate(${nar ? 26 : W * 0.09}px,${H * (nar ? 0.12 : 0.16)}px)`;
  L.door = [0.38, 0.565, 0.755].map((f, i) => ({ x: W * (nar ? [0.2, 0.5, 0.8][i] : f), y: H * (nar ? 0.36 : 0.4) + W * f * 0.2493 * (nar ? 0.8 : 1) }));
  $$('.d').forEach((e, i) => (e.style.transform = `translate(${L.door[i].x + (nar ? -20 : 40)}px,${L.door[i].y + (nar ? 44 : 34)}px)`));
  const m = L.mini; $('ctl').style.transform = `translate(${m.x}px,${Math.round(m.y + m.s * (nar ? 0.42 : 0.44))}px) translateX(-50%)`; still = 0;
}
addEventListener('resize', layout);
function mark() {
  document.body.dataset.at = at; $$('[data-p]').forEach((b) => b.setAttribute('aria-pressed', pick[+b.dataset.p] === +b.dataset.k));
  $$('.play').forEach((b) => { b.setAttribute('aria-pressed', !paused && !!held); b.disabled = !held; }); STARS.forEach((s) => { s.el.setAttribute('aria-pressed', held === s); s.el.tabIndex = at === 'rim' ? -1 : 0; });
  cv.setAttribute('aria-label', at === 'rim' ? '打开小机器' : at === 'mini' ? '放 / 停' : '点一处换一种构件'); $('panel').inert = at !== 'bench'; $('ctl').inert = at !== 'mini';
  history.replaceState(null, '', at === 'bench' ? '#' + pick.join('') : location.pathname + location.search); still = 0;
}
function go(to) { if (at === to) return; at = to; audio(); fx(held || STARS[0], to === 'rim' ? 'star-close' : 'tap', 0.6); mark(); (to === 'bench' ? $('back') : cv).focus({ preventScroll: true }); }
const tap = (n = 'tap', s = held || STARS[0]) => { audio(); fx(s, n, 0.7); };
function put(i, k) { if (pick[i] === k) return; pick[i] = k; save(); mark(); }
function toggle() { if (!held) return; audio(); paused = !paused; fx(held, paused ? 'star-close' : 'confirm', 0.7); mark(); }
function take(s) { if (held === s) return; held = s; paused = false; s.has = 0; tap('confirm', s); save(); mark(); }
function give(s = held) { if (!s) return; if (held === s) held = null; tap('star-close', s); save(); mark(); }
$$('[data-p]').forEach((b) => { const i = +b.dataset.p, k = +b.dataset.k; b.onclick = () => { tap(); put(i, k); }; b.onpointerenter = b.onfocus = () => { const q = [...pick]; q[i] = k; clearTimeout(b._t); b._t = setTimeout(() => big.warm(q.join('')), 90); }; b.onpointerleave = () => clearTimeout(b._t); }); // 指到就先编好
$('dice').onclick = () => { tap('confirm'); const was = pick.join(''); do pick = PARTS.map((p) => Math.floor(Math.random() * (p.length - 1))); while (pick.join('') === was); save(); mark(); };
$$('.play').forEach((b) => (b.onclick = toggle)); $('bench').onclick = () => go('bench'); $('back').onclick = () => go('mini');
$('face').onclick = () => { dayT = 1 - dayT; root.dataset.face = dayT ? 'wake' : 'dream'; still = 0; };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && at !== 'rim') go(at === 'bench' ? 'mini' : 'rim'); });
addEventListener('click', (e) => { if (at === 'mini' && !e.target.closest('button,#m,.star') && !drag) go('rim'); });

/* ── 点机器、拖星 ── */
const ANCHOR = [[[0, -0.62, 0.4], [-0.1, 0.62, 0.4]], [[0.4, 0.12, 0.4]], [[-0.7, 0.12, 0.45]], [[0.1, 0.95, 0.1], [0.6, 0.98, 0.1]], [[0, 1.24, -0.14], [-0.88, 1.05, -0.14]], [[1.35, 0, 0]], [[-0.6, -1.1, 0], [0.4, -1.1, 0]]];
const proj = ([x, y, z]) => { const c = Math.cos(0.4), s = Math.sin(0.4), X = x * c - z * s, Z = x * s + z * c, C = Math.cos(0.3), S = Math.sin(0.3); return [X, y * C - Z * S]; };
const local = (e) => [((e.clientX - box.x) / box.s) * 4 + 0.08, ((box.y - e.clientY) / box.s) * 4 + 0.02], win = () => { const q = proj([0.4, 0.12, 0.3]); return { x: box.x + ((q[0] - 0.08) / 4) * box.s, y: box.y - ((q[1] - 0.02) / 4) * box.s }; };
const spot = (e) => { const [x, y] = local(e); let best = -1, d = 0.5; ANCHOR.forEach((A, i) => A.forEach((a) => { const q = proj(a), k = Math.hypot(q[0] - x, q[1] - y); if (k < d) { d = k; best = i; } })); return best; };
function begin(s, e, el, out) { audio(); el.setPointerCapture(e.pointerId); drag = { s, el, out, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, near: 0, moved: false }; }
function move(e) { if (!drag) return; drag.x = e.clientX; drag.y = e.clientY; if (!drag.moved && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 6) { drag.moved = true; tap('tap', drag.s); if (held === drag.s) { held = null; if (drag.out) Object.assign(drag.s, { x: drag.x, y: drag.y }); mark(); } } }
function end(ok) { const d = drag; drag = null; if (!d?.moved) return false; ok && d.near > 0.3 ? take(d.s) : give(d.s); return true; }
for (const s of STARS) { let skip = false; s.el.onpointerdown = (e) => { if (!e.button) begin(s, e, s.el, false); }; s.el.onpointermove = move; s.el.onpointerup = () => { skip = end(true); }; s.el.onpointercancel = () => end(false); s.el.onclick = () => { if (skip) { skip = false; return; } held === s ? give(s) : take(s); }; s.el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); held === s ? give(s) : take(s); } }; }
{ let skip = false; cv.onpointerdown = (e) => { if (!e.button && at !== 'rim' && held && spot(e) === 1) begin(held, e, cv, true); }; cv.onpointermove = move; cv.onpointerup = () => { skip = end(true); }; cv.onpointercancel = () => end(false); // 从窗里也能把星拖出来
  cv.onclick = (e) => { if (skip) { skip = false; return; } if (at === 'rim') return go('mini'); if (at === 'mini') return toggle(); const i = spot(e); if (i >= 0) { tap(); put(i, (pick[i] + 1) % (PARTS[i].length - 1)); } };
  cv.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && at !== 'bench') { e.preventDefault(); at === 'rim' ? go('mini') : toggle(); } }; }

/* ── 每帧 ── */
const O = $('o'), g2 = O.getContext('2d'), COL = { piano: [138, 178, 226], site: [186, 146, 222] };
[['e', bipyramid(6, 1, 0.8, 0.42)], ['m', shard(3)], ['c', cubeClean()]].forEach(([n, m]) => ground.mesh(n, m));
let last = performance.now(), gt = 40, spin = 0, play = 0, w = 0.2, has = held ? 1 : 0, col = [...COL[(held || STARS[0]).id]], first = true, page = at === 'bench' ? 1 : 0, dim = 0, drawn = 0;
layout(); mark();
function frame(now) {
  requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, 0.05); last = now; gt += dt; day += (dayT - day) * Math.min(1, dt * 4);
  const ez = (r) => (RM.matches ? 1 : 1 - Math.exp(-dt * r)), T = L[at], near = drag?.moved ? drag.near : 0, on = held && !paused;
  page += ((at === 'bench' ? 1 : 0) - page) * ez(4.5); dim += ((at === 'rim' ? 0 : 1) - dim) * ez(6);
  for (const [a, b] of [['x', 'x'], ['y', 'y'], ['s', 's']]) { box[a] += (T[b] - box[a]) * (first ? 1 : ez(7)); if (Math.abs(T[b] - box[a]) < 0.4) box[a] = T[b]; }
  play += ((on ? 1 : near * 0.55) - play) * ez(6); has += ((held ? 1 : 0) - has) * ez(held ? 7 : 12); if (!RM.matches) spin += dt * 0.9 * Math.max(play, 0.0);
  if (held) { w += (held.w - w) * ez(9); col = col.map((x, i) => x + (COL[held.id][i] - x) * ez(9)); }
  mixAudio(); listen(dt);
  const b = new Float32Array(8); for (let i = 0; i < 8; i++) b[i] = avg(i * 3, i * 3 + 3);
  for (let i = 0; i < 7; i++) grow[i] += (1 - grow[i]) * ez(9);

  /* 机器：在圆盘边上时画定了就停，只留最后那一张 */
  const q = (v) => Math.round(v / 2) * 2; cv.style.width = cv.style.height = box.s + 'px'; cv.style.transform = `translate(${q(box.x - box.s / 2)}px,${q(box.y - box.s / 2)}px)`;
  still += dt; const step = (x, k) => (RM.matches ? 0 : Math.floor(x / k) * k), S = { b, w, col, play, has, spin: step(spin, 0.13), turn: spin, time: RM.matches ? 0 : gt, sway: RM.matches ? 0 : Math.sin(gt * 0.4) * 0.07 };
  const live = at !== 'rim' || still < 1.6 || window.__c?.shown !== pick.join(''); if (live) { drawn++; const n = at === 'rim' && box.s < L.rim.s + 40 ? L.rim.n : at === 'rim' ? L.mini.n : T.n; big.paint(n, n, S); }

  /* 星 */
  const W0 = win();
  for (const [i, s] of STARS.entries()) {
    const h = L.star[at][i], inn = held === s, dr = drag?.moved && drag.s === s; let tx = h.x, ty = h.y, ts = at === 'rim' ? 0 : 1;
    if (inn) { tx = W0.x; ty = W0.y; ts = 0; } if (dr) { const R0 = box.s * 0.30; drag.near = clamp(1.35 - Math.hypot(drag.x - W0.x, drag.y - W0.y) / R0); const p = drag.near * drag.near * 0.4; tx = lerp(drag.x, W0.x, p); ty = lerp(drag.y, W0.y, p); ts = 1; }
    const k = first ? 1 : ez(dr ? 26 : 7); s.x += (tx - s.x) * k; s.y += (ty - s.y) * k; s.size += (ts - s.size) * k; const d = 96;
    // 收进去以后，按钮留在原位（点空位 = 取回），画的是一颗星的空轮廓
    const gone = inn && s.size < 0.05, px = gone ? h.x : s.x, py = gone ? h.y : s.y, sc = gone ? 1 : s.size;
    s.el.style.transform = `translate(${px - d / 2}px,${py - d / 2}px) scale(${sc.toFixed(3)})`; s.el.style.visibility = at === 'rim' && s.size < 0.05 ? 'hidden' : 'visible'; s.el.classList.toggle('drag', !!dr);
    if (s.el.style.visibility === 'visible') {
      s.g.setTransform(8, 0, 0, 8, 0, 0); s.g.clearRect(0, 0, 24, 24);
      if (gone) { s.g.fillStyle = day > 0.5 ? 'rgba(52,48,84,.5)' : 'rgba(226,222,244,.45)'; const pt = (a) => { const r = a % 2 ? 3.2 : 9.5, t = (a * 30 - 90) * D; return [12 + Math.cos(t) * r, 12 + Math.sin(t) * r]; }; s.g.beginPath(); for (let a = 0; a < 12; a++) s.g.lineTo(...pt(a)); s.g.closePath(); s.g.lineWidth = 0.35; s.g.strokeStyle = s.g.fillStyle; s.g.stroke(); }
      else if (one.paint(192, 192, { b, w: s.w, col: COL[s.id], play: 0, has: 1, spin: dr && !RM.matches ? gt : 0, turn: 0, time: 0, sway: 0 }, true)) s.g.drawImage(small, 0, 0, 24, 24);
    }
    s.name.style.opacity = dim * (inn ? 0.62 : 1); s.name.style.transform = at === 'mini' && !L.nar ? `translate(${h.x + 56}px,${h.y - 14}px)` : `translate(${h.x}px,${h.y + (L.nar ? 48 : 50)}px) translateX(-50%)`;
  }

  const pg = 1 - 0.88 * dim; $$('.p').forEach((e) => (e.style.opacity = pg * (1 - page)));
  const slide = page * L.W * 0.35, crystals = L.door.map((d, i) => ({ mesh: 'emc'[i], x: d.x - slide, y: d.y, size: L.nar ? 26 : 42, rot: euler(0.3, gt * 0.12 + i, 0.05), a: pg * (1 - page), tint: [[0.8, 0.9, 1], [1, 0.86, 0.95], [0.86, 0.92, 1]][i], glow: 0 })), dr = L.R * (1 - page * 0.98);
  ground.draw({ time: gt, night: NIGHTS.home.flat(), quiet: QUIETS.home, pan: [0.2 + page * 0.55, 0.1 - page * 0.14], hot: [0, 0, 0], mouse: [-999, -999], day, coarse: 1 + Math.round(Math.sin(page * Math.PI) * 4), veil: 1, place: [0, 0, 0], gain: 0.9, glass: page < 0.97 ? [{ x: L.c.x - dr, y: L.c.y - dr, w: 2 * dr, h: 2 * dr, r: dr, a: 1 - page, fill: 0.9 }] : [], crystals });
  const dp = Math.min(devicePixelRatio || 1, 2); if (O.width !== Math.round(L.W * dp) || O.height !== Math.round(L.H * dp)) { O.width = Math.round(L.W * dp); O.height = Math.round(L.H * dp); } g2.setTransform(dp, 0, 0, dp, 0, 0); g2.clearRect(0, 0, L.W, L.H); const ink = (a) => `rgba(${[lerp(226, 52, day), lerp(222, 48, day), lerp(244, 84, day)].map(Math.round)},${a * (1 - page)})`;
  if (page < 0.97) {
    if (!L.nar) { g2.beginPath(); g2.moveTo(0, L.door[1].y - L.door[1].x * 0.2493); g2.lineTo(L.W, L.door[1].y + (L.W - L.door[1].x) * 0.2493); g2.strokeStyle = ink(0.4 * pg); g2.lineWidth = 1; g2.stroke(); }
    [150, 188, 226].forEach((r, i) => { const R = r * L.k, a0 = -8.4 * (150 / r), len = 90 * (150 / r), f = [on ? 0.62 : 0, 0.5, 0.4][i], arc = (t) => { g2.beginPath(); g2.arc(L.c.x, L.c.y, R, a0 * D, (a0 - len * t) * D, true); }; arc(1); g2.strokeStyle = ink(0.18); g2.lineWidth = 1.25; g2.stroke(); g2.globalAlpha = 1 - page; if (f) { arc(f); g2.strokeStyle = '#9a86c4'; g2.lineWidth = 1.5; g2.stroke(); } const t = (a0 - len * f) * D; g2.beginPath(); g2.arc(L.c.x + Math.cos(t) * R, L.c.y + Math.sin(t) * R, 3.5, 0, 7); g2.fillStyle = '#9a86c4'; g2.fill(); g2.globalAlpha = 1; });
    g2.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? 4.6 : 18, t = (i * 30 - 90) * D; g2.lineTo(L.c.x + Math.cos(t) * r, L.c.y + Math.sin(t) * r); } g2.closePath(); g2.globalAlpha = 1 - page; g2.fillStyle = '#8078b4'; g2.fill(); g2.globalAlpha = 1;
    if (dim > 0.02) { g2.beginPath(); g2.arc(L.c.x, L.c.y, lerp(L.R, L.Rs, dim), 0, -Math.PI * 0.62, true); g2.strokeStyle = ink(0.2 * dim); g2.lineWidth = 1; g2.stroke(); }
  }
  first = false;
  window.__s = { at, pick: pick.join(''), held: held?.id ?? null, paused, ac: ac?.state, loud: avg(0, NB), pos: held && ac && songs[held.id].src ? ac.currentTime - songs[held.id].t0 : 0, drawn, near };
}
requestAnimationFrame(frame);
