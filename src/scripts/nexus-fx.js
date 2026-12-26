/* 去 NEXUS 的那一种 · 地面躺下来：镜头从正上方俯看这一页的地面，压低、落到地上，流光起伏成丘，露出地平线；圆环立在前面。不用任何图片。
   世界坐标：1 = 一屏高，x 向右、y 向前（＝页面上的「上」）、z 向上；俯看时和页面逐格重合。
   流光用 ground.js 的同一条式子、同一个 time / pan，所以丘上的纹路就是这一页往外延伸的部分。
   先按「格」画进一张小图（一格一个像素），再最近邻放大。全部是 (e, x, h) 的函数，能原样倒放。
   和 exit-fx.js 一样紧跟在 ground.draw() 之后调用。原型与取舍：design/mocks/exit-nexus/ */
const VS = `#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uG; uniform vec2 uN, uPan; uniform float uE, uX, uH, uT, uDay, uRs; uniform vec3 uP[16];
out vec4 o;
const float F = .866, D = 3.;                          // 焦距（竖直 60°）、环离镜头多远
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
const mat2 R2 = mat2(.8,-.6,.6,.8);
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vn(p); p = R2 * p * 2.03 + 11.7; a *= .5; } return s; }
float flow(vec2 w){ vec2 uv = (w + uPan) * .9; float t = uT;
  vec2 q = vec2(fbm(uv + vec2(0., t*.05)), fbm(uv + vec2(5.2,1.3) - t*.04));
  vec2 r = vec2(fbm(uv + 2.*q + vec2(1.7,9.2) + t*.03), fbm(uv + 2.*q + vec2(8.3,2.8) - t*.025));
  return clamp((fbm(uv + 1.9*r) - .26) / .40, 0., 1.); }
float S;                                               // 0 俯看 → 1 落地
float hgt(vec2 w){ vec2 p = (w + uPan) * .62 + 3.1; float n = .62 * vn(p) + .28 * vn(R2 * p * 2.03 + 11.7) + .07 * vn(p * 4.3 + 5.) + .012 * sin((w.y + uPan.y) * 34. + 7. * vn((w + uPan) * 2.2) + w.x * 9.);
  return S * (n - .34) * mix(.16, 1.15, smoothstep(.25, 2.6, abs(w.x))); }
float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
vec3 snap(vec3 c){ float b = 9.; vec3 r = c; for (int i = 0; i < 16; i++){ vec3 d = c - uP[i]; float k = dot(d, d); if (k < b) { b = k; r = uP[i]; } } return r; }
vec3 dn(int a, int b){ return mix(uP[a], uP[b], uDay); } // 夜, 昼
vec3 sky(vec3 d, vec2 cell){ float y = max(d.z, 0.);
  vec3 c = mix(dn(10, 7), dn(9, 11), smoothstep(0., mix(.03, .07, uDay), y));
  c = mix(c, dn(3, 13), smoothstep(mix(.02, .05, uDay), mix(.13, .30, uDay), y)); c = mix(c, dn(2, 13), smoothstep(.10, .26, y)); c = mix(c, dn(1, 5), smoothstep(.26, .62, y)); c = mix(c, dn(0, 4), smoothstep(.6, 1.1, y));
  // 高处几道很长的薄云，和地面是同一种流
  vec2 q = d.xy / (y + .16); float b = fbm(vec2(q.x * .38 + uT * .012, q.y * 1.15 - uH * .02) + 2. * vn(q * .5 + 4.));
  c = mix(c, mix(dn(4, 7), dn(9, 11), smoothstep(.1, .35, y)), smoothstep(.50, .74, b) * smoothstep(.02, .16, y) * mix(.42, .75, uDay));
  if (uDay < .5) { vec2 g = vec2(atan(d.x, d.y), y) * 64.; vec2 i = floor(g); float s = h12(i + 7.); vec2 at = vec2(h12(i + 1.3), h12(i + 5.1)); float r = length((fract(g) - .15 - at * .7));
    if (s > .93) c = mix(c, s > .985 ? uP[14] : uP[7], step(r, .16 + .16 * step(.97, s)) * smoothstep(.06, .2, y) * (.55 + .45 * sin(uH * (1. + s * 2.) + s * 900.))); }
  return c; }
void main(){
  vec2 cell = floor(gl_FragCoord.xy), sc = (cell + .5 - .5 * uN) / uN.y; float b = bay(cell);
  float g = 1. - exp(-uH * 1.5), e = uE * uE * (3. - 2. * uE); S = e * (.86 + .14 * g);
  // 镜头：俯看 → 抬头。先抬头再落地，落得比抬得慢一点
  float pit = mix(-1.5707963, .115, 1. - pow(1. - S, 1.35)), go = pow(uX, 1.9) * (D + .5);
  float fwd = S * uH * .10 + go, low = pow(S, 1.6);
  vec3 ro = vec3(0., -.35 * S + fwd, 0.); ro.z = mix(F, .25 + hgt(ro.xy), low);
  vec3 fw = vec3(0., cos(pit), sin(pit)), upv = vec3(0., -sin(pit), cos(pit)), rd = normalize(fw * F + vec3(1,0,0) * sc.x + upv * sc.y);
  // 环：立在前方，圆心落在画面 47% 高处
  float R = uRs * D / F, ty = (.03 + F * tan(.115)) / (F - .03 * tan(.115)); vec3 rc = vec3(0., ro.y - go + D, 0.); rc.z = .25 + hgt(vec2(0., ro.y - go)) + D * ty - (1. - S) * 1.6;
  // 地形
  float t = -1., pt = 0., ph = 1.; if (rd.z < .28) { float top = .72 * S, s = ro.z > top ? max(.04, (ro.z - top) / -min(rd.z, -.0001)) : .04; pt = s; for (int i = 0; i < 52; i++){ vec3 p = ro + rd * s; if (p.z > top + .01 && rd.z > 0.) break; float k = p.z - hgt(p.xy); if (k < 0.) { t = mix(pt, s, ph / (ph - k)); break; } pt = s; ph = k; s += max(k * .7, .012 + s * .026); if (s > 20.) break; } }
  float far = t < 0. ? 1. : 1. - exp(-pow(t / 7.5, 1.6)); vec3 col = vec3(0.);
  // 从这一页的颜色转成那边的颜色：一格格翻。还没翻的格子只取这一页，不算那边
  bool keep = t > 0. && clamp((S * 2.6 - .25 - 1.15 * exp(-t * .55) - .22 * vn(cell * .035)) * 2.2, 0., 1.) < b;
  if (t < 0.) col = sky(rd, cell);
  else if (!keep) { vec3 p = ro + rd * t; float ep = .012 + t * .006, h0 = hgt(p.xy); vec3 n = normalize(vec3(h0 - hgt(p.xy + vec2(ep,0)), h0 - hgt(p.xy + vec2(0,ep)), ep));
    vec3 L = normalize(vec3(-.13, .80, .60)); float df = clamp(dot(n, L) * 1.9 - .52, 0., 1.), sh = 1.;
    if (t < 9.) for (int i = 1; i < 6; i++){ float s = .05 * exp2(float(i) * .8); vec3 q = p + L * s; sh = min(sh, 1. + (q.z - hgt(q.xy) - .004) * 9. / s * .5); } df *= clamp(sh, 0., 1.);
    float v = far < .97 ? flow(p.xy) : .5;
    // 环的影子：长长地投到脚下；穿过环照进来的那一片更亮
    float k = (rc.y - p.y) / L.y, rg = 0.; if (k > 0.) { vec3 q = p + L * k - rc; float z = length(q.xz) / R, soft = .02 + k * .012; rg = 1. - smoothstep(1., 1. + soft * 2., z);
      df *= 1. - .85 * (1. - smoothstep(.052, .052 + soft, abs(z - 1.))) * smoothstep(9., 2., k); }
    // 风：很长的亮纹贴着地面流过
    vec2 wd = p.xy + uPan; float wi = smoothstep(.74, .95, vn(vec2(dot(wd, vec2(.97,-.24)) * 1.1 - uT * .45, dot(wd, vec2(.24,.97)) * 15.))) * smoothstep(.35, .7, vn(wd * .7 - uT * .06));
    // 流光的明暗决定是粉还是紫，受光决定深浅
    vec3 lil = mix(dn(1, 4), dn(3, 5), smoothstep(.0, .55, df)), ros = mix(mix(uP[2], uP[8], .55), uP[10], uDay); ros = mix(ros, dn(9, 11), smoothstep(.0, .5, df));
    col = mix(lil, ros, smoothstep(mix(.50, .34, uDay), mix(.80, .62, uDay), v)); col = mix(col, dn(4, 7), smoothstep(.45, 1., df) * (.25 + .35 * smoothstep(.55, .95, v) + .35 * rg)); col = mix(col, dn(12, 7), wi * (.3 + .5 * df) * exp(-t * .22));
    // 一圈圈从环脚下淌过地面的光
    float rr = length(p.xy - rc.xy), w = rr - mod(uH * .55, 5.) - .2; col = mix(col, dn(13, 7), .55 * exp(-w * w * 90.) * smoothstep(4.6, .6, rr) * smoothstep(.9, 1., uE));
    col = mix(col, mix(dn(10, 7), dn(3, 11), mix(.7, .35, uDay)), far);
  }
  // 环本身，和环里漏出来的光
  float rp = (rc.y - ro.y) / rd.y, r = 9.; if (rd.y > .001 && rp > 0.) { vec3 p = ro + rd * rp; vec2 q = p.xz - rc.xz; r = length(q) / R; bool front = t < 0. || rp < t; float th = .052;
    if (front && S > .3) { col += (1. - smoothstep(.0, 1., r)) * mix(.05, .10, uDay); col = mix(col, dn(9, 7), exp(-max(r - 1., 0.) * 5.) * .35 * step(1., r));
      float a = (r - 1.) / th; if (abs(a) < 1.) { float sd = dot(normalize(vec2(q.x, q.y)) * a, normalize(vec2(-.8, .6))) + .35 * sqrt(1. - a * a); col = mix(dn(12, 4), dn(6, 7), smoothstep(-.35, .55, sd)); } } }
  if (keep) { vec2 u = (ro + rd * t).xy / vec2(uN.x / uN.y, 1.) + .5; u = 1. - abs(1. - mod(u, 2.)); col = textureLod(uG, u, 2.4).rgb; } // 这一页原来的样子
  else col = snap(clamp(col + (b - .5) * mix(.10, .085, uDay), 0., 1.));
  float wv = clamp((pow(uX, 1.7) * 2.6 - r * .62) * 2.4, 0., 1.); wv = wv > .97 ? 1. : clamp(floor(wv * 8. + b - .1) / 8., 0., 1.);
  col = mix(col, vec3(1.), wv * step(.0001, uX)); o = vec4(mix(col, vec3(1.), smoothstep(.80, .98, uX)), 1.); }`;
