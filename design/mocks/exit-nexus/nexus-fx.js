/* 去 NEXUS 的那一种：当前页的地面从点下的地方起一块块变粗、翻过去，翻完的每一块是 NEXUS 里的一格，再一块块变细，成了那边的风景。
   和 exit-fx.js 同一个约定：(e, x, h) 的函数，能原样倒放；紧跟在 ground.draw() 之后调用。
   素材是 NEXUS 的原生像素（一格一个像素、16 色），昼夜各一张，横竖各一套；ring = 大圆环的圆心与半径（格） */
const VS = `#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uG, uI; uniform vec2 uR, uO, uN, uRing; uniform float uD, uE, uX, uH, uDay, uK, uC, uRr; uniform vec3 uP[16];
out vec4 o;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
vec3 G(vec2 p){ vec2 u = p / uR; u = 1. - abs(1. - mod(u, 2.)); return texture(uG, vec2(u.x, 1. - u.y)).rgb; }
vec3 snap(vec3 c){ float b = 9.; vec3 r = c; for (int i = 0; i < 16; i++){ vec3 d = c - uP[i]; float k = dot(d, d); if (k < b) { b = k; r = uP[i]; } } return r; }
vec3 I(vec2 cell, float lod){ return textureLod(uI, clamp(cell, vec2(.5), uN - .5) / uN, lod).rgb; }
vec3 scene(vec2 f){
  vec2 C = uR * vec2(.5, .47); float z = exp(pow(uX, 1.5) * 2.7), c = uC * z;
  vec2 g = (f - C) / c + uRing;                       // 素材里的格
  vec2 B = floor(g / 16.), bc = (B * 16. + 8. - uRing) * c + C;
  float far = max(max(length(uO), length(uR - uO)), max(length(vec2(uO.x, uR.y - uO.y)), length(vec2(uR.x - uO.x, uO.y))));
  float W = .62, l = clamp((uE * (1.14 + W) - length(bc - uO) / far - h21(B) * .14) / W, 0., 1.);
  float k = floor(l * 10.); if (l <= 0.) return G(f);
  float lv = k < 5. ? k : max(9. - k, 0.), s = exp2(lv);    // 1 2 4 8 16 | 16 8 4 2 1
  vec2 cell = (floor(g / s) + .5) * s; vec3 lite = mix(vec3(.66,.63,.75), vec3(.984,.976,.969), uDay), col;
  float flip = exp(-abs(l - .5) * 13.);
  if (k < 5.) { col = G((cell - uRing) * c + C); return mix(col, lite, flip * (.35 + .5 * h21(floor(g / s) + 3.))); }
  col = I(cell, lv); if (lv > 0.) col = snap(col);
  vec2 q = (cell - uRing) / uRr; float r = length(q), b = bay(floor(g)), on = smoothstep(.93, 1., uE), up = 0.;
  // 停着时：光从环里一圈圈漫出来，环里面亮一点；夜里的星一闪一闪
  float w = r - mod(uH * .36, 4.2) - .9; up += mix(.10, .12, uDay) * exp(-w * w * 110.) * on * smoothstep(3.6, 1., r);
  up += (1. - smoothstep(.86, .93, r)) * mix(.05, .10, uDay) * (.8 + .2 * sin(uH * .9)) * on;
  if (up > .004) col = max(col, snap(col + up + (b - .5) * .16 * min(1., up * 14.)));
  if (uDay < .5 && cell.y < uRing.y && dot(I(cell, 0.), vec3(.333)) > .86) { float tw = sin(uH * (1.2 + 2. * h21(floor(cell / 3.))) + 40. * h21(floor(cell / 3.) + 9.)); if (tw < -.35) col = uP[4]; }
  col = mix(col, lite, flip * (.35 + .5 * h21(floor(g / s) + 3.)));
  // 前往：往环里走，光从环心涌出来
  float wv = clamp((pow(uX, 1.7) * 2.3 - r * .62) * 2.4, 0., 1.); wv = wv > .97 ? 1. : clamp(floor(wv * 8. + b - .1) / 8., 0., 1.);
  col = mix(col, vec3(1.), wv);
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}
void main(){ vec2 f = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y); o = vec4(mix(G(f), scene(f), uK), 1.); }`;
export const PAL = ['1d1a2b', '3a3350', '5c5378', '82799e', 'a8a1bf', 'cdc8db', 'ece9f2', 'fbf9f7', '6e4f66', 'a8798c', 'd9aab5', 'f3d6d6', '8fa3c7', 'c3d1e6', 'ead7a0', '86b5a5'].flatMap((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

/** views: { wide, tall }，各 { w, h, ring: [x, y, r], day, night }（day / night 是图片地址） */
export function createNexus(cv, views) {
  const gl = cv.getContext('webgl2');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = new Proxy({}, { get: (o, n) => (o[n] ??= gl.getUniformLocation(p, n)) });
  const buf = gl.createBuffer(), tex = gl.createTexture(); let W = 0, H = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const wrap = (min, mag) => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const pics = {}, load = (key, src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); wrap(gl.NEAREST_MIPMAP_NEAREST, gl.NEAREST); gl.bindTexture(gl.TEXTURE_2D, null); pics[key] = t; ok(); }; im.onerror = no; im.src = src; });
  const loaded = Promise.all(Object.entries(views).flatMap(([k, v]) => [load(k + 1, v.day), load(k + 0, v.night)]));
  /** 横屏用横的、竖屏用竖的；一格取整数个设备像素，刚好盖满、环心落在画面正中偏上 */
  const fit = (W, H) => { const v = W / H < 0.8 ? 'tall' : 'wide', a = views[v], [x, y, r] = a.ring; return { v, a, c: Math.ceil(Math.max(W / 2 / Math.min(x, a.w - x), (H * 0.47) / y, (H * 0.53) / (a.h - y)) - 0.02), r }; };
  const draw = (s) => {
    const w = cv.width, h = cv.height, { v, a, c, r } = fit(w, h), pic = pics[v + (s.day > 0.5 ? 1 : 0)]; if (!pic) return false;
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (W !== w || H !== h) { W = w; H = h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, W, H, 0, gl.RGB, gl.UNSIGNED_BYTE, null); wrap(gl.LINEAR, gl.LINEAR); }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pic);
    gl.viewport(0, 0, W, H); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(u.uG, 0); gl.uniform1i(u.uI, 1); gl.uniform2f(u.uR, W, H); gl.uniform2f(u.uO, s.o[0] * s.dpr, s.o[1] * s.dpr); gl.uniform2f(u.uN, a.w, a.h); gl.uniform2f(u.uRing, a.ring[0], a.ring[1]);
    for (const [n, x] of [['uD', s.dpr], ['uE', s.e], ['uX', s.x], ['uH', s.h], ['uDay', s.day], ['uK', s.k ?? 1], ['uC', c], ['uRr', r]]) gl.uniform1f(u[n], x); gl.uniform3fv(u['uP[0]'], PAL);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); return true;
  };
  return { draw, loaded, /** 圆环在屏上的半径（CSS px），字按它定大小 */ ring: () => { const d = cv.width / innerWidth, { c, r } = fit(cv.width, cv.height); return (c * r) / d; } };
}
