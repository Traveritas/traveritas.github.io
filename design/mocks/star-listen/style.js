/* 第三轮：装置自己的风格。三个小机器，造型与画法各不相同；共同的只有三轴星和一套低饱和偏暖的颜色。
   像素 = 实体模型画在与地面同大的 4px 格上，按 Bayer 抖动分色；白瓷 = 同一个光线步进，平滑着色；色块 = 2D 画布 */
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
uniform vec2 uRes; uniform float uStyle, uSpin, uDay, uW, uPlay, uTime, uSway; uniform float uB[8]; uniform vec3 uStar;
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

vec2 recorder(vec3 p){
  float body = bx(p, vec3(1.22, 0.76, 0.36), 0.13);
  body = max(body, -bx(p - vec3(0.42, 0.13, 0.42), vec3(0.62, 0.45, 0.26), 0.12));      // 放星的窗
  body = max(body, -(length((p - vec3(-0.68, 0.13, 0.50)) * vec3(1, 1, 1)) - 0.40));       // 喇叭的浅碗
  vec2 r = vec2(body, p.y < -0.44 ? 2.0 : 1.0);
  r = U(r, vec2(max(abs(b2(p.xy - vec2(0.0, 0.86), vec2(0.92, 0.36), 0.2)) - 0.055, abs(p.z + 0.12) - 0.08), 3.0)); // 提手
  for (int i = 0; i < 4; i++) { float dn = i == 1 ? uPlay * 0.07 : 0.0; r = U(r, vec2(bx(p - vec3(-0.12 + float(i) * 0.3, 0.80 - dn, 0.12), vec3(0.12, 0.10, 0.13), 0.035), i == 1 ? 5.0 : 4.0)); }
  r = U(r, vec2(cyl((p - vec3(-0.68, 0.78, 0.08)), 0.17, 0.09, 0.03), 3.0));                // 旋钮
  vec3 q = p - vec3(0.42, 0.13, 0.34); q.xy = R(uSpin) * q.xy; q.z /= 0.5; r = U(r, vec2(star(faceOn(q), 0.5) * 0.5, 7.0));
  return r;
}
vec2 gramophone(vec3 p){
  // 底座：一枚圆角的厚饼，正中一只浅盘
  vec2 q = vec2(b2(p.xz, vec2(1.0, 0.86), 0.44), abs(p.y) - 0.21) + 0.13;
  float base = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.13;
  base = max(base, -cyl(p - vec3(-0.16, 0.27, 0.10), 0.63, 0.13, 0.05));
  vec2 r = vec2(base, 11.0);
  r = U(r, vec2(cyl(p - vec3(0.0, -0.25, 0.0), 0.66, 0.07, 0.03), 13.0));
  vec3 s = p - vec3(-0.16, 0.265, 0.10); s.xz = R(uSpin) * s.xz; s.y /= 0.34; r = U(r, vec2(star(faceOn(vec3(s.x, -s.z, s.y)), 0.60) * 0.34, 7.0));
  // 颈与花：六瓣，响的时候张开
  vec3 A = vec3(0.74, 0.16, -0.50), B = vec3(0.80, 0.80, -0.56), C = vec3(0.56, 1.10, -0.44);
  float neck = smin(cap(p, A, B, 0.055), cap(p, B, C, 0.06), 0.16);
  neck = smin(neck, length((p - A - vec3(0, 0.06, 0)) * vec3(1, 1.4, 1)) - 0.14, 0.12);
  r = U(r, vec2(neck, 12.0));
  r = U(r, vec2(min(cap(p, vec3(0.72, 0.40, 0.56), vec3(0.34, 0.40, 0.36), 0.026), length(p - vec3(0.72, 0.33, 0.56)) - 0.10), 15.0));
  float far = length(p - vec3(0.33, 1.28, -0.16)) - 1.12; if (far > 0.15) return U(r, vec2(far, 12.0));
  vec3 ax = normalize(vec3(-0.50, 0.42, 0.62)), ux = normalize(cross(vec3(0, 1, 0), ax)), uy = cross(ax, ux);
  vec3 h = vec3(dot(p - C, ux), dot(p - C, uy), dot(p - C, ax));
  float lo = (uB[0] + uB[1] + uB[2] + uB[3]) * 0.25, th = atan(h.y, h.x), pe = abs(cos(th * 3.0)), len = 0.60 + 0.30 * pow(pe, 0.7), t = clamp(h.z / 0.9, 0.0, 1.0);
  float open = 0.60 + 0.26 * lo, rr = 0.06 + open * pow(t, 1.9) * 1.05 + 0.05 * t * (1.0 - pe);
  float bell = (abs(length(h.xy) - rr) - 0.017 - 0.02 * (1.0 - t)) * 0.52;
  bell = max(bell, max(-h.z, (h.z - len) * 0.6));
  r = U(r, vec2(bell, length(h.xy) < rr ? 14.0 : 12.0));
  r = U(r, vec2(length(h - vec3(0, 0, 0.30)) - 0.055 - 0.02 * lo, 15.0));                      // 花心
  return r;
}
vec2 map(vec3 p){ return uStyle < 0.5 ? recorder(p) : gramophone(p); }
vec3 nrm(vec3 p){ vec2 e = vec2(0.0015, -0.0015); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
vec3 h3(int x){ return vec3(float((x >> 16) & 255), float((x >> 8) & 255), float(x & 255)) / 255.0; }

void main(){
  bool px = uStyle < 0.5;
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * (px ? 3.0 : 3.35);
  uv += px ? vec2(0.0, 0.14) : vec2(0.02, 0.62);
  float pit = px ? 0.30 : 0.62, yaw = (px ? 0.42 : -0.36) + uSway;
  vec3 ro = vec3(uv, 5.0), rd = vec3(0, 0, -1);
  ro.yz = R(pit) * ro.yz; rd.yz = R(pit) * rd.yz; ro.xz = R(yaw) * ro.xz; rd.xz = R(yaw) * rd.xz;
  float t = 1.5, mn = 9.0; vec2 h; bool hit = false;
  for (int i = 0; i < 110; i++) { h = map(ro + rd * t); mn = min(mn, h.x); if (h.x < 0.0012) { hit = true; break; } t += h.x * 0.82; if (t > 9.0) break; }
  float pw = (px ? 3.0 : 3.35) / uRes.y;
  if (!hit) {
    if (px && mn < pw * 0.75) { o = vec4(mix(h3(0x14122a), h3(0x3b3553), uDay), 1.0); return; }
    float a = px ? 0.0 : 1.0 - smoothstep(0.0, pw * 1.1, mn);
    if (a < 0.01) { o = vec4(0); return; }
    o = vec4(mix(vec3(0.42, 0.40, 0.56), vec3(0.86, 0.83, 0.87), uDay) * a, a); return;
  }
  vec3 p = ro + rd * t, n = nrm(p); float m = h.y;
  vec3 L = normalize(vec3(-0.55, 0.85, 0.55));
  float dif = max(dot(n, L), 0.0), sh = 1.0, k = 0.03;
  for (int i = 0; i < 18; i++) { float d = map(p + n * 0.012 + L * k).x; sh = min(sh, 9.0 * d / k); k += clamp(d, 0.03, 0.28); if (sh < 0.02 || k > 3.0) break; }
  sh = clamp(sh, 0.0, 1.0);
  float ao = 0.0; for (int i = 1; i <= 4; i++) { float d = float(i) * 0.06; ao += (d - map(p + n * d).x) / exp2(float(i)); } ao = clamp(1.0 - ao * 4.2, 0.0, 1.0);
  if (!px) ao = 0.3 + 0.7 * ao;
  float lum = (uB[1] + uB[3] + uB[5]) / 3.0;

  if (px) {
    // 每种料四档颜色，档与档之间用抖动过渡
    vec3 c0, c1, c2, c3; float v = 0.16 + 0.70 * dif * sh + 0.20 * ao;
    if (m < 1.5)      { c0 = h3(0x6b5f80); c1 = h3(0xa597ae); c2 = h3(0xd9cdd3); c3 = h3(0xf4ece6); }
    else if (m < 2.5) { c0 = h3(0x4a3c5e); c1 = h3(0x78607f); c2 = h3(0xa98799); c3 = h3(0xcfaab0); }
    else if (m < 3.5) { c0 = h3(0x2c2844); c1 = h3(0x4b4666); c2 = h3(0x756f92); c3 = h3(0xa9a4c0); }
    else if (m < 4.5) { c0 = h3(0x5a5478); c1 = h3(0x8f89a8); c2 = h3(0xc4bdd0); c3 = h3(0xefe8ea); }
    else if (m < 5.5) { c0 = h3(0x8a4a58); c1 = h3(0xbc6f70); c2 = h3(0xdf9d8c); c3 = h3(0xf6cdb4); }
    else { c0 = uStar * 0.34; c1 = uStar * 0.66; c2 = uStar; c3 = mix(uStar, vec3(1), 0.7); v += 0.10 + lum * 0.35; }
    if (m < 1.5 && p.z < 0.30 && p.z > 0.0 && b2(p.xy - vec2(0.42, 0.13), vec2(0.62, 0.45), 0.12) < 0.0) { // 窗底
      c0 = h3(0x1b1a33); c1 = h3(0x2b2a4c); c2 = h3(0x46446e); c3 = h3(0x6d6a98); v = 0.12 + 0.5 * exp(-length(p.xy - vec2(0.42, 0.13)) * 2.6) * (0.4 + lum * 1.6); }
    vec2 g = p.xy - vec2(-0.68, 0.13); float gl = length(g);
    if (m < 1.5 && gl < 0.385 && p.z > 0.0) { c0 = h3(0x2c2844); c1 = h3(0x4b4666); c2 = h3(0x8a6f90); c3 = h3(0xdf9d8c); int ri = int(gl / 0.385 * 4.0); v = 0.10 + 0.95 * uB[ri * 2] * step(0.35, fract(gl / 0.385 * 4.0)); }
    if (m > 1.5 && m < 2.5 && p.z > 0.34 && abs(p.y + 0.60) < 0.045 && abs(p.x) < 0.98) { // 一排小灯
      float f = (p.x + 0.98) / 1.96 * 14.0; if (fract(f) > 0.28) { c0 = h3(0x382f50); c1 = c0; c2 = h3(0xdf9d8c); c3 = h3(0xffe3c2); v = floor(f) < lum * 15.0 ? 1.0 : 0.0; } else v = 0.12; }
    float q = clamp(v, 0.0, 0.999) * 3.0, f = floor(q), b = step(bayer(gl_FragCoord.xy), fract(q)); f += b;
    vec3 c = f < 0.5 ? c0 : f < 1.5 ? c1 : f < 2.5 ? c2 : c3;
    if (n.z > -2.0 && dot(n, -rd) < 0.16 && m < 6.5) c = mix(c, c0, 0.7);
    if (m < 6.5) c = mix(c * vec3(0.52, 0.52, 0.74), c, max(uDay, m > 1.5 && m < 2.5 && v > 0.95 ? 1.0 : 0.0));
    o = vec4(c, 1.0); return;
  }
  // 白瓷：暖光、冷影，薄处透一点光
  vec3 alb = m < 11.5 ? vec3(0.93, 0.905, 0.90) : m < 12.5 ? vec3(0.94, 0.90, 0.905) : m < 13.5 ? vec3(0.50, 0.46, 0.60) : m < 14.5 ? vec3(0.92, 0.72, 0.72) : vec3(0.80, 0.62, 0.46);
  if (m < 7.5) alb = mix(uStar, vec3(1), 0.12);
  if (m > 13.5 && m < 14.5) { vec3 C = vec3(0.56, 1.10, -0.44); float d = length(p - C); alb = mix(vec3(0.80, 0.50, 0.58), vec3(0.97, 0.90, 0.88), smoothstep(0.15, 0.95, d)); }
  if (m > 10.5 && m < 11.5 && length(p.xz - vec2(-0.16, 0.10)) < 0.62 && p.y > 0.0) { float r = length(p.xz - vec2(-0.16, 0.10)); alb = mix(vec3(0.60, 0.54, 0.68), vec3(0.72, 0.66, 0.76), step(0.5, fract(r * 13.0))); alb += uStar * 0.35 * lum * exp(-r * 2.0); }
  vec3 sun = mix(vec3(0.50, 0.46, 0.72), vec3(1.0, 0.93, 0.86), uDay), sky = mix(vec3(0.20, 0.21, 0.40), vec3(0.62, 0.64, 0.80), uDay);
  float wrap = clamp(dot(n, L) * 0.6 + 0.4, 0.0, 1.0);
  vec3 c = alb * (sun * mix(wrap * 0.35, dif, 0.65) * mix(0.25, 1.0, sh) * 0.72 + sky * (0.5 + 0.5 * n.y) * ao * 0.62 + sky * 0.16 * ao);
  c += alb * vec3(0.95, 0.55, 0.50) * pow(1.0 - max(dot(n, -rd), 0.0), 3.0) * 0.12 * ao;
  c += sun * pow(max(dot(n, normalize(L - rd)), 0.0), 34.0) * 0.16 * sh;
  if (m < 7.5) c += uStar * (0.10 + 0.55 * lum) * mix(1.0, 0.5, uDay);
  if (m > 13.5 && m < 14.5) c += vec3(0.95, 0.60, 0.50) * lum * mix(0.34, 0.12, uDay);
  o = vec4(min(c, vec3(1)), 1.0);
}`;
function solid(cv, style) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }), P = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(P, h); }
  gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n) => gl.getUniformLocation(P, n), l = Object.fromEntries(['uRes', 'uStyle', 'uSpin', 'uDay', 'uW', 'uPlay', 'uTime', 'uSway', 'uB', 'uStar'].map((n) => [n, u(n)]));
  return (w, h, S) => { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(l.uRes, w, h); gl.uniform1f(l.uStyle, style); gl.uniform1f(l.uSpin, S.spin); gl.uniform1f(l.uDay, day); gl.uniform1f(l.uW, S.w); gl.uniform1f(l.uPlay, S.play); gl.uniform1f(l.uSway, S.sway); gl.uniform1fv(l.uB, S.b); gl.uniform3fv(l.uStar, S.col.map((x) => x / 255)); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

/* ── 色块 ── */
function flatOne(cv) {
  const g = cv.getContext('2d');
  return (w, h, S) => {
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const k = h / 400; g.setTransform(k, 0, 0, k, w / 2, 0); g.clearRect(-w, 0, 2 * w, 420);
    const N = (a, b) => `rgb(${a.map((x, i) => Math.round(lerp(b[i], x, day)))})`;
    const ivory = N([242, 234, 224], [206, 197, 214]), plum = N([112, 88, 122], [92, 74, 118]), navy = N([44, 42, 78], [27, 26, 54]), pink = N([222, 164, 160], [198, 138, 148]), butter = N([238, 212, 160], [222, 192, 146]), lilac = N([168, 160, 204], [128, 120, 176]), st = (m) => `rgb(${S.col.map((x) => Math.round(clamp(x * m, 0, 255)))})`;
    const fill = (c, f) => { g.fillStyle = c; g.beginPath(); f(); g.fill(); };
    // 14° 的硬影
    g.save(); g.globalAlpha = lerp(0.5, 0.2, day); fill(navy, () => { g.moveTo(104, 150); g.lineTo(138, 158.5); g.lineTo(138, 364.5); g.lineTo(-70, 364.5); g.lineTo(-104, 356); g.lineTo(104, 356); }); g.restore();
    // 头顶的扇：七片，一片一个音区
    const cols = [plum, pink, butter, ivory, lilac, pink, plum];
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 7) * Math.PI, r = 62 + 58 * S.b[i]; fill(cols[i], () => { g.moveTo(0, 150); g.arc(0, 150, r, a, a + Math.PI / 7 + 0.004); g.closePath(); }); }
    fill(navy, () => g.arc(0, 150, 26, Math.PI, 0));
    // 机身
    fill(ivory, () => g.rect(-104, 150, 208, 206)); fill(pink, () => g.rect(-104, 150, 34, 206)); fill(plum, () => g.rect(-104, 314, 208, 42)); fill(navy, () => { g.rect(-84, 356, 30, 14); g.rect(54, 356, 30, 14); });
    // 圆盘：两道粗弧绕着星走
    const cx = 17, cy = 232; fill(navy, () => g.arc(cx, cy, 74, 0, 7));
    g.lineWidth = 9; [[67, butter, 1, 1.5], [55, lilac, -0.6, 2.4]].forEach(([r, c, v, l]) => { g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, r, S.spin * v, S.spin * v + l); g.stroke(); });
    for (let i = 0; i < 6; i++) { const a = i * 60 * D - Math.PI / 2 + S.spin * 0.35, iw = 47 * (S.w * 0.62 + 0.09), p = (t, r) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; for (const s of [-1, 1]) fill(st(s < 0 ? 1.08 : 0.72), () => { g.moveTo(cx, cy); g.lineTo(...p(a, 47)); g.lineTo(...p(a + s * 30 * D, iw)); g.closePath(); }); }
    // 三个键：圆、三角、方
    const y = 335; fill(butter, () => g.arc(-44, y, 11, 0, 7)); fill(S.play > 0.5 ? butter : ivory, () => { g.moveTo(7, y - 12); g.lineTo(29, y); g.lineTo(7, y + 12); g.closePath(); }); fill(pink, () => g.rect(66, y - 10, 20, 20));
    for (let i = 0; i < 5; i++) fill(plum, () => g.rect(-96, 170 + i * 26, 18, 5 + 13 * S.b[i + 2]));
  };
}

/* ── 排布与操作 ── */
const DEV = $$('.dev').map((el, i) => ({ el, i, cv: el.querySelector('canvas') })); DEV.forEach((d) => (d.draw = d.i === 2 ? flatOne(d.cv) : solid(d.cv, d.i)));
function layout() {
  const W = innerWidth, H = innerHeight - 70, nar = W < 760; if (nar && view === 'all') { view = '0'; }
  $$('[data-v]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.v === view); if (b.dataset.v === 'all') b.hidden = nar; });
  DEV.forEach((d) => {
    const all = view === 'all'; d.on = all || +view === d.i; d.el.hidden = !d.on; if (!d.on) return;
    const s = Math.floor(Math.min(all ? W / 3 - 12 : W - 16, H * (all ? 0.72 : 0.84)) / 4) * 4; d.s = s;
    const x = Math.round(((all ? W * (d.i + 0.5) / 3 : W / 2) - s / 2) / 4) * 4, y = Math.round((H / 2 - s / 2 - 8) / 4) * 4; Object.assign(d.el.style, { width: s + 'px', height: s + 'px', transform: `translate(${x}px,${y}px)` });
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
  const dpr = Math.min(devicePixelRatio || 1, 2);
  for (const d of DEV) if (d.on) { const q = d.i === 0 ? d.s / 4 : Math.round(d.s * (d.i === 1 ? Math.min(dpr, 1.5) : dpr)); d.draw(q, q, { b, w, col, play, spin: d.i === 0 && !RM.matches ? Math.floor(spin / 0.13) * 0.13 : spin, sway: RM.matches ? 0 : Math.sin(gt * 0.4) * 0.05 }); }
  window.__s = { paused, held: held.id, ac: ac?.state, loud: avg(0, NB) };
}
requestAnimationFrame(frame);
