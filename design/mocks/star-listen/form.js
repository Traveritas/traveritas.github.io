/* 第四轮：留下像素的画法，造型不再照着真实的机器来。四个只为「收住一颗星、放出它的声音」而存在的东西，都画在与地面同大的 4px 格上 */
import { createGround, NIGHTS, QUIETS } from '../../../src/scripts/ground.js';
const $ = (i) => document.getElementById(i), $$ = (q) => [...document.querySelectorAll(q)], root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180;
const ground = createGround($('g')), RM = matchMedia('(prefers-reduced-motion: reduce)');
const STARS = [{ id: 'piano', w: 0.2 }, { id: 'site', w: 0.32 }].map((s) => ({ ...s, lock: 1 }));
let held = STARS[0], muted = false, paused = true, day = 1, dayT = 1, view = 'all';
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
function mixAudio() {
  if (!ac) return; const t = ac.currentTime;
  for (const s of STARS) {
    const o = songs[s.id], lv = held === s && !paused ? 1 : 0;
    if (lv) { run(o); o.idle = 0; } else if (o.on && (o.idle = (o.idle || 0) + 1) > 90) halt(o);
    o.gain.gain.setTargetAtTime(lv * (s.id === 'site' ? 0.78 : 1), t, 0.2); o.hp.frequency.setTargetAtTime(20, t, 0.1); o.lp.frequency.setTargetAtTime(lv ? 20000 : 700, t, 0.25);
    if (o.face.wake?.g && o.face.dream?.g) { o.face.wake.g.gain.setTargetAtTime(Math.sin(day * Math.PI / 2), t, 0.05); o.face.dream.g.gain.setTargetAtTime(Math.cos(day * Math.PI / 2), t, 0.05); }
  }
}

/* ── 两个实体：光线步进 ── */
const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uStyle, uSpin, uDay, uW, uPlay, uTime, uSway; uniform float uTurn, uPit; uniform float uB[8]; uniform vec3 uStar;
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