const UP = `#version 300 es
precision highp float; uniform sampler2D uG, uS; uniform float uC, uK; uniform vec2 uR; out vec4 o;
void main(){ ivec2 c = ivec2(floor(gl_FragCoord.xy / uC)); o = vec4(mix(texture(uG, gl_FragCoord.xy / uR).rgb, texelFetch(uS, c, 0).rgb, uK), 1.); }`;

/* NEXUS 的 16 色 */
const PAL = ['1d1a2b', '3a3350', '5c5378', '82799e', 'a8a1bf', 'cdc8db', 'ece9f2', 'fbf9f7', '6e4f66', 'a8798c', 'd9aab5', 'f3d6d6', '8fa3c7', 'c3d1e6', 'ead7a0', '86b5a5'].flatMap((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

export function createNexusFx(cv) {
  const gl = cv.getContext('webgl2');
  if (!gl) throw new Error('webgl2');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const makeSh = (t, s) => {
    const x = gl.createShader(t);
    gl.shaderSource(x, s);
    gl.compileShader(x);
    return x;
  };
  const startProg = (fsSrc) => {
    const vs = makeSh(gl.VERTEX_SHADER, VS);
    const fs = makeSh(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aP');
    gl.linkProgram(p);
    return { p, vs, fs, ready: false, u: null };
  };
  const A = startProg(FS), B = startProg(UP);
  const items = [A, B];
  const finalizeItem = (it) => {
    if (it.ready) return;
    if (!gl.getProgramParameter(it.p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(it.p) || gl.getShaderInfoLog(it.fs) || gl.getShaderInfoLog(it.vs) || 'nexus link');
    }
    if (it.vs) { gl.deleteShader(it.vs); it.vs = null; }
    if (it.fs) { gl.deleteShader(it.fs); it.fs = null; }
    it.u = new Proxy({}, { get: (o, n) => (o[n] ??= gl.getUniformLocation(it.p, n)) });
    it.ready = true;
  };
  const buf = gl.createBuffer(), page = gl.createTexture(), small = gl.createTexture(), fbo = gl.createFramebuffer(); let W = 0, H = 0, w = 0, h = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const alloc = (t, f, W, H) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const rs = () => Math.min(0.258, (0.41 * cv.width) / cv.height); // 环在屏上的半径（占屏高）；site.css 的 --ring 是同一个数
  return {
    poll() {
      let done = 0;
      let stepped = false;
      for (const it of items) {
        if (it.ready) { done++; continue; }
        if (parallel) {
          if (gl.getProgramParameter(it.p, parallel.COMPLETION_STATUS_KHR)) {
            finalizeItem(it);
            done++;
          }
        } else if (!stepped) {
          finalizeItem(it);
          stepped = true;
          done++;
        }
      }
      return done;
    },
    isReady() {
      return A.ready && B.ready;
    },
    draw(s) {
      if (!A.ready) finalizeItem(A);
      if (!B.ready) finalizeItem(B);
      const c = Math.max(1, Math.round(4 * s.dpr)); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (W !== cv.width || H !== cv.height) { W = cv.width; H = cv.height; w = Math.ceil(W / c); h = Math.ceil(H / c); alloc(small, gl.NEAREST, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, page); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, W, H, 0, gl.RGB, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      gl.bindTexture(gl.TEXTURE_2D, page); if (s.copy ?? true) { gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); gl.generateMipmap(gl.TEXTURE_2D); } // copy：这一帧地面重画过才拷；没重画就用上一张
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      let { p, u } = A; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h);
      gl.uniform1i(u.uG, 0); gl.uniform2f(u.uN, W / c, H / c); gl.uniform2f(u.uPan, s.pan[0], s.pan[1]); for (const [n, x] of [['uE', s.e], ['uX', s.x], ['uH', s.h], ['uT', s.time], ['uDay', s.day], ['uRs', rs()]]) gl.uniform1f(u[n], x); gl.uniform3fv(u['uP[0]'], PAL); gl.drawArrays(gl.TRIANGLES, 0, 3);
      ({ p, u } = B); gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, small);
      gl.uniform1i(u.uG, 0); gl.uniform1i(u.uS, 1); gl.uniform1f(u.uC, c); gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uK, (s.k ?? 1) * Math.min(1, s.e * 14)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    },
  };
}
