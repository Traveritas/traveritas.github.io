/* 离站效果的一层：拿整张地面画布当纹理，画三种独立的效果。全部是 (e, x, h) 的函数，所以能原样倒放。
   e 进 0–1（七拍，停在 1） · x 出 0–1（最后两拍 + 化白） · h 停着时的漂移秒数 */
const VS = `#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D uG; uniform vec2 uR; uniform float uD, uE, uX, uH, uDay, uSeed; uniform vec2 uO; uniform int uM; uniform float uK;
out vec4 o;
const float A = 0.24435; // 14°
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 G(vec2 p){ vec2 u = p / uR; u = 1. - abs(1. - mod(u, 2.)); return texture(uG, vec2(u.x, 1. - u.y)).rgb; } // 画布 px，y 朝下；出界镜像
vec3 night(){ return vec3(.027,.038,.075); }

/* 蚀 */
vec3 eclipse(vec2 f){
  vec2 C = uR * vec2(.5, .47), c = mix(uO, C, smoothstep(0., 1., uE));
  float Rh = min(uR.x * .43, uR.y * .33), R = Rh * pow(uE, 1.25) * (1. + .012 * sin(uH * 1.1)) + length(uR) * pow(uX, 2.2) * .75;
  float cs = 4. * uD; vec2 fq = (floor(f / cs) + .5) * cs;
  vec2 p = f - c, pq = fq - c; float r = length(p), rq = length(pq); R = max(R, .5);
  float an = atan(pq.y, pq.x), dq = (rq - R) / (Rh * uE + 1.), fl = .5; vec3 col = vec3(0.);
  bool deep = r < R - 14. * uD; // 盘心：后面的都看不见，不算
  if (uX > 0. || (!deep && dq < 2.5)) {
    fl = ns(vec2(an * 9. + 40., dq * 2.4 - uH * .35 - uE * 5.)) * .6 + ns(vec2(an * 26., dq * 5. - uH * .7 - uE * 9.)) * .4;
    fl *= smoothstep(-3.2, -2.9, an) * smoothstep(3.2, 2.9, an) * .25 + .75; }
  if (!deep) {
    // 光线绕过它弯折；越近弯得越厉害，还带一点旋
    float bend = R * R / max(r, 1.), tw = .55 * uE * exp(-(r - R) / (R * .9 + 1.));
    col = G(c + rot(tw + uH * .02 * uE) * (p / max(r, 1.)) * (r - bend * .92));
    col *= mix(vec3(1.), mix(vec3(.42,.42,.55), vec3(.80,.79,.90), uDay), uE * smoothstep(R * 3.4, R, r));
    // 光冕：极坐标里一格格往外流的光，落在像素格上
    float side = .55 + .45 * cos(an + A * 2.6);
    float cor = exp(-max(dq, 0.) * (3.1 - 1.3 * side)) * (.25 + 1.15 * fl * fl * 1.7) * (.45 + .75 * side);
    float lv = floor(cor * 9. + bay(floor(f / cs)) - .3) / 9.;
    vec3 hot = mix(vec3(.56,.50,.93), vec3(1.,.95,.96), smoothstep(.25, 1., lv));
    vec3 glowN = col + hot * max(lv, 0.) * uE, glowD = mix(col, mix(vec3(.60,.56,.80), vec3(1.), smoothstep(.2, .9, lv)), clamp(lv, 0., 1.) * uE);
    col = mix(glowN, glowD, uDay);
  }
  // 边：极细的一圈，三色略微错开；一侧有一粒最亮的光
  float w = 1.3 * uD, ang = atan(p.y, p.x), sd = pow(.5 + .5 * cos(ang + A * 2.6), 2.);
  vec3 rim = vec3(exp(-abs(r - R - w) / w), exp(-abs(r - R) / w), exp(-abs(r - R + w) / w));
  float in_ = 1. - smoothstep(-uD, uD, r - R);
  vec3 body = mix(vec3(.012,.016,.034), vec3(.955,.950,.975), uDay);
  body += mix(vec3(.10,.09,.19), vec3(-.10,-.11,-.05), uDay) * pow(clamp(r / R, 0., 1.), 7.) * (.35 + sd);
  col = mix(col, body, in_);
  col += rim * (.25 + 1.1 * sd) * uE * mix(1., .5, uDay);
  vec2 bp = f - c - R * vec2(cos(A * 2.6), -sin(A * 2.6)); float b = length(bp);
  col += vec3(1.,.97,1.) * uE * uE * (1. - uX) * (exp(-b / (5. * uD)) + .35 * exp(-b / (26. * uD))) * mix(1., .6, uDay);
  // 化白：光从边上往里灌、往外漫，不是整片提灰
  float dw = rq < R ? 1. - rq / R : (rq - R) / (length(uR) * .5), wv = clamp((uX * 1.55 - dw) * 5. - .15 + (fl - .5) * .9, 0., 1.);
  wv = clamp(floor(wv * 8. + bay(floor(f / cs)) - .1) / 8., 0., 1.) * step(.001, uX);
  col = mix(col, mix(mix(vec3(.50,.45,.88), vec3(.80,.77,.95), uDay), vec3(1.), wv), smoothstep(0., .45, wv));
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}

/* 光隙 */
vec3 slit(vec2 f){
  vec2 C = uR * vec2(.5, .47), d = vec2(cos(A), sin(A)), n = vec2(-d.y, d.x);
  float a = smoothstep(.0, .42, uE), op = smoothstep(.26, 1., uE);
  vec2 c = mix(uO, C, op); vec2 p = f - c; float s = dot(p, n), l = dot(p, d);
  float wh = min(uR.y * .235, 230. * uD), W = wh * pow(op, 1.4) * (1. + .025 * sin(uH * .9)) + length(uR) * pow(uX, 2.) * .8;
  float len = a * length(uR) * 1.1, on = 1. - smoothstep(len * .7, len + 1., abs(l - dot(uO - c, d)));
  float sg = s < 0. ? -1. : 1., e = abs(s) - W;
  // 两边的地面各自退开，并沿着那道线错动
  vec3 col = vec3(1.); float shut = step(op, .004);
  if (e > -4. * uD || shut > 0.) { col = G(f - n * sg * W * .92 - d * sg * W * .55);
  col *= 1. - .45 * op * (1. - uDay * .6) * exp(-max(e, 0.) / (uR.y * .5));
  // 漏出来的光，落在格子上
  float cs = 4. * uD; vec2 fq = (floor(f / cs) + .5) * cs - c; float eq = abs(dot(fq, n)) - W, lq = dot(fq, d);
  float ray = .55 + .75 * ns(vec2(lq / (70. * uD) + sg * uH * .16, sg * 3. + uH * .1)) * ns(vec2(lq / (19. * uD), 7. + sg * 5.));
  float sp = exp(-max(eq, 0.) / (uD * (10. + 120. * op))) * ray * on * (.35 + .65 * a);
  float lv = max(floor(sp * 9. + bay(floor(f / cs)) - .3) / 9., 0.);
  vec3 tint = mix(vec3(.58,.52,.95), vec3(1.,.95,.95), smoothstep(.2, .9, lv));
  col = mix(col + tint * lv * .95, mix(col, mix(vec3(.72,.68,.90), vec3(1.), smoothstep(.1,.8,lv)), lv), uDay); }
  // 门里：顺着那道线流过去的光，暗一点的长条是还没散开的影子
  if (e < 4. * uD && shut < 1.) { float q = s / max(W, 1.);
  float st = ns(vec2(l / (520. * uD) - uH * .32 - uE * 3. - uX * 5., s / (34. * uD))) * .72 + ns(vec2(l / (210. * uD) - uH * .55 - uE * 5. - uX * 7., s / (11. * uD))) * .28;
  vec3 in_ = mix(vec3(.985,.975,.995), vec3(.83,.81,.95), smoothstep(.58, .92, st) * (.12 + .88 * q * q) * (1. - uX)); // 中间让给字，只在两边稀稀流过几道
  in_ = mix(in_, vec3(.86,.83,.97), pow(clamp(abs(q), 0., 1.), 5.) * .5);
  float aa = uD; vec3 k = vec3(1. - smoothstep(-aa, aa, e - 1.6 * uD * op), 1. - smoothstep(-aa, aa, e), 1. - smoothstep(-aa, aa, e + 1.6 * uD * op));
  col = mix(col, in_, k); }
  col += on * a * exp(-abs(e) / (.8 * uD)) * mix(1., .6, uDay);
  return mix(col, vec3(1.), smoothstep(.25, .95, uX));
}

/* 层层 */
vec3 layers(vec2 f){
  const int N = 7; vec2 C = uR * vec2(.5, .47); float B = uE * 7., S = mix(.955, .868, smoothstep(.6, 1.3, uR.x / uR.y)); // 竖屏上退得浅一点，小窗才装得下字
  float zoom = exp(pow(uX, 1.6) * 2.1), lastd = 1e5; vec2 hf = uR * .5; vec3 acc = vec3(0.); float T = 1.; // 从最上面一层往下，T = 还能透下去多少
  float last = pow(S, 7.), cs = 4. * uD, by = bay(floor(f / cs));
  vec2 vp = mix(uO, C, smoothstep(0., 1., uE));
  for (int i = N; i >= 1; i--){
    if (B <= float(i) - 1.) continue;
    float k = min(float(i), B), t = float(i) / 7., pk = pow(S, k), sc = pk * zoom, pop = clamp(B - float(i) + 1., 0., 1.);
    float th = A * (sin(3.14159 * t) * uE + .10 * sin(uH * .55 - t * 3.) * uE * (1. - t)) * (1. - uX);
    vec2 cc = C + (vp - C) * (1. - pk) / (1. - last) + vec2(sin(uH * .4 + t * 2.), cos(uH * .33 + t * 2.4)) * 7. * uD * uE * (1. - t);
    vec2 q = rot(-th) * (f - cc) / sc, h2 = i == N ? hf * vec2(min(1., uR.y * 1.35 / uR.x), min(1., uR.x * 2.1 / uR.y) * .82) : hf, bx = abs(q) - h2;
    float dd = max(bx.x, bx.y) * sc;
    if (i == N) { lastd = dd; // 小窗的光漫到外面几层上
      float gl = dd > 0. ? exp(-dd / (90. * uD)) * pop * uE : 0., lv = max(floor(gl * 7. + by - .4) / 7., 0.) * .6;
      acc += mix(vec3(.62,.56,.95), vec3(1.), uDay) * lv; T *= 1. - lv * uDay; }
    float ed = exp(-abs(dd) / (.75 * uD)) * pop * (.35 + .65 * smoothstep(-.6, .6, -(q.x + q.y) / hf.x)) * mix(.75, .95, uDay);
    acc += T * ed; T *= 1. - ed;
    float m = (1. - smoothstep(-uD * .6, uD * .6, dd)) * pop;
    if (m > 0.) { vec3 L;
      if (i == N) { vec2 u = q / hf; float g = ns(vec2(u.x * 2. + uH * .12, u.y * 3. - uH * .2)) * .5 + ns(u * 7. + uH * .1) * .2;
        L = mix(vec3(.985,.975,.995), vec3(.80,.78,.95), g * .55 * (1. - uX)); }
      else { L = G(q + hf); L = mix(L, mix(mix(L, vec3(.62,.57,.95), .5), mix(L, vec3(1.), .5), uDay), t * .55) * mix(.80 + .35 * t, 1., uDay); }
      acc += T * m * L; T *= 1. - m; }
    if (T < .004) break;
    T *= 1. - exp(-max(dd, 0.) / (26. * uD)) * pop * mix(.55, .20, uDay); // 每一层在下面一层上落一点影
  }
  vec3 col = acc; if (T >= .004) col += T * G(f);
  float wv = clamp((uX * 1.5 - max(lastd, 0.) / (length(uR) * .42)) * 4. - .15, 0., 1.); wv = clamp(floor(wv * 8. + bay(floor(f / cs)) - .1) / 8., 0., 1.) * step(.001, uX);
  col = mix(col, mix(mix(vec3(.50,.45,.88), vec3(.80,.77,.95), uDay), vec3(1.), wv), smoothstep(0., .45, wv));
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}
void main(){ vec2 f = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y);
  vec3 c = uM == 0 ? eclipse(f) : uM == 1 ? slit(f) : layers(f); o = vec4(mix(G(f), c, uK), 1.); }`;