vec3 C0 = vec3(0.0); // 星在哪儿
float starAt(vec3 p, float s, float sq){ p -= C0; p.yz = R(uPit) * p.yz; p.xz = R(-uSway) * p.xz; p.xy = R(uSpin) * p.xy; p.z /= sq; return star(faceOn(p), s) * sq; }
// 环：三道断开的厚环；停着时叠成一面，响着时各自倾开。断口里各有一粒珠子
vec2 rings(vec3 p){
  vec2 r = vec2(starAt(p, 0.62, 0.6), 7.0);
  for (int i = 0; i < 3; i++) {
    float f = float(i), RR = 0.72 + f * 0.27, a = uTurn * (0.55 - f * 0.16) * (i == 1 ? -1.0 : 1.0);
    vec3 q = p; q.yz = R(1.5708 - uPit - uPlay * (0.52 - f * 0.50)) * q.yz; q.xy = R(uPlay * (f - 1.0) * 0.62) * q.xy; q.xz = R(a + f * 2.1) * q.xz;
    float w = 0.085 + 0.05 * uB[i * 2 + 1], d = b2(vec2(length(q.xz) - RR, q.y), vec2(0.075, w + 0.03), 0.03);
    d = max(d, -max(abs(q.x) - 0.24, -q.z));
    r = U(r, vec2(d, i == 0 ? 2.0 : i == 1 ? 1.0 : 3.0));
    r = U(r, vec2(length(q - vec3(0, 0, RR)) - 0.075 - 0.05 * uB[i * 2 + 2], i == 1 ? 5.0 : 9.0));
  }
  return r;
}
// 剖石：九层薄片叠成一枚卵石，正面剖出一只空心；一层一个音区，响时左右错开
vec2 stone(vec3 p){
  C0 = vec3(0.0, 0.0, 0.30); vec2 r = vec2(starAt(p, 0.54, 0.6), 7.0);
  for (int i = 0; i < 9; i++) {
    float f = float(i) - 4.0, y = f * 0.245, b = uB[i % 8], rad = 1.0 * sqrt(max(0.05, 1.0 - y * y / 1.42)) + 0.05 * sin(float(i) * 2.4);
    vec3 q = p - vec3((i % 2 == 0 ? 1.0 : -1.0) * uPlay * (0.03 + 0.30 * b * b), y * (1.0 + 0.10 * uPlay), 0.0); q.z *= 1.18;
    float d = cyl(q, rad, 0.105, 0.035) * 0.86, h = length(p - vec3(0.0, 0.0, 0.62)) - 0.74; // 空心不跟着层走，剖面总是齐的
    r = U(r, vec2(max(d, -h), h < 0.035 ? (i % 2 == 0 ? 8.0 : 2.0) : (i == 6 ? 5.0 : i % 2 == 0 ? 1.0 : 4.0)));
  }
  return r;
}
// 苞：六片厚壳，合起来是一枚苞，响时张开；底下垂着三粒
vec2 bud(vec3 p){
  C0 = vec3(0.0, 0.10, 0.0); vec2 r = vec2(starAt(p, 0.60, 0.6), 7.0);
  float th = atan(p.z, p.x) + uTurn * 0.12, k = floor(th / 1.0471976 + 0.5), a = th - k * 1.0471976, l = length(p.xz);
  int id = int(mod(k, 6.0)); vec3 q = vec3(l * cos(a), p.y, l * sin(a));
  float op = uPlay * (0.62 + 0.42 * uB[id + 1]) + 0.10; vec2 hg = vec2(0.10, -0.84); q.xy = R(op) * (q.xy - hg) + hg;
  float L = length(q * vec3(1.0, 0.86, 1.0)), t = clamp((q.y + 0.86) / 1.98, 0.0, 1.0), wd = 0.02 + 0.50 * pow(sin(3.14159 * pow(t, 0.80)), 0.8);
  float d = max(max(abs(L - 0.90) - 0.055, abs(q.z) - wd), max(-q.x, 0.0)); 
  r = U(r, vec2(d * 0.62, L < 0.88 ? 8.0 : 1.0));
  r = U(r, vec2(length((p - vec3(0, -0.92, 0)) * vec3(1, 1.3, 1)) - 0.22, 3.0));
  for (int i = 0; i < 3; i++) r = U(r, vec2(length(p - vec3(0, -1.24 - float(i) * 0.19 - 0.03 * uPlay * uB[i], 0)) - 0.075 + float(i) * 0.014, i == 1 ? 5.0 : 9.0));
  return r;
}
// 浮岛：十九根六角柱，底下收成一个尖；星悬在当中，柱子随各自的音区起落
vec2 isle(vec3 p){
  C0 = vec3(0.0, 0.50 + 0.05 * sin(uTime * 0.9), 0.0); vec2 r = vec2(starAt(p, 0.56, 0.6), 7.0);
  float bb = bx(p + vec3(0, 0.45, 0), vec3(1.2, 1.3, 1.2), 0.1); if (bb > 0.3) return U(r, vec2(bb, 1.0));
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    int e = max(max(abs(i), abs(j)), abs(i + j)); if (e > 2) continue;
    vec2 c = vec2(float(i) + float(j) * 0.5, float(j) * 0.8660254) * 0.445; int n = (i * 3 + j * 5 + 40) % 8; float hh = fract(sin(float(i * 7 + j * 13)) * 43.7);
    float top = e == 0 ? -0.42 : -0.46 + float(e) * 0.07 + hh * 0.12 + uPlay * uB[n] * (e == 2 ? 0.66 : 0.34), bot = -1.62 + float(e) * 0.40 + hh * 0.20, hy = (top - bot) * 0.5;
    vec3 q = p - vec3(c.x, (top + bot) * 0.5, c.y); vec2 u = abs(q.xz); float hx = max(u.x, u.x * 0.5 + u.y * 0.8660254) - 0.198;
    float d = max(hx, abs(q.y) - hy); r = U(r, vec2(d * 0.92, q.y > hy - 0.075 ? (e == 0 ? 9.0 : n % 3 == 0 ? 5.0 : n % 3 == 1 ? 8.0 : 1.0) : (p.y < -0.86 - 0.2 * hh ? 3.0 : e == 2 ? 1.0 : 4.0)));
  }
  return r;
}
vec2 map(vec3 p){ return uStyle < 0.5 ? rings(p) : uStyle < 1.5 ? stone(p) : uStyle < 2.5 ? bud(p) : isle(p); }
vec3 nrm(vec3 p){ vec2 e = vec2(0.0015, -0.0015); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
vec3 h3(int x){ return vec3(float((x >> 16) & 255), float((x >> 8) & 255), float(x & 255)) / 255.0; }

void main(){
  float Z = uStyle < 0.5 ? 3.1 : uStyle < 1.5 ? 2.9 : uStyle < 2.5 ? 3.7 : 3.2;
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * Z; uv.y += uStyle < 1.5 ? 0.0 : uStyle < 2.5 ? -0.16 : -0.20;
  vec3 ro = vec3(uv, 5.0), rd = vec3(0, 0, -1);
  ro.yz = R(uPit) * ro.yz; rd.yz = R(uPit) * rd.yz; ro.xz = R(uSway) * ro.xz; rd.xz = R(uSway) * rd.xz;
  float t = 1.5, mn = 9.0; vec2 h; bool hit = false;
  for (int i = 0; i < 110; i++) { h = map(ro + rd * t); mn = min(mn, h.x); if (h.x < 0.0012) { hit = true; break; } t += h.x * 0.82; if (t > 9.0) break; }
  float pw = Z / uRes.y;
  if (!hit) { o = mn < pw * 0.75 ? vec4(mix(h3(0x14122a), h3(0x3b3553), uDay), 1.0) : vec4(0); return; }
  vec3 p = ro + rd * t, n = nrm(p); float m = h.y;
  vec3 L = normalize(vec3(-0.55, 0.85, 0.55));
  float dif = max(dot(n, L), 0.0), sh = 1.0, k = 0.03;
  for (int i = 0; i < 18; i++) { float d = map(p + n * 0.012 + L * k).x; sh = min(sh, 9.0 * d / k); k += clamp(d, 0.03, 0.28); if (sh < 0.02 || k > 3.0) break; }
  sh = clamp(sh, 0.0, 1.0);
  float ao = 0.0; for (int i = 1; i <= 4; i++) { float d = float(i) * 0.06; ao += (d - map(p + n * d).x) / exp2(float(i)); } ao = clamp(1.0 - ao * 4.2, 0.0, 1.0);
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
  float q = clamp(v, 0.0, 0.999) * 3.0, f = floor(q); f += step(bayer(gl_FragCoord.xy), fract(q));
  vec3 c = f < 0.5 ? c0 : f < 1.5 ? c1 : f < 2.5 ? c2 : c3;
  if (dot(n, -rd) < 0.16 && own < 0.5) c = mix(c, c0, 0.7);
  c = mix(c * vec3(0.52, 0.52, 0.74), c, max(uDay, own));
  o = vec4(c, 1.0);
}`;
function solid(cv, style) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }), P = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(P, h); }
  gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n) => gl.getUniformLocation(P, n), l = Object.fromEntries(['uRes', 'uStyle', 'uSpin', 'uDay', 'uW', 'uPlay', 'uTime', 'uSway', 'uTurn', 'uPit', 'uB', 'uStar'].map((n) => [n, u(n)]));
  return (w, h, S) => { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(l.uRes, w, h); gl.uniform1f(l.uStyle, style); gl.uniform1f(l.uSpin, S.spin); gl.uniform1f(l.uDay, day); gl.uniform1f(l.uW, S.w); gl.uniform1f(l.uPlay, S.play); gl.uniform1f(l.uSway, S.sway); gl.uniform1f(l.uTurn, S.turn); gl.uniform1f(l.uTime, S.time); gl.uniform1f(l.uPit, [0.30, 0.16, 0.42, 0.52][style]); gl.uniform1fv(l.uB, S.b); gl.uniform3fv(l.uStar, S.col.map((x) => x / 255)); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

/* ── 排布与操作 ── */
const DEV = $$('.dev').map((el, i) => ({ el, i, cv: el.querySelector('canvas') })); DEV.forEach((d) => (d.draw = solid(d.cv, d.i)));
function layout() {
  const W = innerWidth, H = innerHeight - 70, nar = W < 760; if (nar && view === 'all') { view = '0'; }
  $$('[data-v]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.v === view); if (b.dataset.v === 'all') b.hidden = nar; });
  DEV.forEach((d) => {
    const all = view === 'all'; d.on = all || +view === d.i; d.el.hidden = !d.on; if (!d.on) return;
    const s = Math.floor(Math.min(all ? W / 4 - 4 : W - 16, H * (all ? 0.72 : 0.84)) / 4) * 4; d.s = s;
    const x = Math.round(((all ? W * (d.i + 0.5) / 4 : W / 2) - s / 2) / 4) * 4, y = Math.round((H / 2 - s / 2 - 8) / 4) * 4; Object.assign(d.el.style, { width: s + 'px', height: s + 'px', transform: `translate(${x}px,${y}px)` });
  });
}
addEventListener('resize', layout);
const toggle = () => { audio(); paused = !paused; $('play').setAttribute('aria-pressed', !paused); fx(held, paused ? 'star-close' : 'confirm', 0.7); };
DEV.forEach((d) => (d.el.onclick = toggle)); $('play').onclick = toggle;
$$('[data-v]').forEach((b) => (b.onclick = () => { view = b.dataset.v; layout(); }));
$$('[data-s]').forEach((b) => (b.onclick = () => { audio(); held = STARS[+b.dataset.s]; if (!paused) fx(held, 'confirm', 0.7); $$('[data-s]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
$('face').onclick = () => { dayT = 1 - dayT; root.dataset.face = dayT ? 'wake' : 'dream'; };

let last = performance.now(), gt = 40, spin = 0, play = 0, w = 0.2, col = [138, 178, 226];
const COL = { piano: [138, 178, 226], site: [186, 146, 222] };
layout();
function frame(now) {
  requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, 0.05); last = now; gt += dt; day += (dayT - day) * Math.min(1, dt * 4);
  play += ((paused ? 0 : 1) - play) * Math.min(1, dt * 6); if (!RM.matches) spin += dt * 0.9 * play; w += (held.w - w) * Math.min(1, dt * 5); col = col.map((x, i) => x + (COL[held.id][i] - x) * Math.min(1, dt * 5));
  mixAudio(); listen(dt);
  const b = new Float32Array(8); for (let i = 0; i < 8; i++) b[i] = avg(i * 3, i * 3 + 3);
  ground.draw({ time: gt, night: NIGHTS.home.flat(), quiet: QUIETS.home, pan: [0.2, 0.1], hot: [0, 0, 0], mouse: [-999, -999], day, coarse: 1, veil: 1, place: [0, 0, 0], gain: 0.9, glass: [], crystals: [] });
  const step = (x, k) => (RM.matches ? 0 : Math.floor(x / k) * k);
  for (const d of DEV) if (d.on) d.draw(d.s / 4, d.s / 4, { b, w, col, play, spin: step(spin, 0.13), turn: spin, time: RM.matches ? 0 : gt, sway: RM.matches ? 0 : Math.sin(gt * 0.4) * 0.12 });
  window.__s = { paused, held: held.id, ac: ac?.state, loud: avg(0, NB) };
}
requestAnimationFrame(frame);