/* 就在地面那张画布上接着画：先把刚画好的地面拷进纹理（同一个上下文，不出显存），再整屏画效果。
   必须紧跟在 ground.draw() 之后调用。
   支持 KHR_parallel_shader_compile 后台并行编译：初始化时不阻塞主线程，由 poll() 非阻塞轮询落定，
   若在后台编译完成前就触发离站，draw() 自动兜底同步完成链接。 */
export function createExit(cv) {
  const gl = cv.getContext('webgl2'); // 已由 createGround 建好，这里拿到的是同一个
  if (!gl) throw new Error('webgl2');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const makeSh = (t, s) => {
    const x = gl.createShader(t);
    gl.shaderSource(x, s);
    gl.compileShader(x);
    return x;
  };
  let vs = makeSh(gl.VERTEX_SHADER, VS);
  const items = [0, 1, 2].map((m) => { // 每种效果各编一份，不在每个像素上分支
    const fs = makeSh(gl.FRAGMENT_SHADER, FS.replace('uniform int uM;', `const int uM = ${m};`));
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aP');
    gl.linkProgram(p);
    return { p, fs, ready: false, u: null };
  });
  const UNIS = ['uG', 'uR', 'uD', 'uE', 'uX', 'uH', 'uDay', 'uO', 'uK'];
  const finalizeItem = (it) => {
    if (it.ready) return;
    if (!gl.getProgramParameter(it.p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(it.p) || gl.getShaderInfoLog(it.fs) || (vs && gl.getShaderInfoLog(vs)) || 'exit link');
    }
    if (it.fs) { gl.deleteShader(it.fs); it.fs = null; }
    it.u = Object.fromEntries(UNIS.map((n) => [n, gl.getUniformLocation(it.p, n)]));
    it.ready = true;
    if (vs && items.every((x) => x.ready)) { gl.deleteShader(vs); vs = null; }
  };
  const buf = gl.createBuffer(), tex = gl.createTexture(); let W = 0, H = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  return {
    /** 非阻塞轮询：返回已完成链接的程序数（0–3）；无并行扩展时每帧最多落定一个，避免单帧扎堆 */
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
    isReady(m) {
      return !!items[m]?.ready;
    },
    draw(s) {
      const it = items[s.m];
      if (!it.ready) finalizeItem(it);
      const { p, u } = it;
      gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      if (W !== cv.width || H !== cv.height) { W = cv.width; H = cv.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, W, H, 0, gl.RGB, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
      gl.viewport(0, 0, W, H); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(u.uG, 0); gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uD, s.dpr); gl.uniform1f(u.uE, s.e); gl.uniform1f(u.uX, s.x); gl.uniform1f(u.uH, s.h); gl.uniform1f(u.uDay, s.day); gl.uniform2f(u.uO, s.o[0] * s.dpr, s.o[1] * s.dpr); gl.uniform1f(u.uK, s.k ?? 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, null);
    },
  };
}
