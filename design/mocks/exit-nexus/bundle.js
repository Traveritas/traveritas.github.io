"use strict";(()=>{var ne=`#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`,ze=`#version 300 es
precision highp float;
uniform vec2 uGrid;   // \u683C\u6570
uniform float uTime;
uniform vec2 uPan;
uniform vec3 uHot;    // \u6307\u9488 / \u60AC\u505C\u7684\u6676\u4F53\uFF1Ax, y\uFF08\u683C\u5750\u6807\uFF09, \u5F3A\u5EA6
uniform vec2 uHot2;
uniform vec3 uPlace;  // \u4E09\u5904\u5404\u81EA\u7684\u5143\u7D20\uFF1A\u65AD\u7AE0 \xB7 \u98CE / \u95EA\u5FF5 \xB7 \u96E8 / \u9020\u7269 \xB7 \u661F\u5C18\uFF080\u20131\uFF09
uniform float uGain;  // \u5730\u9762\u6574\u4F53\u7684\u8D77\u4F0F\uFF08\u540D\u5F55\u3001\u9605\u8BFB\u538B\u4F4E\u4E00\u70B9\uFF09
uniform vec3 uQuiet;  // \u591C\u91CC\u7684\u7559\u767D\uFF1A\u4F4E\u4EAE\u90E8\u5206\u538B\u5E73\u7684\u4E0B\u6CBF\u3001\u4E0A\u6CBF, \u5F3A\u5EA6\uFF08\u663C = 0\uFF09
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// \u7ED9\u6574\u6570\u683C\u7528\u7684\u6563\u5217\uFF1Ah21 \u5728\u6574\u6570\u4E0A\u662F\u5468\u671F\u7684\uFF08\u96E8\u7684\u5404\u5217\u53EA\u5269\u56DB\u79CD\u76F8\u4F4D\u3001\u4E00\u8D77\u6D8C\u4E0A\u6765\u53C8\u4E00\u8D77\u7A7A\u6389\uFF0C\u661F\u4E5F\u6392\u6210\u89C4\u5219\u7684\u82B1\u6837\uFF09
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; mat2 r = mat2(0.8,-0.6,0.6,0.8);
  for (int i = 0; i < 4; i++){ s += a * vn(p); p = r * p * 2.03 + 11.7; a *= 0.5; } return s; }
void main(){
  vec2 g = gl_FragCoord.xy;
  vec2 uv = (g - 0.5 * uGrid) / uGrid.y + uPan;
  float t = uTime;
  vec2 q = vec2(fbm(uv * 0.9 + vec2(0.0, t * 0.05)), fbm(uv * 0.9 + vec2(5.2, 1.3) - t * 0.04));
  vec2 r = vec2(fbm(uv * 0.9 + 2.0*q + vec2(1.7, 9.2) + t*0.03), fbm(uv * 0.9 + 2.0*q + vec2(8.3, 2.8) - t*0.025));
  float v = fbm(uv * 0.9 + 1.9 * r);
  v = clamp((v - 0.26) / 0.40, 0.0, 1.0);
  // \u5927\u5C3A\u5EA6\u7684\u660E\u6697\u8D77\u4F0F\uFF1A\u5730\u9762\u4E0A\u6709\u4EAE\u7684\u5730\u65B9\uFF0C\u4E5F\u6709\u6C89\u4E0B\u53BB\u7684\u5730\u65B9
  float big = fbm(uv * 0.32 + vec2(t * 0.006, -t * 0.004) + 3.1);
  v = clamp(v * (0.5 + 0.62 * smoothstep(0.3, 0.75, big)), 0.0, 1.0);
  v = mix(v, smoothstep(uQuiet.x, uQuiet.y, v), uQuiet.z);
  v *= uGain;
  vec2 uv0 = (g - 0.5 * uGrid) / uGrid.y;
  // \u65AD\u7AE0 \xB7 \u98CE\uFF1A\u6CBF 14\xB0 \u62C9\u5F97\u5F88\u957F\u3001\u5F88\u7A84\u7684\u4EAE\u7EB9\uFF0C\u4E00\u9635\u4E00\u9635\u5730\u6D41\u8FC7
  if (uPlace.x > 0.001) {
    vec2 dir = normalize(vec2(1.0, -0.2493));
    vec2 nn = vec2(-dir.y, dir.x);
    float al = dot(uv0, dir), ac = dot(uv0, nn);
    float s1 = vn(vec2(al * 1.4 - t * 0.5, ac * 38.0));
    float s2 = vn(vec2(al * 0.8 - t * 0.3 + 7.0, ac * 21.0 + 3.0));
    float gust = 0.35 + 0.65 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(t * 0.4 - al * 1.6));
    float st = smoothstep(0.72, 0.96, s1) * 0.8 + smoothstep(0.78, 0.98, s2) * 0.5;
    v = mix(v, 1.0, st * 0.55 * gust * uPlace.x);
  }
  // \u95EA\u5FF5 \xB7 \u7EC6\u96E8\uFF1A\u504F 14\xB0 \u4ECE\u4E0B\u5F80\u4E0A\u5347\u7684\u77ED\u7EBF\uFF0C\u7A00\u3001\u6162\uFF1B\u4EAE\u5934\u5728\u4E0A\uFF0C\u5C3E\u5DF4\u5F80\u4E0B\u6DE1\u3002
  // \u4E0E\u9020\u7269\u661F\u5C18\u4E00\u6837\u5206\u4E09\u5C42\u8FDC\u8FD1\uFF08\u8FDC\uFF1A\u77ED/\u6697/\u6162/\u89C6\u5DEE\u5C0F\uFF0C\u8FD1\uFF1A\u957F/\u4EAE/\u5FEB/\u89C6\u5DEE\u5927\uFF09\uFF0C\u968F uPan \u6EDA\u52A8\u4EA7\u751F\u89C6\u5DEE\u3002
  if (uPlace.y > 0.001) {
    float rain = 0.0;
    for (int l = 0; l < 3; l++) {
      float fl = float(l);
      float par = mix(0.25, 1.0, fl * 0.5);
      float cols = fl < 0.5 ? 115.0 : fl < 1.5 ? 80.0 : 50.0;
      float onPr = fl < 0.5 ? 0.18 : fl < 1.5 ? 0.15 : 0.12;
      float drPr = fl < 0.5 ? 0.42 : fl < 1.5 ? 0.42 : 0.38;
      float vSc = fl < 0.5 ? 0.85 : fl < 1.5 ? 0.58 : 0.38;
      float len = fl < 0.5 ? 0.052 : fl < 1.5 ? 0.075 : 0.095;
      float sp0 = fl < 0.5 ? 0.011 : fl < 1.5 ? 0.020 : 0.034;
      float sp1 = fl < 0.5 ? 0.006 : fl < 1.5 ? 0.010 : 0.014;
      float lw = fl < 0.5 ? 0.42 : fl < 1.5 ? 0.35 : 0.28;
      float br = fl < 0.5 ? 0.38 : fl < 1.5 ? 0.68 : 0.96;

      vec2 ruv = uv0 + uPan * par + vec2(fl * 13.7, fl * 7.3);
      float x = ruv.x + ruv.y * 0.2493;
      float col = floor(x * cols);
      float on = step(h12(vec2(col, 3.7 + fl * 19.0)), onPr);
      float P = ruv.y * vSc - t * (sp0 + h12(vec2(col, 9.1 + fl * 19.0)) * sp1) + h12(vec2(col, 17.3 + fl * 19.0)) * 7.0;
      float p = fract(P);
      float drop = step(h12(vec2(col, floor(P) + 40.0 + fl * 31.0)), drPr);
      float dash = smoothstep(0.0, len, p) * (1.0 - smoothstep(len, len + 0.009, p));
      float lane = 1.0 - smoothstep(0.0, lw, abs(fract(x * cols) - 0.5));
      rain = max(rain, dash * lane * on * drop * br);
    }
    v = mix(v, 1.0, rain * uPlace.y * 0.92);
  }
  // \u9020\u7269 \xB7 \u661F\u5C18\uFF08\u7167\u539F\u7AD9 wander/weather.js \u7684\u661F\uFF09\uFF1A\u4E00\u683C\u4EAE\u82AF + \u5341\u5B57\u56DB\u90BB\u7684\u4F59\u5149\uFF0C\u8FD1\u7684\u518D\u5927\u4E00\u5708\uFF1B
  // \u4E09\u5C42\u8FDC\u8FD1\uFF1A\u8FDC\u7684\u5C0F\u3001\u6697\u3001\u6162\u3001\u89C6\u5DEE\u5C0F\uFF0C\u8FD1\u7684\u5927\u3001\u4EAE\u3001\u5FEB\uFF1B\u53EA\u5F88\u6162\u5730\u547C\u5438\uFF0C\u4E0D\u95EA\u3002
  // \u661F\u4E0D\u8FDB\u6D41\u5149\u7684\u503C\uFF1A\u5355\u72EC\u5199\u8FDB b\uFF0C\u5408\u6210\u65F6\u7528\u5B83\u81EA\u5DF1\u7684\u51B7\u767D\u8272\uFF08\u539F\u7AD9\u7684 206,226,255\uFF09\uFF0C\u4E0D\u8D70\u5730\u9762\u8272\u677F
  float star = 0.0;
  if (uPlace.z > 0.001) {
    for (int l = 0; l < 3; l++) {
      float fl = float(l);
      float n = fl < 0.5 ? 8.0 : fl < 1.5 ? 11.0 : 16.0;   // \u4E00\u9897\u661F\u5360\u7684\u683C\uFF08\u8D8A\u8FD1\u8D8A\u758F\uFF09
      float pr = fl < 0.5 ? 0.025 : fl < 1.5 ? 0.03 : 0.02; // \u8FD9\u4E00\u683C\u91CC\u6709\u661F\u7684\u6982\u7387\uFF08\u4F5C\u8005\uFF1A\u518D\u7A00\u4E00\u4E9B\uFF09
      float sp = fl < 0.5 ? 0.08 : fl < 1.5 ? 0.2 : 0.45;   // \u6F02\u79FB\uFF08\u683C / \u79D2\uFF09
      float par = mix(0.25, 1.0, fl * 0.5);                  // \u89C6\u5DEE
      vec2 q = g + vec2(t * sp, t * sp * 0.22) + uPan * uGrid.y * par + fl * 37.0;
      vec2 cell = floor(q / n);
      float hh = h12(cell + fl * 11.3);
      if (hh > pr) continue;
      // \u661F\u5FC3\u843D\u5728\u6574\u683C\u4E0A\uFF0C\u56DB\u5468\u7559\u51FA\u4F59\u5149\u7684\u4F4D\u7F6E\uFF08\u4E0D\u51FA\u8FD9\u4E00\u683C\uFF09
      vec2 at = cell * n + floor(vec2(h12(cell + 4.1 + fl), h12(cell + 8.7 + fl)) * (n - 5.0)) + 2.0;
      vec2 ad = abs(floor(q) - at);
      float m = ad.x + ad.y;
      float shape;
      if (l < 2) shape = m < 0.5 ? 1.0 : m < 1.5 ? 0.32 : 0.0;
      else shape = m < 0.5 ? 1.0 : m < 1.5 ? 0.55 : ((ad.x < 2.5 && ad.y < 1.5) || (ad.x < 1.5 && ad.y < 2.5)) ? 0.14 : 0.0;
      float hb = h12(cell + 2.3 + fl);
      float br = (fl < 0.5 ? 0.45 : fl < 1.5 ? 0.7 : 0.95) * (0.8 + 0.2 * sin(t * (0.25 + hb * 0.2) + hb * 40.0));
      star = max(star, shape * br);
    }
    star *= uPlace.z;
  }
  vec2 d = (g - uHot.xy) / uGrid.y;
  v += uHot.z * 0.22 * exp(-dot(d, d) * 18.0);
  vec2 d2 = (g - uHot2) / uGrid.y;
  v += 0.07 * exp(-dot(d2, d2) * 30.0);
  v = clamp(v, 0.0, 1.0);
  float hi = floor(v * 255.0) / 255.0;
  o = vec4(hi, (v - hi) * 255.0, star, 1.0);
}`,se=`
uniform vec3 uP[4];
uniform float uDay;
vec3 ramp(float v){
  vec3 c = mix(uP[0], uP[1], smoothstep(0.0, 0.42, v));
  c = mix(c, uP[2], smoothstep(0.36, 0.78, v));
  // \u68A6\u9762\u6CE2\u810A\u6E17\u5165\u4E00\u70B9\u4EAE\u82AF\u7684\u989C\u8272\uFF08\u4E09\u5904\u5404\u81EA\u7684\u6E29\u5EA6\uFF09\uFF0C\u663C\u9762\u4EE5\u67D4\u548C\u5FAE\u6696\u6DF7\u8272\u66FF\u4EE3\u786C\u52A0\uFF0C\u907F\u514D\u4EAE\u90E8\u70B8\u767D
  float band = smoothstep(0.54, 0.72, v) * (1.0 - smoothstep(0.76, 0.93, v));
  vec3 warmBand = mix(uP[3] * 0.88, vec3(0.955, 0.932, 0.952), uDay);
  c = mix(c + warmBand * band * 0.11, mix(c, warmBand, band * 0.16), uDay);
  return mix(c, uP[3], smoothstep(0.80, 1.0, v));
}
float dec(vec4 s){ return s.r + s.g / 255.0; }`,Oe=`#version 300 es
precision highp float;
uniform sampler2D uF;
uniform vec2 uRes;     // \u753B\u5E03 px
uniform vec2 uGrid;
uniform float uCell;   // \u4E00\u683C\u51E0\u753B\u5E03 px
uniform float uCoarse; // \u6362\u9875\u65F6\u7684\u7C97\u5316\u500D\u6570\uFF081 = \u539F\u6837\uFF09
uniform float uLv;     // \u91CF\u5316\u9636
uniform float uDpr;
uniform int uN;
uniform vec4 uR[12];   // \u73BB\u7483\uFF1Ax, y, w, h\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF09
uniform vec4 uRs[12];  // \u73BB\u7483\uFF1A\u5706\u89D2, \u663E\u73B0 0\u20131, \u5E95\u8272\u6D53\u5EA6, 0
uniform float uVeil;   // \u5F00\u5C4F\uFF1A\u5730\u9762\u4ECE\u591C\u8272\u91CC\u4EAE\u8D77\u6765
uniform vec4 uWash;    // \u95EA\u5FF5\uFF1A\u60AC\u505C\u90A3\u5F20\u56FE\u7684\u989C\u8272\u6F2B\u5230\u5B83\u5468\u56F4\u7684\u5730\u9762\u4E0A\uFF08rgb, \u6D53\u5EA6\uFF09
uniform vec3 uWashAt;  // \u6F2B\u5F00\u7684\u4E2D\u5FC3\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF09, \u534A\u5F84
${se}
out vec4 o;
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0));
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 ys = vec2(fc.x, uRes.y - fc.y);
  // \u50CF\u7D20\uFF1A\u6309\uFF08\u53EF\u80FD\u7C97\u5316\u8FC7\u7684\uFF09\u683C\u53D6\u4E2D\u5FC3\u503C
  float k = max(1.0, floor(uCoarse + 0.5));
  vec2 cell = floor(fc / (uCell * k));
  vec2 cuv = ((cell + 0.5) * k) / uGrid;
  float v = dec(texture(uF, clamp(cuv, vec2(0.0), vec2(1.0))));
  float lv = uLv;
  float q = floor(v * lv + bayer(cell) - 0.25) / lv;
  vec3 pix = ramp(clamp(q, 0.0, 1.0));
  // \u683C\u4E0E\u683C\u4E4B\u95F4\u7559\u4E00\u9053\u6781\u6DE1\u7684\u7F1D\uFF0C\u8BA9\u300C\u683C\u300D\u672C\u8EAB\u53EF\u89C1\uFF1B\u591C\u91CC\u6CA1\u6709\u5149\u7684\u5730\u65B9\u4E0D\u753B\uFF0C\u771F\u6B63\u7A7A\u7740
  vec2 inC = fract(fc / (uCell * k));
  float gap = step(inC.x, 1.0 / (uCell * k)) + step(inC.y, 1.0 / (uCell * k));
  pix *= 1.0 - min(gap, 1.0) * mix(0.10 * smoothstep(0.0, 0.25, q), 0.035, uDay);

  // \u661F\u5C18\uFF1A\u591C\u91CC\u662F\u51B7\u767D\u7684\u4EAE\u70B9\uFF0C\u663C\u91CC\u5E95\u5B50\u4EAE\uFF0C\u6539\u6210\u4E00\u70B9\u504F\u51B7\u7684\u6697
  vec3 starC = vec3(0.808, 0.886, 1.0);
  float sk = texture(uF, clamp(cuv, vec2(0.0), vec2(1.0))).b;
  pix = mix(pix + starC * sk * 0.9, pix * (1.0 - 0.32 * sk) + vec3(-0.02, 0.0, 0.03) * sk, uDay);
  vec3 col = pix;
  // \u73BB\u7483\uFF1A\u540C\u4E00\u5F20\u7EB9\u7406\u7684\u53CC\u7EBF\u6027\u8BFB\u6CD5\uFF08\u5916\u6CBF\u6781\u8F7B\u6D6E\u7A7A\u67D4\u5F71 + \u5185\u6CBF\u5207\u8FB9\u5FAE\u6298\u5C04 + \u65B9\u5411\u6027\u5012\u89D2\u9AD8\u5149\uFF09
  for (int i = 0; i < 12; i++){
    if (i >= uN) break;
    vec4 R = uR[i]; vec4 S = uRs[i];
    vec2 c = R.xy + R.zw * 0.5;
    float d = sdBox(ys - c, R.zw * 0.5, S.x);
    if (d > 18.0 * uDpr) continue;
    // \u5916\u6CBF\u8D34\u5730\u67D4\u5F71\uFF1A\u8BA9\u73BB\u7483\u677F\u5FAE\u5FAE\u6D6E\u79BB\u50CF\u7D20\u5730\u9762\uFF08\u7EAF\u89E3\u6790 SDF\uFF0C\u65E0\u989D\u5916\u7EB9\u7406\u91C7\u6837\uFF09
    if (d > 0.0) {
      float dSh = sdBox(ys - c - vec2(0.0, 3.0 * uDpr), R.zw * 0.5, S.x);
      float sh = exp(-max(dSh, 0.0) / (8.5 * uDpr)) * smoothstep(0.0, 1.5 * uDpr, d) * S.y;
      col = mix(col * (1.0 - sh * 0.34), mix(col, col * vec3(0.84, 0.84, 0.90), sh * 0.34), uDay);
    }
    if (d > 2.0 * uDpr) continue;
    float inside = 1.0 - smoothstep(-0.5, 0.5, d);
    vec2 rel = (ys - c) / max(R.zw * 0.5, vec2(1.0));
    // \u73BB\u7483\u5185\u6CBF\u5207\u8FB9\u5FAE\u6298\u5C04\uFF1A\u8D8A\u8FD1\u8FB9\u754C\u5149\u7EBF\u5FAE\u6298\uFF0C\u505A\u51FA\u771F\u5B9E\u539A\u5EA6
    float rimBand = 1.0 - smoothstep(0.0, 20.0 * uDpr, -d);
    vec2 bevelN = normalize(rel + vec2(1e-5));
    vec2 refractOff = vec2(bevelN.x, -bevelN.y) * rimBand * 0.0085;
    vec2 suv = clamp(fc / (uCell * uGrid) + refractOff, vec2(0.0), vec2(1.0));
    vec4 fSample = texture(uF, suv);
    float sv = dec(fSample);
    // \u73BB\u7483\u91CC\uFF1A\u5E73\u6ED1\u900F\u51FA\u5E95\u5C42\u6D41\u5149\uFF0C\u540C\u65F6\u5B88\u4F4F\u6B63\u6587\u53EF\u8BFB\u6027\uFF08\u4E0D\u518D\u538B\u6210\u6B7B\u9ED1/\u7EAF\u767D\u7EB8\u677F\uFF09
    vec3 flowCol = ramp(sv * 0.78 + 0.06);
    vec3 base = mix(uP[0] * 0.88 + vec3(0.009, 0.006, 0.017), vec3(0.960, 0.958, 0.972), uDay);
    float fill = mix(S.z * 0.80, S.z * 0.76, uDay);
    vec3 clear = mix(flowCol, base, clamp(fill, 0.0, 0.92));
    // 14\xB0 \u659C\u5411\u6781\u8F7B\u8868\u9762\u5149\u6CFD\uFF08\u5DE6\u4E0A\u8F7B\u4EAE\uFF0C\u53F3\u4E0B\u6C89\u9759\uFF09
    float diag = clamp(0.5 - (rel.x * 0.42 + rel.y * 0.58) * 0.65, 0.0, 1.0);
    vec3 sheenCol = mix(mix(uP[3], vec3(0.86, 0.90, 1.0), 0.35), vec3(1.0, 0.99, 1.0), uDay);
    clear += sheenCol * pow(diag, 2.2) * mix(0.055, 0.045, uDay);
    // \u73BB\u7483\u540E\u9762\u7684\u661F\uFF1A\u590D\u7528\u672C\u6B21\u91C7\u6837\uFF0C\u5E73\u6ED1\u6210\u67D4\u5149
    float ss = fSample.b;
    clear = mix(clear + starC * ss * 0.48, clear * (1.0 - 0.16 * ss), uDay);
    // \u65B9\u5411\u6027\u73BB\u7483\u5012\u89D2\uFF08\u5DE6\u4E0A\u8FCE\u5149\u8F7B\u62C2\u3001\u53F3\u4E0B\u80CC\u5149\u6536\u9759\uFF0C\u907F\u514D\u5851\u6599\u5185\u53D1\u5149\u611F\uFF09
    float lit = clamp(0.45 - (rel.x * 0.38 + rel.y * 0.62) * 0.85, 0.0, 1.0);
    float innerGlow = (1.0 - smoothstep(0.0, 9.0 * uDpr, -d)) * inside;
    float bevelHi = (1.0 - smoothstep(0.0, 1.6 * uDpr, -d)) * inside;
    clear += mix(uP[3] * (0.015 + 0.05 * lit), vec3(1.0) * (0.02 + 0.08 * lit), uDay) * innerGlow;
    clear += mix(vec3(0.95, 0.93, 1.0), vec3(1.0), uDay) * bevelHi * (0.03 + 0.11 * lit);
    // \u5916\u6CBF\u53D1\u4E1D\u68F1\uFF1A\u968F\u53D7\u5149\u65B9\u5411\u5E73\u6ED1\u6D41\u8F6C\uFF0C\u4E0D\u518D\u7B49\u4EAE\u6B7B\u786C
    float edge = 1.0 - smoothstep(0.0, 1.0 * uDpr, abs(d + 0.4 * uDpr));
    vec3 rimHi = mix(vec3(0.92, 0.89, 1.0), vec3(1.0, 1.0, 1.0), uDay);
    vec3 rimLo = mix(uP[1] * 0.82, vec3(0.56, 0.55, 0.68), uDay);
    vec3 rim = mix(rimLo, rimHi, smoothstep(0.18, 0.92, lit));
    vec3 g = mix(clear, rim, edge * mix(0.24 + 0.42 * lit, 0.40 + 0.42 * lit, uDay));
    col = mix(col, g, max(inside, edge) * S.y);
  }
  // \u67D3\uFF1A\u4FDD\u7559\u539F\u6765\u7684\u660E\u6697\uFF0C\u53EA\u628A\u8272\u76F8\u6362\u6210\u90A3\u5F20\u56FE\u7684\uFF08\u5E95\u5B50\u6697\u7684\u5730\u65B9\u51E0\u4E4E\u770B\u4E0D\u51FA\uFF0C\u4EAE\u7EB9\u4E0A\u624D\u663E\uFF09
  if (uWash.w > 0.001) {
    vec2 dw = (ys - uWashAt.xy) / uWashAt.z;
    float f = uWash.w * exp(-dot(dw, dw) * 1.4);
    vec3 Y = vec3(0.299, 0.587, 0.114);
    vec3 tone = min(uWash.rgb / max(dot(uWash.rgb, Y), 0.05) * dot(col, Y), vec3(1.0));
    col = mix(col, tone, f * 0.8) + uWash.rgb * f * 0.035 * (1.0 - uDay);
  }
  vec3 veilBg = mix(vec3(0.027, 0.038, 0.075), vec3(0.851, 0.867, 0.910), uDay);
  col = mix(veilBg, col, uVeil);
  o = vec4(col, 1.0);
}`,He=`#version 300 es
in vec3 aP; in vec3 aB;
uniform mat3 uRot;
uniform vec3 uC;      // \u5C4F\u4E0A\u4E2D\u5FC3\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF09, \u5C3A\u5BF8\uFF08\u753B\u5E03 px\uFF09
uniform vec2 uRes;
out vec3 vP; out vec3 vB; out vec2 vS;
void main(){
  vec3 p = uRot * aP;
  float persp = 1.0 / (1.0 - p.z * 0.22);
  vec2 s = uC.xy + p.xy * vec2(1.0, -1.0) * uC.z * persp;
  vP = p; vB = aB; vS = s;
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, -p.z * 0.5, 1.0);
}`,Ke=`#version 300 es
precision highp float;
uniform sampler2D uF;
uniform vec2 uRes;
uniform vec2 uGrid;
uniform float uCell;
uniform float uA;      // \u663E\u73B0
uniform vec3 uTint;
uniform float uDpr;
uniform float uGlow;
uniform vec3 uCtr; // \u4E2D\u5FC3\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0A\uFF09, \u5C3A\u5BF8
${se}
in vec3 vP; in vec3 vB; in vec2 vS;
out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (n.z < 0.0) n = -n;
  // \u5149\u5B66\u5185\u90E8\u6CD5\u7EBF\uFF1A\u4FDD\u7559\u5207\u9762\u9510\u5229\u8F6C\u6298\uFF0C\u540C\u65F6\u5F15\u5165\u9762\u5185\u8FDE\u7EED\u539A\u5EA6\u4E0E\u5149\u7EBF\u68AF\u5EA6\uFF0C\u6253\u7834\u7EAF\u8272\u8D34\u7EB8\u611F
  vec3 np = normalize(n + vP * 0.24);
  vec2 fc = gl_FragCoord.xy;
  // \u6676\u4F53\u662F\u4E00\u679A\u653E\u5927\u955C\uFF1A\u91CC\u9762\u7684\u5730\u9762\u653E\u5927\u3001\u5E73\u6ED1\uFF08\u540C\u4E00\u5F20\u7EB9\u7406\u7684\u53CC\u7EBF\u6027\u8BFB\u6CD5\uFF09
  vec2 lens = uCtr.xy + (fc - uCtr.xy) * 0.46;
  vec2 base = lens / (uCell * uGrid);
  float fr = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.1);
  float frSoft = pow(1.0 - clamp(abs(np.z), 0.0, 1.0), 1.8);
  // \u8272\u6563\u53EA\u5728\u63A0\u5C04\u9762\u4E0E\u68F1\u89D2\u8FB9\u7F18\u5FAE\u5F31\u900F\u51FA\uFF08\u4F9D\u7136\u53EA\u505A 3+1 \u6B21\u4F4E\u5206\u8FA8\u7387\u91C7\u6837\uFF0C\u96F6\u989D\u5916\u5F00\u9500\uFF09
  vec2 off = n.xy * (0.045 + 0.095 * fr) + vP.xy * 0.028;
  float sep = 0.22 + 0.65 * fr;
  float vr = dec(texture(uF, clamp(base + off * (1.0 + sep), vec2(0.0), vec2(1.0))));
  float vg = dec(texture(uF, clamp(base + off, vec2(0.0), vec2(1.0))));
  float vb = dec(texture(uF, clamp(base + off * (1.0 - sep), vec2(0.0), vec2(1.0))));
  vec3 refr = vec3(ramp(vr).r, ramp(vg).g, ramp(vb).b);
  vec3 prism = vec3(0.055, -0.01, -0.045) * (n.x * 0.7 + vP.x * 0.3) * fr;

  vec3 L = normalize(vec3(-0.48, 0.72, 0.50));
  vec3 L2 = normalize(vec3(0.62, -0.45, 0.40));
  float lam = dot(n, L);
  float grad = clamp(dot(vP, L) * 0.5 + 0.5, 0.0, 1.0);
  float depth = clamp(1.0 - length(vP.xy) * 0.78, 0.0, 1.0);
  // \u6BCF\u4E2A\u9762\u5404\u81EA\u63A5\u4F4F\u7684\u5185\u90E8\u53CD\u5C04\u5149 + \u80CC\u9762\u6D41\u5149\u7126\u6563
  float fh = fract(sin(dot(floor(n * 9.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float vi = dec(texture(uF, clamp(base - np.xy * 0.18, vec2(0.0), vec2(1.0))));

  // \u591C\u9762\uFF1A\u6DF1\u9083\u901A\u900F\uFF0C\u5185\u53CD\u5C04\u7126\u6563\u968F\u8FCE\u5149\u6E10\u53D8\u900F\u51FA\u6676\u4F53\u5FAE\u5149
  vec3 cNight = refr * (0.95 + 0.35 * grad) + uP[1] * 0.05;
  vec3 caustic = mix(uP[2], uP[3], smoothstep(0.15, 0.9, vi)) * uTint;
  cNight += caustic * (0.14 + 0.24 * fh + 0.16 * pow(grad, 1.8)) * (0.35 + 0.65 * (1.0 - depth * 0.5));
  cNight += uTint * pow(max(dot(np, L2), 0.0), 2.4) * 0.16;

  // \u663C\u9762\uFF1A\u6E05\u6F88\u51B0\u6676\uFF08\u4E0D\u518D\u6574\u4F53\u538B\u7070\u538B\u810F\uFF09\uFF0C\u4E2D\u5FC3\u6E05\u900F\u3001\u8FB9\u7F18\u7565\u6536\u8584\u66AE\u6298\u5C04\u5F71\u3001\u8FCE\u5149\u9762\u900F\u51FA\u67D4\u767D\u5149
  vec3 tintDay = mix(vec3(0.56, 0.60, 0.77), uTint * 0.72 + vec3(0.15), 0.55);
  vec3 cDay = mix(refr * tintDay * 1.06, refr * 0.92 + vec3(0.04), 0.22 + 0.48 * grad);
  cDay = mix(cDay, cDay * mix(vec3(0.74, 0.76, 0.89), uTint * 0.78, 0.45), (0.38 + 0.48 * frSoft) * (1.0 - grad * 0.5));
  cDay += mix(vec3(1.0), uTint, 0.3) * (0.04 + 0.11 * fh * vi + 0.09 * pow(grad, 2.0));

  vec3 c = mix(cNight, cDay, uDay) + prism * mix(1.0, 0.75, uDay);
  c += uTint * 0.11 * max(lam, 0.0) * (1.0 - 0.55 * uDay);
  c += mix(uP[3], vec3(1.0), uDay) * uGlow * 0.16;

  // \u63A0\u5C04\u5904\u4E00\u5708\u901A\u900F\u53CD\u5149\uFF08\u591C\u5E26\u51B7\u8272\u5FAE\u5149\uFF0C\u663C\u6CDB\u6E05\u4EAE\u5929\u5149\uFF09
  vec3 frCol = mix(mix(vec3(1.0), uTint, 0.42), vec3(0.96, 0.96, 0.995), uDay);
  c = mix(c, frCol, fr * mix(0.48, 0.36, uDay));

  // \u53CC\u5C42\u955C\u9762\u9AD8\u5149\uFF1A\u90FD\u8D70\u5FAE\u5F2F\u5149\u5B66\u6CD5\u7EBF np\uFF0C\u907F\u514D\u6B63\u5BF9\u5149\u6E90\u7684\u5927\u5E73\u9762\u6574\u5757\u8FC7\u66DD\u6210\u6B7B\u767D
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spBroad = pow(max(dot(np, H), 0.0), 14.0);
  float spSharp = pow(max(dot(np, H), 0.0), 64.0);
  c += mix(vec3(0.95, 0.94, 1.0), vec3(1.0), uDay) * (spBroad * mix(0.14, 0.15, uDay) + spSharp * mix(0.56, 0.46, uDay));
  // \u67D4\u548C\u4EAE\u90E8\u6EDA\u964D\uFF1A\u9AD8\u5149\u900F\u4EAE\u5374\u4FDD\u4F4F\u9762\u5185\u8272\u5F69\u4E0E\u68F1\u8FB9\u5C42\u6B21
  c = c / (vec3(1.0) + max(c - vec3(0.82), vec3(0.0)) * 0.75);

  // \u547C\u5438\u611F\u5012\u89D2\u68F1\u7EBF\uFF1A\u968F\u8FCE\u5149\u4E0E\u63A0\u5C04\u89D2\u660E\u6697\u53D8\u5316\uFF0C\u8FCE\u5149\u68F1\u95EA\u4EAE\u3001\u80CC\u5149\u5185\u68F1\u9000\u6210\u6781\u8F7B\u6298\u75D5
  vec3 w = fwidth(vB);
  vec3 e = smoothstep(vec3(0.0), w * 1.15, vB);
  float edge = 1.0 - min(min(e.x, e.y), e.z);
  float edgeLit = clamp(0.24 + 0.56 * max(lam, 0.0) + 0.45 * fr + 0.22 * grad + 0.25 * uGlow, 0.0, 1.0);
  vec3 edgeNight = mix(mix(uP[2], uTint, 0.5), mix(vec3(1.0), uTint, 0.25), edgeLit);
  vec3 edgeDay = mix(vec3(0.38, 0.38, 0.54), vec3(1.0, 0.995, 1.0), smoothstep(0.30, 0.80, edgeLit));
  float edgeStr = mix(0.22 + 0.68 * edgeLit, 0.38 + 0.48 * abs(edgeLit - 0.42) * 1.4, uDay);
  c = mix(c, mix(edgeNight, edgeDay, uDay), edge * clamp(edgeStr, 0.0, 0.92));

  c = min(c, vec3(1.0));
  o = vec4(c * uA, uA);
}`,We=`#version 300 es
precision mediump float;
uniform sampler2D uO;
uniform vec2 uRes;    // \u753B\u5E03 px
uniform float uCell;  // \u4E00\u683C\u51E0\u753B\u5E03 px
uniform float uDay;
uniform float uMul;   // 0\uFF1A\u52A0\u5149\u90A3\u4E00\u904D\uFF1B1\uFF1A\u4E58\u5F71\u90A3\u4E00\u904D
out vec4 o;
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0));
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 cell = floor(fc / uCell);
  vec2 uv = (cell + 0.5) * uCell / uRes; uv.y = 1.0 - uv.y;
  vec4 t = texture(uO, uv);            // \u9884\u4E58\u8FC7\u7684
  float a = max(max(t.r, t.g), t.b);
  vec3 hue = a > 0.0 ? t.rgb / a : vec3(0.0);
  float L = 7.0;
  float q = clamp(floor(a * L + bayer(cell) - 0.3) / L, 0.0, 1.0);
  vec2 inC = fract(fc / uCell);
  float gap = step(inC.x, 1.0 / uCell) + step(inC.y, 1.0 / uCell);
  q *= 1.0 - min(gap, 1.0) * 0.6;
  // \u591C\uFF1A\u52A0\u5149\uFF08blend ONE, ONE\uFF09\uFF1B\u663C\uFF1A\u4E58\u4E00\u5C42\u504F\u8272\u7684\u5F71\uFF08blend DST_COLOR, ZERO\uFF09
  vec3 night = hue * q * 0.9 * (1.0 - uDay);
  vec3 day = mix(vec3(1.0), hue * 0.62, q * 0.85 * uDay);
  o = vec4(mix(night, day, uMul), 1.0);
}`,Ye=`#version 300 es
in vec2 p;
uniform vec4 uBox; // x, y, w, h\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF09
uniform vec2 uRes;
out vec2 vUv;
void main(){
  vec2 px = uBox.xy + p * uBox.zw;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  vUv = p;
}`,Ve=`#version 300 es
precision highp float;
uniform sampler2D uF;
uniform sampler2D uTitle; // R: \u6297\u952F\u9F7F\u5B57\u5F62, G: SDF(0.5=\u8FB9), B: \u5B57\u7D22\u5F150..6, A: \u5B57\u5185\u6838\u5FC3\u6DF1\u5EA6
uniform vec2 uRes;
uniform vec2 uGrid;
uniform float uCell;
uniform float uCoarse;
uniform float uDpr;
uniform float uTime;      // \u68A6\u9762 12fps \u6B65\u8FDB / \u9192\u9762\u8FDE\u7EED\u65F6\u95F4
uniform float uSmooth;    // \u8FDE\u7EED\u65F6\u95F4\uFF08\u987A\u6ED1\u54CD\u5E94\u6307\u9488\u4E0E\u6CE2\u7EB9\uFF09
uniform vec4 uBox;        // x, y, w, h\uFF08\u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF09
uniform vec2 uTexel;      // 1 / \u7EB9\u7406\u5BBD\u9AD8
uniform vec2 uEnter;      // x: \u8FDB\u573A\u51DD\u6676\u8FDB\u5EA6 0..1.6, y: \u5168\u5C40\u53EF\u89C1\u5EA6 viewA
uniform vec4 uPtr;        // xy: \u6307\u9488\u5728\u7EB9\u7406\u4E2D\u7684 uv, z: \u805A\u7126\u5F3A\u5EA6 0..1, w: \u60AC\u505C\u5B57\u7D22\u5F15\u5F52\u4E00\u5316(<0 \u65E0)
uniform vec4 uPulse[4];   // \u6700\u591A 4 \u9053\u5E76\u53D1\u70B9\u51FB\u6CE2\u7EB9\uFF1Axy \u6CE2\u6E90 uv, z \u8FDB\u5EA6 0..1, w \u5F3A\u5EA6 0..1
uniform vec4 uScatter;    // \u8FDE\u70B9\u8FC7\u8F7D\u6563\u5F00\uFF1Axy \u89E6\u70B9 uv, z \u6563\u5F00\u5EA6 0..1, w \u77AC\u65F6\u51B2\u91CF/\u5FAE\u95EA 0..1
uniform vec4 uDot;        // xy: i \u9876\u70B9 uv, z: i \u60AC\u505C\u5F3A\u5EA6, w: \u989D\u5916\u661F\u8292\u589E\u5F3A
uniform vec3 uTint;       // \u95E8\u6676\u4F53\u547C\u5E94\u6DE1\u8272
${se}
in vec2 vUv;
out vec4 o;
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0));
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  float visA = uEnter.y;
  if (visA < 0.002) discard;

  vec2 fc = gl_FragCoord.xy;
  float aspect = uBox.z / max(uBox.w, 1.0);
  float sc = uScatter.z;
  float scBurst = uScatter.w;
  // \u8FB9\u7F18\u67D4\u88C1\uFF0C\u786E\u4FDD\u5916\u6846\u6C38\u4E0D\u663E\u9732\u786C\u8FB9\uFF08\u6563\u5F00\u6210\u56E2\u65F6\u7565\u5FAE\u653E\u5BBD\u7FBD\u5316\uFF09
  vec2 efW = mix(vec2(0.03, 0.06), vec2(0.08, 0.16), sc);
  vec2 ef = smoothstep(vec2(0.0), efW, vUv) * smoothstep(vec2(0.0), efW, 1.0 - vUv);
  float edgeFade = ef.x * ef.y;

  // \u57FA\u7840\u5B57\u5F62\u3001\u8DDD\u79BB\u573A\u4E0E\u5B57\u7D22\u5F15
  vec4 t0 = texture(uTitle, vUv);
  float glyphA = t0.r;
  float sd = (t0.g - 0.5) * 2.0; // <0 \u5B57\u5185\uFF0C0 \u8F6E\u5ED3\uFF0C>0 \u5B57\u5916
  float charId = floor(t0.b * 7.0);
  float core = t0.a;

  // 14\xB0 \u659C\u8F74\u5750\u6807\uFF08\u4E0E\u4E3B\u9875 14\xB0 \u659C\u7EBF\u53CA\u9762\u5305\u5C51\u5206\u9694\u7EBF\u4E25\u683C\u540C\u89D2\uFF09
  vec2 pA = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  float s14 = pA.x * 0.9703 + pA.y * 0.2419;
  float n14 = -pA.x * 0.2419 + pA.y * 0.9703;
  float slantU = vUv.x * 0.9703 + vUv.y * 0.2419;

  // \u5468\u671F 14\xB0 \u6298\u5149\u68F1\u955C\u5E26\uFF1A\u6BCF ~8.5 \u79D2\u4F18\u96C5\u626B\u8FC7\u4E00\u6B21\uFF0C\u5176\u95F4\u9759\u606F
  float sweepCycle = fract(uTime * 0.118 + 0.16);
  float sweepPos = mix(-0.22, 1.34, smoothstep(0.0, 0.54, sweepCycle));
  float sweepWin = 1.0 - smoothstep(0.50, 0.58, sweepCycle);
  float sweepDist = slantU - sweepPos;
  float sweepBand = exp(-pow(sweepDist * 9.5, 2.0)) * sweepWin;
  float sweepWake = exp(-pow((sweepDist + 0.075) * 10.5, 2.0)) * sweepWin;

  // \u6307\u9488\u5C40\u90E8 14\xB0 \u68F1\u955C\u805A\u7126 + \u53CC A \u955C\u50CF\u5171\u9E23\uFF08\u60AC\u505C\u9996 A \u6216\u672B A\uFF0C\u5BF9\u5CB8\u7684\u53E6\u4E00\u4E2A A \u4EAE\u8D77\u5BF9\u79F0\u68F1\u955C\u5149\uFF09
  vec2 pDelta = (vUv - uPtr.xy) * vec2(aspect, 1.0);
  float ptrDist = length(pDelta);
  float ptrFocus = exp(-ptrDist * ptrDist * 4.2) * uPtr.z;
  float ptrSlantDist = (vUv.x - uPtr.x) * 0.9703 + (vUv.y - uPtr.y) * 0.2419;
  float ptrPrism = exp(-pow(ptrSlantDist * 11.0, 2.0)) * ptrFocus;

  float hovIdx = floor(uPtr.w * 7.0);
  float isFirstA = charId < 0.5 ? 1.0 : 0.0;
  float isLastA = charId > 5.5 ? 1.0 : 0.0;
  float isTwinA = (uPtr.w >= 0.0 && ((hovIdx < 0.5 && isLastA > 0.5) || (hovIdx > 5.5 && isFirstA > 0.5))) ? 1.0 : 0.0;
  float twinGlow = isTwinA * uPtr.z;
  // \u5BF9\u5CB8 A \u4E0A\u6D6E\u73B0\u4E00\u9053\u955C\u50CF\u65B9\u5411\u7684\u7EC6\u68F1\u955C\u6298\u5C04\u5149\u5E26
  float twinAxis = (vUv.x - (isLastA > 0.5 ? 0.78 : 0.16)) * 0.9703 - (vUv.y - 0.5) * 0.2419;
  float twinPrism = exp(-pow(twinAxis * 12.0, 2.0)) * twinGlow;

  // \u70B9\u51FB / \u8F7B\u89E6 14\xB0 \u788E\u6676\u91CD\u51DD\u6D9F\u6F2A\uFF08\u652F\u6301\u6700\u591A 4 \u9053\u5E76\u53D1\u53E0\u52A0\uFF0C\u8FDE\u70B9\u4E0D\u65AD\u6863\u3001\u4E0D\u91CD\u7F6E\uFF09
  float ringDis = 0.0;
  float ringFlash = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 pl = uPulse[i];
    if (pl.w < 0.002) continue;
    vec2 dp = (vUv - pl.xy) * vec2(aspect, 1.0);
    vec2 dRot = vec2(dp.x * 0.9703 + dp.y * 0.2419, -dp.x * 0.2419 + dp.y * 0.9703);
    float pDist = length(dRot * vec2(0.84, 1.35));
    float pFade = (1.0 - smoothstep(0.72, 1.0, pl.z)) * pl.w;
    float pRad = pl.z * 2.35;
    ringDis = max(ringDis, exp(-pow((pDist - pRad) * 4.2, 2.0)) * pFade);
    ringFlash += exp(-pow((pDist - (pRad - 0.24)) * 5.2, 2.0)) * pFade;
  }
  ringFlash = min(ringFlash, 1.35);

  // \u8FDB\u573A\u51DD\u6676\uFF1A\u6CBF 14\xB0 \u8F74\u4E0E\u53CC A \u8F7B\u9519\u5CF0\uFF0C\u4ECE\u5730\u9762\u50CF\u7D20\u683C\u51DD\u7ED3\u6210\u6E05\u6670\u6676\u4F53
  float symDist = abs(charId - 3.0) / 3.0;
  float entDelay = vUv.x * 0.34 + (1.0 - symDist) * 0.07;
  float entK = smoothstep(entDelay, entDelay + 0.52, uEnter.x);
  float entFlash = sin(clamp((uEnter.x - entDelay) / 0.52, 0.0, 1.0) * 3.14159) * (1.0 - smoothstep(0.78, 1.0, entK));

  // \u6C47\u603B\u300C\u68F1\u955C\u6298\u5C04\u6D3B\u8DC3\u5EA6\u300D\u4E0E\u300C\u50CF\u7D20\u878D\u5316\u5EA6\u300D\uFF08\u542B\u8FDE\u70B9\u8FC7\u8F7D\u6563\u5F00\u7684\u5F84\u5411\u9519\u5CF0\uFF09
  float scDist = length((vUv - uScatter.xy) * vec2(aspect, 1.0));
  float scStagger = sc > 0.001 ? clamp(sc * 1.42 - scDist * 0.16, 0.0, 1.0) : 0.0;
  float prismK = clamp(sweepBand * 0.78 + ptrFocus * 0.75 + ptrPrism * 0.65 + twinGlow * 0.62 + twinPrism * 0.55 + ringFlash * 1.15 + entFlash * 0.85 + scBurst * 0.95, 0.0, 1.45);
  float coarseK = clamp((uCoarse - 1.0) / 5.5, 0.0, 1.0);
  float dissolve = clamp((1.0 - entK) * 1.12 + ringDis * 1.18 + coarseK * 0.92 + scStagger * 1.18, 0.0, 1.0);
  float solidK = 1.0 - smoothstep(0.22, 0.72, dissolve);

  // \u50CF\u7D20\u6001\uFF1A\u4E25\u683C\u9501\u5728\u5730\u9762 4px Bayer \u683C\u4E0A\uFF08\u53EA\u5728\u8FDB\u573A\u3001\u70B9\u51FB\u6CE2\u3001\u6362\u9762\u7C97\u5316\u53CA 14\xB0 \u5149\u5E26\u4F59\u97F5\u65F6\u51FA\u73B0\u2014\u2014\u9759\u606F\u8FB9\u7F18 100% \u9510\u5229\u5E72\u51C0\uFF09
  float kStep = max(1.0, floor(uCoarse + 0.5));
  float cellPx = uCell * kStep;
  vec2 cellId = floor(fc / cellPx);
  vec2 cellCenterFc = (cellId + 0.5) * cellPx;
  vec2 cellYs = vec2(cellCenterFc.x, uRes.y - cellCenterFc.y);
  vec2 uvCell = (cellYs - uBox.xy) / max(uBox.zw, vec2(1.0));
  float bay = bayer(cellId);
  float cellRand = h12(cellId + floor(uTime * 1.2) * 0.017);
  float cellFlow = dec(texture(uF, clamp(cellCenterFc / (uCell * uGrid), vec2(0.0), vec2(1.0))));
  vec2 inC = fract(fc / cellPx);
  float gap = step(inC.x, 1.0 / cellPx) + step(inC.y, 1.0 / cellPx);
  float cellGridAtten = 1.0 - min(gap, 1.0) * mix(0.14, 0.05, uDay);

  // \u878D\u5316\u6F02\u79FB\uFF1A\u6CBF 14\xB0 \u7EC6\u98CE\u65B9\u5411\u6563\u51FA\u51E0\u683C\uFF1B\u8FC7\u8F7D\u6563\u5F00\u65F6\u6253\u6563\u4E3A\u7F13\u6162\u65CB\u6D6E\u7684\u4E00\u56E2\u5FAE\u5C18
  float driftAmt = dissolve * 0.028 + sweepWake * 0.008;
  vec2 windDrift = vec2(0.9703, 0.2419) * driftAmt * (0.25 + cellRand * 1.15);
  float cellSeed = h12(cellId);
  float cellSeed2 = h12(cellId + vec2(41.7, 19.3));
  vec2 scOffset = vec2(0.0);
  if (sc > 0.001) {
    float ang = cellSeed * 6.2831853 + uSmooth * (0.38 + cellSeed2 * 0.42) * (cellSeed > 0.5 ? 1.0 : -1.0);
    float rad = (0.28 + cellSeed2 * 0.95) * (sc + scBurst * 0.22);
    vec2 swirl = vec2(cos(ang), sin(ang)) * rad * vec2(0.075, 0.19);
    vec2 fromClick = uvCell - uScatter.xy;
    float fcLen = max(length(fromClick * vec2(aspect, 1.0)), 0.08);
    vec2 push = normalize(fromClick + vec2(1e-4)) * (0.045 / (0.35 + fcLen)) * (sc + scBurst * 0.35) * vec2(0.65, 1.45);
    // \u8F7B\u5FAE\u5411\u6807\u9898\u4E2D\u5FC3\u62E2\u56DE\uFF0C\u4F7F\u788E\u5C18\u60AC\u6210\u677E\u6563\u7684\u4E00\u56E2\u800C\u975E\u8D34\u8FB9\u94FA\u5E73
    vec2 gather = (vec2(0.5, 0.5) - uvCell) * (0.14 * sc);
    scOffset = swirl + push + gather;
  }
  vec4 tc = texture(uTitle, clamp(uvCell - windDrift - scOffset, vec2(0.0), vec2(1.0)));
  float sdCell = (tc.g - 0.5) * 2.0;

  // \u4EC5\u5728\u4E3B\u52A8\u878D\u5316\uFF08\u8FDB\u573A / \u70B9\u51FB\u6D9F\u6F2A / \u6362\u9762 / \u8FC7\u8F7D\u6563\u5F00\uFF09\u6216 14\xB0 \u5149\u5E26\u521A\u63A0\u8FC7\u7684\u6781\u8584\u5C3E\u8FF9\u5904\u663E\u9732\u7A00\u758F\u50CF\u7D20\u5FAE\u5C18
  float phaseDust = smoothstep(0.26 + sc * 0.22, -0.18, sdCell) * (0.42 + 0.58 * (1.0 - dissolve * 0.45)) * smoothstep(0.05, 0.36, dissolve);
  float wakeSpark = smoothstep(0.24, -0.02, sdCell) * smoothstep(-0.12, 0.04, sdCell) * sweepWake * 0.42 * (1.0 - ptrFocus * 0.8) * (1.0 - sc);
  vec2 clP = (uvCell - vec2(0.5, 0.5)) * vec2(1.05, 1.35);
  float clEnv = 1.0 - smoothstep(0.18, 0.64, length(clP));
  float clTwinkle = 0.72 + 0.28 * sin(uSmooth * 2.1 + cellSeed * 19.3 + cellSeed2 * 7.1);
  float scDust = sc * clEnv * (0.34 + 0.52 * smoothstep(0.45, -0.15, sdCell)) * clTwinkle;
  float dustProb = clamp(max(max(phaseDust, wakeSpark), scDust) + ringDis * smoothstep(0.32, -0.22, sdCell) * 0.55, 0.0, 0.98);
  float dustOn = step(bay, dustProb);
  float grainA = dustOn * clamp(max(max(phaseDust * 1.15, wakeSpark * 1.45), scDust * 1.18), 0.0, 0.94) * edgeFade;
  vec3 grainNight = mix(uP[2], mix(uP[3], vec3(0.96, 0.94, 1.0), 0.5), clamp(cellFlow * 0.75 + prismK * 0.4, 0.0, 1.0));
  grainNight = mix(grainNight, uTint, 0.28) * cellGridAtten;
  vec3 grainDay = mix(vec3(0.25, 0.26, 0.40), vec3(0.48, 0.50, 0.65), cellFlow) * cellGridAtten;
  vec3 grainCol = mix(grainNight, grainDay, uDay);

  // 1) \u8F7B\u6D6E\u6298\u5C04\u5F71\uFF1A\u6781\u514B\u5236\u5730\u628A\u5B57\u6D6E\u79BB\u50CF\u7D20\u5730\u9762\uFF0C\u7EDD\u4E0D\u539A\u91CD\u810F\u9ED1
  vec2 shOff = vec2(2.0, 3.2) * uDpr / max(uBox.zw, vec2(1.0));
  float sdSh = (texture(uTitle, clamp(vUv - shOff, vec2(0.0), vec2(1.0))).g - 0.5) * 2.0;
  float shMask = (1.0 - smoothstep(-0.04, 0.32, sdSh)) * (1.0 - glyphA * solidK) * solidK;
  vec3 shCol = mix(vec3(0.015, 0.014, 0.042), vec3(0.46, 0.49, 0.62), uDay);
  float shA = shMask * mix(0.34, 0.11, uDay);

  // 2) 14\xB0 \u7269\u7406\u68F1\u955C\u8272\u6563\u5FAE\u9519\u4F4D\uFF08\u9759\u606F\u4E3A 0\uFF0C\u4EC5\u5728 14\xB0 \u6298\u5149\u5E26 / \u6307\u9488 / \u53CC A \u5171\u9E23 / \u70B9\u51FB\u6CE2\u63A0\u8FC7\u65F6\u51FA\u73B0\u900F\u660E\u8272\u6563\u91CD\u5F71\uFF09
  vec2 shearPx = vec2(0.9703, 0.2419) * prismK * (2.0 + 1.0 * ptrPrism) * uDpr / max(uBox.zw, vec2(1.0));
  float aHi = texture(uTitle, clamp(vUv + shearPx, vec2(0.0), vec2(1.0))).r;
  float aLo = texture(uTitle, clamp(vUv - shearPx, vec2(0.0), vec2(1.0))).r;
  // \u53EA\u5728\u539F\u5B57\u8F6E\u5ED3\u5916\u4FA7\u6EA2\u51FA\u7684\u5FAE\u7C73\u7EA7\u51B0\u84DD / \u66AE\u7C89\u68F1\u955C\u8272\u8FB9
  float dispCool = max(aHi - glyphA, 0.0) * smoothstep(0.10, 0.68, prismK) * solidK;
  float dispWarm = max(aLo - glyphA, 0.0) * smoothstep(0.10, 0.68, prismK) * solidK;
  vec3 dispCol = mix(
    vec3(0.68, 0.85, 1.0) * dispCool + vec3(0.98, 0.74, 0.90) * dispWarm,
    vec3(0.38, 0.58, 0.88) * dispCool + vec3(0.76, 0.46, 0.68) * dispWarm,
    uDay
  ) * mix(0.64, 0.42, uDay);
  float dispA = clamp((dispCool + dispWarm) * mix(0.48, 0.30, uDay), 0.0, 0.65);

  // 3) \u5E73\u76F4\u5EFA\u7B51\u6676\u9762\uFF08\u5F7B\u5E95\u544A\u522B\u5706\u6DA6\u5851\u6599\u6D6E\u96D5\uFF01\u4EE5 14\xB0 / -76\xB0 \u6298\u9762\u5207\u51FA\u4E0E\u4E09\u9897\u6C34\u6676\u540C\u6E90\u7684\u786C\u6717\u6298\u5149\u5E73\u9762\uFF09
  float fA = sin(s14 * 6.8 + n14 * 1.9 + charId * 1.37);
  float fB = sin(s14 * 3.1 - n14 * 5.8 - charId * 0.83);
  float facet = smoothstep(-0.018, 0.018, fA) * 0.6 + smoothstep(-0.018, 0.018, fB) * 0.4;
  // \u5185\u90E8\u6781\u7EC6\u6676\u9762\u6298\u75D5\uFF1A\u53EA\u5728\u68F1\u955C\u63A0\u8FC7\u6216\u6307\u9488\u60AC\u505C\u65F6\u5FAE\u5FAE\u900F\u4EAE
  float crease = (1.0 - smoothstep(0.0, 0.055, abs(fA))) + (1.0 - smoothstep(0.0, 0.055, abs(fB))) * 0.7;
  crease = clamp(crease, 0.0, 1.0) * smoothstep(0.06, 0.35, core);

  // 1px \u5EFA\u7B51\u7EA7\u8F6E\u5ED3\u68F1\u7EBF\u65B9\u5411\uFF08\u4EC5\u53D6\u8F6E\u5ED3\u5916\u6CBF 1.5px\uFF0C\u4E0D\u81A8\u5316\u5B57\u5E72\uFF09
  vec2 grad = vec2(
    texture(uTitle, vUv + vec2(uTexel.x * 1.15, 0.0)).g - texture(uTitle, vUv - vec2(uTexel.x * 1.15, 0.0)).g,
    texture(uTitle, vUv + vec2(0.0, uTexel.y * 1.15)).g - texture(uTitle, vUv - vec2(0.0, uTexel.y * 1.15)).g
  );
  vec2 gDir = normalize(grad + vec2(1e-5));
  float rimLit = clamp(0.48 + dot(gDir, normalize(vec2(-0.52, -0.85))) * 0.52, 0.0, 1.0);
  // \u6781\u7A84 1.2px \u5EFA\u7B51\u68F1\u8FB9\u63A9\u7801
  float rimLine = (1.0 - smoothstep(0.0, 0.16, core)) * smoothstep(0.12, 0.92, glyphA);

  // \u590D\u7528\u5E95\u5C42\u6D41\u5149\u573A uF \u505A\u53CC\u7EBF\u6027\u73BB\u7483\u6298\u5C04\uFF08\u5B57\u5185\u4E16\u754C\u6C38\u8FDC\u6BD4\u50CF\u7D20\u5730\u9762\u66F4\u5E73\u6ED1\u901A\u900F\uFF09
  vec2 baseUv = fc / (uCell * uGrid);
  vec2 facetOff = vec2(facet - 0.5, 0.5 - facet) * 0.018 + vec2(0.9703, -0.2419) * (0.010 * prismK);
  float sep = 0.24 + 0.45 * prismK;
  float vr = dec(texture(uF, clamp(baseUv + facetOff * (1.0 + sep), vec2(0.0), vec2(1.0))));
  float vg = dec(texture(uF, clamp(baseUv + facetOff, vec2(0.0), vec2(1.0))));
  float vb = dec(texture(uF, clamp(baseUv + facetOff * (1.0 - sep), vec2(0.0), vec2(1.0))));
  vec3 refr = vec3(ramp(vr).r, ramp(vg).g, ramp(vb).b);

  // 14\xB0 \u53D1\u4E1D\u6298\u5149\u5203\uFF08\u4EC5\u5728\u5B57\u5F62\u5185\u90E8\u95EA\u8FC7\uFF0C\u547C\u5E94\u4E0B\u65B9\u659C\u7EBF\uFF09
  float razorSweep = exp(-pow(sweepDist * 48.0, 2.0)) * sweepWin * 0.72;
  float razorPtr = exp(-pow(ptrSlantDist * 52.0, 2.0)) * ptrFocus * 0.68;
  float razorTwin = exp(-pow(twinAxis * 52.0, 2.0)) * twinGlow * 0.58;
  float razor = clamp(razorSweep + razorPtr + razorTwin + ringFlash * 0.85, 0.0, 1.3);

  // \u591C\u9762\uFF1A\u6708\u767D\u6E05\u900F\u78E8\u7802\u6C34\u6676\u677F\uFF0C\u5185\u91CC\u6D41\u52A8\u5E73\u6ED1\u5FAE\u5149\u4E0E\u5E73\u76F4 14\xB0 \u6676\u9762\uFF0C\u56DB\u5468\u9576 1px \u5EFA\u7B51\u94F6\u68F1
  vec3 flowNight = mix(vec3(0.70, 0.67, 0.86), mix(uP[3], vec3(0.99, 0.97, 1.0), 0.58), smoothstep(0.05, 0.92, vg));
  vec3 cNight = mix(vec3(0.905, 0.885, 0.955), flowNight * mix(vec3(1.0), uTint, 0.48), 0.28 + 0.22 * prismK);
  // \u5E73\u76F4\u6676\u9762\u660E\u6697\uFF08\u514B\u5236\u3001\u5E72\u51C0\u3001\u50CF\u5207\u5272\u51B0\u6676\uFF09
  cNight *= 0.93 + 0.13 * facet;
  cNight += refr * (0.12 + 0.18 * prismK);
  // \u5185\u90E8\u6298\u75D5\u5FAE\u5149 + 14\xB0 \u5149\u5203
  cNight += mix(vec3(0.95, 0.92, 1.0), uTint, 0.35) * (crease * (0.06 + 0.26 * prismK) + razor * 0.38);
  // 1px \u8F6E\u5ED3\u94F6\u68F1\uFF08\u8FCE\u5149\u9762\u6781\u4EAE\uFF0C\u80CC\u5149\u9762\u6536\u6210\u6DE1\u66AE\u7D2B\uFF09
  vec3 rimNight = mix(mix(uP[2], uTint, 0.45), vec3(1.0, 0.99, 1.0), clamp(rimLit * 0.85 + prismK * 0.45, 0.0, 1.0));
  cNight = mix(cNight, rimNight, rimLine * clamp(0.32 + 0.48 * rimLit + 0.25 * prismK, 0.0, 0.92));
  cNight = cNight / (vec3(1.0) + max(cNight - vec3(0.90), vec3(0.0)) * 0.6);

  // \u663C\u9762\uFF1A\u58A8\u66DC\u6E05\u900F\u51B0\u6676\uFF0C\u5B57\u82AF\u6781\u6DF1\u4EE5\u4FDD\u4F4F\u51CC\u5389\u53EF\u8BFB\u6027\uFF0C\u5E73\u76F4\u6676\u9762\u4E0E 1px \u94F6\u96FE\u68F1\u900F\u51FA\u6668\u5149\u901A\u900F\u611F
  vec3 cDay = vec3(0.105, 0.098, 0.165);
  vec3 dayFlow = mix(vec3(0.24, 0.26, 0.40), refr * 0.56 + uTint * 0.18, 0.52);
  cDay = mix(cDay, dayFlow, 0.18 + 0.16 * facet + 0.22 * prismK);
  cDay += mix(vec3(0.88, 0.91, 1.0), uTint, 0.30) * (crease * (0.05 + 0.22 * prismK) + razor * 0.36);
  vec3 rimDay = mix(vec3(0.16, 0.15, 0.26), vec3(0.95, 0.96, 1.0), smoothstep(0.38, 0.95, rimLit + prismK * 0.38));
  cDay = mix(cDay, rimDay, rimLine * clamp(0.28 + 0.46 * rimLit + 0.25 * prismK, 0.0, 0.84));

  vec3 bodyCol = mix(cNight, cDay, uDay);
  float bodyA = glyphA * solidK;

  // 4) i \u9876\u56DB\u8292\u6676\u661F\u7684\u67D4\u548C\u661F\u6838\u5FAE\u5149\uFF08\u53BB\u6389\u5341\u5B57\u5C04\u7EBF\uFF0C\u53EA\u7559\u661F\u6838\u672C\u8EAB\u7684\u901A\u900F\u547C\u5438\u611F\uFF09
  vec2 idPx = (vUv - uDot.xy) * uBox.zw / max(uDpr, 1.0);
  float dotSweep = exp(-pow(((uDot.x * 0.9703 + uDot.y * 0.2419) - sweepPos) * 6.5, 2.0)) * sweepWin;
  float starAmp = clamp(0.16 + 0.08 * sin(uSmooth * 1.45) + dotSweep * 0.75 + uDot.z * 0.9 + uDot.w * 0.7 + ringFlash * 0.65, 0.0, 1.5);
  float coreStar = exp(-dot(idPx, idPx) * 0.065) * starAmp * solidK * entK;
  vec3 starTint = mix(mix(vec3(1.0, 0.98, 1.0), uTint, 0.25), vec3(0.46, 0.38, 0.74), uDay);
  float starA = clamp(coreStar * mix(0.68, 0.42, uDay), 0.0, 0.85);

  // \u9884\u4E58 alpha \u4ECE\u5E95\u5230\u9876\u5408\u6210\uFF1A\u8F7B\u6D6E\u5F71 \u2192 \u50CF\u7D20\u5FAE\u5C18 \u2192 14\xB0 \u8272\u6563\u91CD\u5F71 \u2192 \u5E73\u76F4\u6C34\u6676\u672C\u4F53 \u2192 i \u70B9\u661F\u8292
  vec3 premul = shCol * shA;
  float outA = shA;

  premul = grainCol * grainA + premul * (1.0 - grainA);
  outA = grainA + outA * (1.0 - grainA);

  premul = dispCol + premul * (1.0 - dispA);
  outA = clamp(dispA + outA * (1.0 - dispA), 0.0, 1.0);

  premul = bodyCol * bodyA + premul * (1.0 - bodyA);
  outA = bodyA + outA * (1.0 - bodyA);

  premul += starTint * starA;
  outA = clamp(outA + starA * 0.35, 0.0, 1.0);

  o = vec4(premul * visA, outA * visA);
}`;function Re(o,e,t){let r=o.createShader(e);if(o.shaderSource(r,t),o.compileShader(r),!o.getShaderParameter(r,o.COMPILE_STATUS))throw new Error(o.getShaderInfoLog(r)+`
`+t);return r}function J(o,e,t){let r=o.createProgram();if(o.attachShader(r,Re(o,o.VERTEX_SHADER,e)),o.attachShader(r,Re(o,o.FRAGMENT_SHADER,t)),o.bindAttribLocation(r,0,"p"),o.linkProgram(r),!o.getProgramParameter(r,o.LINK_STATUS))throw new Error(o.getProgramInfoLog(r));let u={},T=o.getProgramParameter(r,o.ACTIVE_UNIFORMS);for(let c=0;c<T;c++){let d=o.getActiveUniform(r,c).name.replace(/\[0\]$/,"");u[d]=o.getUniformLocation(r,d)}return{p:r,u}}var Je=[];for(let o=0;o<16;o++)Je.push([0,1,2,3].map(e=>o>>e&1?1:-1));var Qe=[];for(let o=0;o<16;o++)for(let e=0;e<4;e++)o>>e&1||Qe.push([o,o|1<<e,e]);var Ze=[];for(let o=0;o<4;o++)for(let e of[-1,1])Ze.push([o,e]);var yt=[[1,-1,0,0].map(o=>o/Math.SQRT2),[1,1,-2,0].map(o=>o/Math.sqrt(6)),[1,1,1,-3].map(o=>o/Math.sqrt(12))];var we={home:[[.027,.038,.075],[.065,.098,.19],[.3,.29,.5],[.94,.86,.87]],articles:[[.027,.038,.075],[.062,.098,.18],[.33,.31,.4],[.98,.89,.78]],moments:[[.034,.036,.078],[.085,.095,.195],[.4,.27,.42],[.98,.82,.86]],projects:[[.022,.04,.075],[.05,.112,.19],[.19,.34,.47],[.84,.93,.98]]},De={home:[.24,.8],articles:[.34,.98],moments:[.34,.98],projects:[.24,.8]},je=[[.725,.752,.848],[.828,.836,.9],[.908,.888,.922],[.974,.96,.968]];function be(o){let e=o.getContext("webgl2",{antialias:!0,alpha:!1,premultipliedAlpha:!0});if(!e)throw new Error("webgl2");let t=J(e,ne,ze),r=J(e,ne,Oe),u=J(e,He,Ke),T=J(e,ne,We),c=J(e,Ye,Ve),d=e.createTexture();e.bindTexture(e.TEXTURE_2D,d),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);let R=0,m=0;function y(i,D,b){R=D,m=b,e.bindTexture(e.TEXTURE_2D,d),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,D,b,0,e.RGBA,e.UNSIGNED_BYTE,i)}let p=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,p),e.bufferData(e.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,0,1,1,0,1]),e.STATIC_DRAW);let A=e.createTexture();e.bindTexture(e.TEXTURE_2D,A),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);let M=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,M),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let F=e.createTexture(),W=e.createFramebuffer(),n=0,v=0,l=new Map;function x(i,D){let b=l.get(i);if(b){for(let[I,B]of[[b.bP,D.P],[b.bB,D.B]])e.bindBuffer(e.ARRAY_BUFFER,I),e.bufferData(e.ARRAY_BUFFER,B,e.DYNAMIC_DRAW);b.n=D.n;return}let h=e.createVertexArray();e.bindVertexArray(h);let P=[];for(let[I,B]of[["aP",D.P],["aB",D.B]]){let Y=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,Y),e.bufferData(e.ARRAY_BUFFER,B,e.STATIC_DRAW);let V=e.getAttribLocation(u.p,I);e.enableVertexAttribArray(V),e.vertexAttribPointer(V,3,e.FLOAT,!1,0,0),P.push(Y)}e.bindVertexArray(null),l.set(i,{vao:h,n:D.n,bP:P[0],bB:P[1]})}let f={dpr:1,cell:4,cellPx:4};function g(i=1){f.dpr=Math.min(devicePixelRatio||1,2)*i;let D=Math.round(innerWidth*f.dpr),b=Math.round(innerHeight*f.dpr);(o.width!==D||o.height!==b)&&(o.width=D,o.height=b,o.style.height=innerHeight+"px"),f.cellPx=Math.max(2,Math.round(f.cell*f.dpr));let h=Math.ceil(D/f.cellPx)+1,P=Math.ceil(b/f.cellPx)+1;(h!==n||P!==v)&&(n=h,v=P,e.bindTexture(e.TEXTURE_2D,F),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,n,v,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.bindFramebuffer(e.FRAMEBUFFER,W),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,F,0),e.bindFramebuffer(e.FRAMEBUFFER,null))}let _=new Float32Array(12);function C(i){g(i.q);let D=o.width,b=o.height,h=f.dpr,P=f.cellPx;for(let a=0;a<4;a++)for(let L=0;L<3;L++)_[a*3+L]=i.night[a*3+L]+(je[a][L]-i.night[a*3+L])*i.day;e.bindVertexArray(null),e.bindFramebuffer(e.FRAMEBUFFER,W),e.viewport(0,0,n,v),e.useProgram(t.p),e.bindBuffer(e.ARRAY_BUFFER,M),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0),e.uniform2f(t.u.uGrid,n,v),e.uniform1f(t.u.uTime,i.time),e.uniform2f(t.u.uPan,i.pan[0],i.pan[1]),e.uniform3f(t.u.uHot,i.hot[0]*h/P,v-i.hot[1]*h/P,i.hot[2]),e.uniform2f(t.u.uHot2,i.mouse[0]*h/P,v-i.mouse[1]*h/P),e.uniform3fv(t.u.uPlace,i.place),e.uniform1f(t.u.uGain,i.gain),e.uniform3f(t.u.uQuiet,i.quiet[0],i.quiet[1],1-i.day),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,D,b),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.useProgram(r.p),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,F),e.uniform1i(r.u.uF,0),e.uniform2f(r.u.uRes,D,b),e.uniform2f(r.u.uGrid,n,v),e.uniform1f(r.u.uCell,P),e.uniform1f(r.u.uCoarse,i.coarse),e.uniform1f(r.u.uLv,7+i.day*3),e.uniform1f(r.u.uDay,i.day),e.uniform1f(r.u.uDpr,h),e.uniform3fv(r.u.uP,_),e.uniform1f(r.u.uVeil,i.veil);let I=i.wash||[0,0,0,0],B=i.washAt||[0,0,1];e.uniform4f(r.u.uWash,I[0],I[1],I[2],I[3]),e.uniform3f(r.u.uWashAt,B[0]*h,B[1]*h,B[2]*h);let Y=i.glass.slice(0,12),V=new Float32Array(48),ge=new Float32Array(48);if(Y.forEach((a,L)=>{V.set([a.x*h,a.y*h,a.w*h,a.h*h],L*4),ge.set([(a.r??2)*h,a.a??1,a.fill??.6,0],L*4)}),e.uniform1i(r.u.uN,Y.length),e.uniform4fv(r.u.uR,V),e.uniform4fv(r.u.uRs,ge),e.drawArrays(e.TRIANGLES,0,3),i.under&&(e.enable(e.BLEND),e.useProgram(T.p),e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,A),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,i.under),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.uniform1i(T.u.uO,1),e.uniform2f(T.u.uRes,D,b),e.uniform1f(T.u.uCell,P),e.uniform1f(T.u.uDay,i.day),i.day<.999&&(e.blendFunc(e.ONE,e.ONE),e.uniform1f(T.u.uMul,0),e.drawArrays(e.TRIANGLES,0,3)),i.day>.001&&(e.blendFunc(e.DST_COLOR,e.ZERO),e.uniform1f(T.u.uMul,1),e.drawArrays(e.TRIANGLES,0,3)),e.activeTexture(e.TEXTURE0),e.disable(e.BLEND)),i.title&&R>0&&m>0&&i.title.alpha>.002){let a=i.title;e.disable(e.DEPTH_TEST),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.useProgram(c.p),e.bindVertexArray(null),e.bindBuffer(e.ARRAY_BUFFER,p),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,F),e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,d),e.uniform1i(c.u.uF,0),e.uniform1i(c.u.uTitle,2),e.uniform2f(c.u.uRes,D,b),e.uniform2f(c.u.uGrid,n,v),e.uniform1f(c.u.uCell,P),e.uniform1f(c.u.uCoarse,i.coarse),e.uniform1f(c.u.uDay,i.day),e.uniform1f(c.u.uDpr,h),e.uniform1f(c.u.uTime,i.time),e.uniform1f(c.u.uSmooth,a.smooth),e.uniform3fv(c.u.uP,_),e.uniform4f(c.u.uBox,a.x*h,a.y*h,a.w*h,a.h*h),e.uniform2f(c.u.uTexel,1/R,1/m),e.uniform2f(c.u.uEnter,a.enter,a.alpha),e.uniform4f(c.u.uPtr,a.ptr[0],a.ptr[1],a.ptr[2],a.ptr[3]),e.uniform4fv(c.u.uPulse,a.pulses),e.uniform4f(c.u.uScatter,a.scatter[0],a.scatter[1],a.scatter[2],a.scatter[3]),e.uniform4f(c.u.uDot,a.dot[0],a.dot[1],a.dot[2],a.dot[3]),e.uniform3f(c.u.uTint,a.tint[0],a.tint[1],a.tint[2]),e.drawArrays(e.TRIANGLES,0,6),e.activeTexture(e.TEXTURE0),e.disable(e.BLEND)}if(i.crystals.length){e.enable(e.DEPTH_TEST),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.useProgram(u.p),e.uniform1i(u.u.uF,0),e.uniform2f(u.u.uRes,D,b),e.uniform2f(u.u.uGrid,n,v),e.uniform1f(u.u.uCell,P),e.uniform1f(u.u.uDay,i.day),e.uniform1f(u.u.uDpr,h),e.uniform3fv(u.u.uP,_);for(let a of i.crystals){if(a.a<.004||a.size<.5)continue;let L=l.get(a.mesh);L&&(e.clear(e.DEPTH_BUFFER_BIT),e.uniformMatrix3fv(u.u.uRot,!0,a.rot),e.uniform3f(u.u.uC,a.x*h,a.y*h,a.size*h),e.uniform3f(u.u.uCtr,a.x*h,b-a.y*h,a.size*h),e.uniform1f(u.u.uA,a.a),e.uniform3fv(u.u.uTint,a.tint),e.uniform1f(u.u.uGlow,a.glow||0),e.bindVertexArray(L.vao),e.drawArrays(e.TRIANGLES,0,L.n))}e.bindVertexArray(null)}}return{draw:C,mesh:x,setTitleTexture:y,state:f}}var $e=`#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`,et=`#version 300 es
precision highp float;
uniform sampler2D uG; uniform vec2 uR; uniform float uD, uE, uX, uH, uDay, uSeed; uniform vec2 uO; uniform int uM; uniform float uK;
out vec4 o;
const float A = 0.24435; // 14\xB0
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 G(vec2 p){ vec2 u = p / uR; u = 1. - abs(1. - mod(u, 2.)); return texture(uG, vec2(u.x, 1. - u.y)).rgb; } // \u753B\u5E03 px\uFF0Cy \u671D\u4E0B\uFF1B\u51FA\u754C\u955C\u50CF
vec3 night(){ return vec3(.027,.038,.075); }

/* \u8680 */
vec3 eclipse(vec2 f){
  vec2 C = uR * vec2(.5, .47), c = mix(uO, C, smoothstep(0., 1., uE));
  float Rh = min(uR.x * .43, uR.y * .33), R = Rh * pow(uE, 1.25) * (1. + .012 * sin(uH * 1.1)) + length(uR) * pow(uX, 2.2) * .75;
  float cs = 4. * uD; vec2 fq = (floor(f / cs) + .5) * cs;
  vec2 p = f - c, pq = fq - c; float r = length(p), rq = length(pq); R = max(R, .5);
  float an = atan(pq.y, pq.x), dq = (rq - R) / (Rh * uE + 1.), fl = .5; vec3 col = vec3(0.);
  bool deep = r < R - 14. * uD; // \u76D8\u5FC3\uFF1A\u540E\u9762\u7684\u90FD\u770B\u4E0D\u89C1\uFF0C\u4E0D\u7B97
  if (uX > 0. || (!deep && dq < 2.5)) {
    fl = ns(vec2(an * 9. + 40., dq * 2.4 - uH * .35 - uE * 5.)) * .6 + ns(vec2(an * 26., dq * 5. - uH * .7 - uE * 9.)) * .4;
    fl *= smoothstep(-3.2, -2.9, an) * smoothstep(3.2, 2.9, an) * .25 + .75; }
  if (!deep) {
    // \u5149\u7EBF\u7ED5\u8FC7\u5B83\u5F2F\u6298\uFF1B\u8D8A\u8FD1\u5F2F\u5F97\u8D8A\u5389\u5BB3\uFF0C\u8FD8\u5E26\u4E00\u70B9\u65CB
    float bend = R * R / max(r, 1.), tw = .55 * uE * exp(-(r - R) / (R * .9 + 1.));
    col = G(c + rot(tw + uH * .02 * uE) * (p / max(r, 1.)) * (r - bend * .92));
    col *= mix(vec3(1.), mix(vec3(.42,.42,.55), vec3(.80,.79,.90), uDay), uE * smoothstep(R * 3.4, R, r));
    // \u5149\u5195\uFF1A\u6781\u5750\u6807\u91CC\u4E00\u683C\u683C\u5F80\u5916\u6D41\u7684\u5149\uFF0C\u843D\u5728\u50CF\u7D20\u683C\u4E0A
    float side = .55 + .45 * cos(an + A * 2.6);
    float cor = exp(-max(dq, 0.) * (3.1 - 1.3 * side)) * (.25 + 1.15 * fl * fl * 1.7) * (.45 + .75 * side);
    float lv = floor(cor * 9. + bay(floor(f / cs)) - .3) / 9.;
    vec3 hot = mix(vec3(.56,.50,.93), vec3(1.,.95,.96), smoothstep(.25, 1., lv));
    vec3 glowN = col + hot * max(lv, 0.) * uE, glowD = mix(col, mix(vec3(.60,.56,.80), vec3(1.), smoothstep(.2, .9, lv)), clamp(lv, 0., 1.) * uE);
    col = mix(glowN, glowD, uDay);
  }
  // \u8FB9\uFF1A\u6781\u7EC6\u7684\u4E00\u5708\uFF0C\u4E09\u8272\u7565\u5FAE\u9519\u5F00\uFF1B\u4E00\u4FA7\u6709\u4E00\u7C92\u6700\u4EAE\u7684\u5149
  float w = 1.3 * uD, ang = atan(p.y, p.x), sd = pow(.5 + .5 * cos(ang + A * 2.6), 2.);
  vec3 rim = vec3(exp(-abs(r - R - w) / w), exp(-abs(r - R) / w), exp(-abs(r - R + w) / w));
  float in_ = 1. - smoothstep(-uD, uD, r - R);
  vec3 body = mix(vec3(.012,.016,.034), vec3(.955,.950,.975), uDay);
  body += mix(vec3(.10,.09,.19), vec3(-.10,-.11,-.05), uDay) * pow(clamp(r / R, 0., 1.), 7.) * (.35 + sd);
  col = mix(col, body, in_);
  col += rim * (.25 + 1.1 * sd) * uE * mix(1., .5, uDay);
  vec2 bp = f - c - R * vec2(cos(A * 2.6), -sin(A * 2.6)); float b = length(bp);
  col += vec3(1.,.97,1.) * uE * uE * (1. - uX) * (exp(-b / (5. * uD)) + .35 * exp(-b / (26. * uD))) * mix(1., .6, uDay);
  // \u5316\u767D\uFF1A\u5149\u4ECE\u8FB9\u4E0A\u5F80\u91CC\u704C\u3001\u5F80\u5916\u6F2B\uFF0C\u4E0D\u662F\u6574\u7247\u63D0\u7070
  float dw = rq < R ? 1. - rq / R : (rq - R) / (length(uR) * .5), wv = clamp((uX * 1.55 - dw) * 5. - .15 + (fl - .5) * .9, 0., 1.);
  wv = clamp(floor(wv * 8. + bay(floor(f / cs)) - .1) / 8., 0., 1.) * step(.001, uX);
  col = mix(col, mix(mix(vec3(.50,.45,.88), vec3(.80,.77,.95), uDay), vec3(1.), wv), smoothstep(0., .45, wv));
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}

/* \u5149\u9699 */
vec3 slit(vec2 f){
  vec2 C = uR * vec2(.5, .47), d = vec2(cos(A), sin(A)), n = vec2(-d.y, d.x);
  float a = smoothstep(.0, .42, uE), op = smoothstep(.26, 1., uE);
  vec2 c = mix(uO, C, op); vec2 p = f - c; float s = dot(p, n), l = dot(p, d);
  float wh = min(uR.y * .235, 230. * uD), W = wh * pow(op, 1.4) * (1. + .025 * sin(uH * .9)) + length(uR) * pow(uX, 2.) * .8;
  float len = a * length(uR) * 1.1, on = 1. - smoothstep(len * .7, len + 1., abs(l - dot(uO - c, d)));
  float sg = s < 0. ? -1. : 1., e = abs(s) - W;
  // \u4E24\u8FB9\u7684\u5730\u9762\u5404\u81EA\u9000\u5F00\uFF0C\u5E76\u6CBF\u7740\u90A3\u9053\u7EBF\u9519\u52A8
  vec3 col = vec3(1.); float shut = step(op, .004);
  if (e > -4. * uD || shut > 0.) { col = G(f - n * sg * W * .92 - d * sg * W * .55);
  col *= 1. - .45 * op * (1. - uDay * .6) * exp(-max(e, 0.) / (uR.y * .5));
  // \u6F0F\u51FA\u6765\u7684\u5149\uFF0C\u843D\u5728\u683C\u5B50\u4E0A
  float cs = 4. * uD; vec2 fq = (floor(f / cs) + .5) * cs - c; float eq = abs(dot(fq, n)) - W, lq = dot(fq, d);
  float ray = .55 + .75 * ns(vec2(lq / (70. * uD) + sg * uH * .16, sg * 3. + uH * .1)) * ns(vec2(lq / (19. * uD), 7. + sg * 5.));
  float sp = exp(-max(eq, 0.) / (uD * (10. + 120. * op))) * ray * on * (.35 + .65 * a);
  float lv = max(floor(sp * 9. + bay(floor(f / cs)) - .3) / 9., 0.);
  vec3 tint = mix(vec3(.58,.52,.95), vec3(1.,.95,.95), smoothstep(.2, .9, lv));
  col = mix(col + tint * lv * .95, mix(col, mix(vec3(.72,.68,.90), vec3(1.), smoothstep(.1,.8,lv)), lv), uDay); }
  // \u95E8\u91CC\uFF1A\u987A\u7740\u90A3\u9053\u7EBF\u6D41\u8FC7\u53BB\u7684\u5149\uFF0C\u6697\u4E00\u70B9\u7684\u957F\u6761\u662F\u8FD8\u6CA1\u6563\u5F00\u7684\u5F71\u5B50
  if (e < 4. * uD && shut < 1.) { float q = s / max(W, 1.);
  float st = ns(vec2(l / (520. * uD) - uH * .32 - uE * 3. - uX * 5., s / (34. * uD))) * .72 + ns(vec2(l / (210. * uD) - uH * .55 - uE * 5. - uX * 7., s / (11. * uD))) * .28;
  vec3 in_ = mix(vec3(.985,.975,.995), vec3(.83,.81,.95), smoothstep(.58, .92, st) * (.12 + .88 * q * q) * (1. - uX)); // \u4E2D\u95F4\u8BA9\u7ED9\u5B57\uFF0C\u53EA\u5728\u4E24\u8FB9\u7A00\u7A00\u6D41\u8FC7\u51E0\u9053
  in_ = mix(in_, vec3(.86,.83,.97), pow(clamp(abs(q), 0., 1.), 5.) * .5);
  float aa = uD; vec3 k = vec3(1. - smoothstep(-aa, aa, e - 1.6 * uD * op), 1. - smoothstep(-aa, aa, e), 1. - smoothstep(-aa, aa, e + 1.6 * uD * op));
  col = mix(col, in_, k); }
  col += on * a * exp(-abs(e) / (.8 * uD)) * mix(1., .6, uDay);
  return mix(col, vec3(1.), smoothstep(.25, .95, uX));
}

/* \u5C42\u5C42 */
vec3 layers(vec2 f){
  const int N = 7; vec2 C = uR * vec2(.5, .47); float B = uE * 7., S = mix(.955, .868, smoothstep(.6, 1.3, uR.x / uR.y)); // \u7AD6\u5C4F\u4E0A\u9000\u5F97\u6D45\u4E00\u70B9\uFF0C\u5C0F\u7A97\u624D\u88C5\u5F97\u4E0B\u5B57
  float zoom = exp(pow(uX, 1.6) * 2.1), lastd = 1e5; vec2 hf = uR * .5; vec3 acc = vec3(0.); float T = 1.; // \u4ECE\u6700\u4E0A\u9762\u4E00\u5C42\u5F80\u4E0B\uFF0CT = \u8FD8\u80FD\u900F\u4E0B\u53BB\u591A\u5C11
  float last = pow(S, 7.), cs = 4. * uD, by = bay(floor(f / cs));
  vec2 vp = mix(uO, C, smoothstep(0., 1., uE));
  for (int i = N; i >= 1; i--){
    if (B <= float(i) - 1.) continue;
    float k = min(float(i), B), t = float(i) / 7., pk = pow(S, k), sc = pk * zoom, pop = clamp(B - float(i) + 1., 0., 1.);
    float th = A * (sin(3.14159 * t) * uE + .10 * sin(uH * .55 - t * 3.) * uE * (1. - t)) * (1. - uX);
    vec2 cc = C + (vp - C) * (1. - pk) / (1. - last) + vec2(sin(uH * .4 + t * 2.), cos(uH * .33 + t * 2.4)) * 7. * uD * uE * (1. - t);
    vec2 q = rot(-th) * (f - cc) / sc, h2 = i == N ? hf * vec2(min(1., uR.y * 1.35 / uR.x), min(1., uR.x * 2.1 / uR.y) * .82) : hf, bx = abs(q) - h2;
    float dd = max(bx.x, bx.y) * sc;
    if (i == N) { lastd = dd; // \u5C0F\u7A97\u7684\u5149\u6F2B\u5230\u5916\u9762\u51E0\u5C42\u4E0A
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
    T *= 1. - exp(-max(dd, 0.) / (26. * uD)) * pop * mix(.55, .20, uDay); // \u6BCF\u4E00\u5C42\u5728\u4E0B\u9762\u4E00\u5C42\u4E0A\u843D\u4E00\u70B9\u5F71
  }
  vec3 col = acc; if (T >= .004) col += T * G(f);
  float wv = clamp((uX * 1.5 - max(lastd, 0.) / (length(uR) * .42)) * 4. - .15, 0., 1.); wv = clamp(floor(wv * 8. + bay(floor(f / cs)) - .1) / 8., 0., 1.) * step(.001, uX);
  col = mix(col, mix(mix(vec3(.50,.45,.88), vec3(.80,.77,.95), uDay), vec3(1.), wv), smoothstep(0., .45, wv));
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}
void main(){ vec2 f = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y);
  vec3 c = uM == 0 ? eclipse(f) : uM == 1 ? slit(f) : layers(f); o = vec4(mix(G(f), c, uK), 1.); }`;function Ae(o){let e=o.getContext("webgl2"),t=(m,y)=>{let p=e.createShader(m);if(e.shaderSource(p,y),e.compileShader(p),!e.getShaderParameter(p,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(p));return p},r=t(e.VERTEX_SHADER,$e),u=[0,1,2].map(m=>{let y=e.createProgram();if(e.attachShader(y,r),e.attachShader(y,t(e.FRAGMENT_SHADER,et.replace("uniform int uM;",`const int uM = ${m};`))),e.bindAttribLocation(y,0,"aP"),e.linkProgram(y),!e.getProgramParameter(y,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(y));return{p:y,u:Object.fromEntries(["uG","uR","uD","uE","uX","uH","uDay","uO","uK"].map(p=>[p,e.getUniformLocation(y,p)]))}}),T=e.createBuffer(),c=e.createTexture(),d=0,R=0;return e.bindBuffer(e.ARRAY_BUFFER,T),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),m=>{let{p:y,u:p}=u[m.m];if(e.bindVertexArray(null),e.bindFramebuffer(e.FRAMEBUFFER,null),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,c),d!==o.width||R!==o.height){d=o.width,R=o.height,e.texImage2D(e.TEXTURE_2D,0,e.RGB8,d,R,0,e.RGB,e.UNSIGNED_BYTE,null);for(let[A,M]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE],[e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE]])e.texParameteri(e.TEXTURE_2D,A,M)}e.copyTexSubImage2D(e.TEXTURE_2D,0,0,0,0,0,d,R),e.viewport(0,0,d,R),e.useProgram(y),e.bindBuffer(e.ARRAY_BUFFER,T),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0),e.uniform1i(p.uG,0),e.uniform2f(p.uR,d,R),e.uniform1f(p.uD,m.dpr),e.uniform1f(p.uE,m.e),e.uniform1f(p.uX,m.x),e.uniform1f(p.uH,m.h),e.uniform1f(p.uDay,m.day),e.uniform2f(p.uO,m.o[0]*m.dpr,m.o[1]*m.dpr),e.uniform1f(p.uK,m.k??1),e.drawArrays(e.TRIANGLES,0,3),e.bindTexture(e.TEXTURE_2D,null)}}var tt=`#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`,ot=`#version 300 es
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
  vec2 g = (f - C) / c + uRing;                       // \u7D20\u6750\u91CC\u7684\u683C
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
  // \u505C\u7740\u65F6\uFF1A\u5149\u4ECE\u73AF\u91CC\u4E00\u5708\u5708\u6F2B\u51FA\u6765\uFF0C\u73AF\u91CC\u9762\u4EAE\u4E00\u70B9\uFF1B\u591C\u91CC\u7684\u661F\u4E00\u95EA\u4E00\u95EA
  float w = r - mod(uH * .36, 4.2) - .9; up += mix(.10, .12, uDay) * exp(-w * w * 110.) * on * smoothstep(3.6, 1., r);
  up += (1. - smoothstep(.86, .93, r)) * mix(.05, .10, uDay) * (.8 + .2 * sin(uH * .9)) * on;
  if (up > .004) col = max(col, snap(col + up + (b - .5) * .16 * min(1., up * 14.)));
  if (uDay < .5 && cell.y < uRing.y && dot(I(cell, 0.), vec3(.333)) > .86) { float tw = sin(uH * (1.2 + 2. * h21(floor(cell / 3.))) + 40. * h21(floor(cell / 3.) + 9.)); if (tw < -.35) col = uP[4]; }
  col = mix(col, lite, flip * (.35 + .5 * h21(floor(g / s) + 3.)));
  // \u524D\u5F80\uFF1A\u5F80\u73AF\u91CC\u8D70\uFF0C\u5149\u4ECE\u73AF\u5FC3\u6D8C\u51FA\u6765
  float wv = clamp((pow(uX, 1.7) * 2.3 - r * .62) * 2.4, 0., 1.); wv = wv > .97 ? 1. : clamp(floor(wv * 8. + b - .1) / 8., 0., 1.);
  col = mix(col, vec3(1.), wv);
  return mix(col, vec3(1.), smoothstep(.80, .98, uX));
}
void main(){ vec2 f = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y); o = vec4(mix(G(f), scene(f), uK), 1.); }`,fe=["1d1a2b","3a3350","5c5378","82799e","a8a1bf","cdc8db","ece9f2","fbf9f7","6e4f66","a8798c","d9aab5","f3d6d6","8fa3c7","c3d1e6","ead7a0","86b5a5"].flatMap(o=>[0,2,4].map(e=>parseInt(o.slice(e,e+2),16)/255));function Pe(o,e){let t=o.getContext("webgl2"),r=(n,v)=>{let l=t.createShader(n);if(t.shaderSource(l,v),t.compileShader(l),!t.getShaderParameter(l,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(l));return l},u=t.createProgram();if(t.attachShader(u,r(t.VERTEX_SHADER,tt)),t.attachShader(u,r(t.FRAGMENT_SHADER,ot)),t.bindAttribLocation(u,0,"aP"),t.linkProgram(u),!t.getProgramParameter(u,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(u));let T=new Proxy({},{get:(n,v)=>n[v]??=t.getUniformLocation(u,v)}),c=t.createBuffer(),d=t.createTexture(),R=0,m=0;t.bindBuffer(t.ARRAY_BUFFER,c),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW);let y=(n,v)=>{for(let[l,x]of[[t.TEXTURE_MIN_FILTER,n],[t.TEXTURE_MAG_FILTER,v],[t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE]])t.texParameteri(t.TEXTURE_2D,l,x)},p={},A=(n,v)=>new Promise((l,x)=>{let f=new Image;f.onload=()=>{let g=t.createTexture();t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,g),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!1),t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),t.pixelStorei(t.UNPACK_ALIGNMENT,4),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,t.RGBA,t.UNSIGNED_BYTE,f),t.generateMipmap(t.TEXTURE_2D),y(t.NEAREST_MIPMAP_NEAREST,t.NEAREST),t.bindTexture(t.TEXTURE_2D,null),p[n]=g,l()},f.onerror=x,f.src=v}),M=Promise.all(Object.entries(e).flatMap(([n,v])=>[A(n+1,v.day),A(n+0,v.night)])),F=(n,v)=>{let l=n/v<.8?"tall":"wide",x=e[l],[f,g,_]=x.ring;return{v:l,a:x,c:Math.ceil(Math.max(n/2/Math.min(f,x.w-f),v*.47/g,v*.53/(x.h-g))-.02),r:_}};return{draw:n=>{let v=o.width,l=o.height,{v:x,a:f,c:g,r:_}=F(v,l),C=p[x+(n.day>.5?1:0)];if(!C)return!1;t.bindVertexArray(null),t.bindFramebuffer(t.FRAMEBUFFER,null),t.disable(t.BLEND),t.disable(t.DEPTH_TEST),t.disable(t.CULL_FACE),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,d),(R!==v||m!==l)&&(R=v,m=l,t.texImage2D(t.TEXTURE_2D,0,t.RGB8,R,m,0,t.RGB,t.UNSIGNED_BYTE,null),y(t.LINEAR,t.LINEAR)),t.copyTexSubImage2D(t.TEXTURE_2D,0,0,0,0,0,R,m),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,C),t.viewport(0,0,R,m),t.useProgram(u),t.bindBuffer(t.ARRAY_BUFFER,c),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),t.uniform1i(T.uG,0),t.uniform1i(T.uI,1),t.uniform2f(T.uR,R,m),t.uniform2f(T.uO,n.o[0]*n.dpr,n.o[1]*n.dpr),t.uniform2f(T.uN,f.w,f.h),t.uniform2f(T.uRing,f.ring[0],f.ring[1]);for(let[i,D]of[["uD",n.dpr],["uE",n.e],["uX",n.x],["uH",n.h],["uDay",n.day],["uK",n.k??1],["uC",g],["uRr",_]])t.uniform1f(T[i],D);return t.uniform3fv(T["uP[0]"],fe),t.drawArrays(t.TRIANGLES,0,3),t.bindTexture(t.TEXTURE_2D,null),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,null),!0},loaded:M,ring:()=>{let n=o.width/innerWidth,{c:v,r:l}=F(o.width,o.height);return v*l/n}}}var rt=`#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP, 0., 1.); }`,at=`#version 300 es
precision highp float; precision highp int;
uniform sampler2D uG; uniform vec2 uN, uPan; uniform float uE, uX, uH, uT, uDay, uRs; uniform vec3 uP[16];
out vec4 o;
const float F = .866, D = 3.;                          // \u7126\u8DDD\uFF08\u7AD6\u76F4 60\xB0\uFF09\u3001\u73AF\u79BB\u955C\u5934\u591A\u8FDC
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
const mat2 R2 = mat2(.8,-.6,.6,.8);
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vn(p); p = R2 * p * 2.03 + 11.7; a *= .5; } return s; }
float flow(vec2 w){ vec2 uv = (w + uPan) * .9; float t = uT;
  vec2 q = vec2(fbm(uv + vec2(0., t*.05)), fbm(uv + vec2(5.2,1.3) - t*.04));
  vec2 r = vec2(fbm(uv + 2.*q + vec2(1.7,9.2) + t*.03), fbm(uv + 2.*q + vec2(8.3,2.8) - t*.025));
  return clamp((fbm(uv + 1.9*r) - .26) / .40, 0., 1.); }
float S;                                               // 0 \u4FEF\u770B \u2192 1 \u843D\u5730
float hgt(vec2 w){ vec2 p = (w + uPan) * .62 + 3.1; float n = .62 * vn(p) + .28 * vn(R2 * p * 2.03 + 11.7) + .07 * vn(p * 4.3 + 5.) + .012 * sin((w.y + uPan.y) * 34. + 7. * vn((w + uPan) * 2.2) + w.x * 9.);
  return S * (n - .34) * mix(.16, 1.15, smoothstep(.25, 2.6, abs(w.x))); }
float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + .5) / 16.; }
vec3 snap(vec3 c){ float b = 9.; vec3 r = c; for (int i = 0; i < 16; i++){ vec3 d = c - uP[i]; float k = dot(d, d); if (k < b) { b = k; r = uP[i]; } } return r; }
vec3 dn(int a, int b){ return mix(uP[a], uP[b], uDay); } // \u591C, \u663C
vec3 sky(vec3 d, vec2 cell){ float y = max(d.z, 0.);
  vec3 c = mix(dn(10, 7), dn(9, 11), smoothstep(0., mix(.03, .07, uDay), y));
  c = mix(c, dn(3, 13), smoothstep(mix(.02, .05, uDay), mix(.13, .30, uDay), y)); c = mix(c, dn(2, 13), smoothstep(.10, .26, y)); c = mix(c, dn(1, 5), smoothstep(.26, .62, y)); c = mix(c, dn(0, 4), smoothstep(.6, 1.1, y));
  // \u9AD8\u5904\u51E0\u9053\u5F88\u957F\u7684\u8584\u4E91\uFF0C\u548C\u5730\u9762\u662F\u540C\u4E00\u79CD\u6D41
  vec2 q = d.xy / (y + .16); float b = fbm(vec2(q.x * .38 + uT * .012, q.y * 1.15 - uH * .02) + 2. * vn(q * .5 + 4.));
  c = mix(c, mix(dn(4, 7), dn(9, 11), smoothstep(.1, .35, y)), smoothstep(.50, .74, b) * smoothstep(.02, .16, y) * mix(.42, .75, uDay));
  if (uDay < .5) { vec2 g = vec2(atan(d.x, d.y), y) * 64.; vec2 i = floor(g); float s = h12(i + 7.); vec2 at = vec2(h12(i + 1.3), h12(i + 5.1)); float r = length((fract(g) - .15 - at * .7));
    if (s > .93) c = mix(c, s > .985 ? uP[14] : uP[7], step(r, .16 + .16 * step(.97, s)) * smoothstep(.06, .2, y) * (.55 + .45 * sin(uH * (1. + s * 2.) + s * 900.))); }
  return c; }
void main(){
  vec2 cell = floor(gl_FragCoord.xy), sc = (cell + .5 - .5 * uN) / uN.y; float b = bay(cell);
  float g = 1. - exp(-uH * 1.5), e = uE * uE * (3. - 2. * uE); S = e * (.86 + .14 * g);
  // \u955C\u5934\uFF1A\u4FEF\u770B \u2192 \u62AC\u5934\u3002\u5148\u62AC\u5934\u518D\u843D\u5730\uFF0C\u843D\u5F97\u6BD4\u62AC\u5F97\u6162\u4E00\u70B9
  float pit = mix(-1.5707963, .115, 1. - pow(1. - S, 1.35)), go = pow(uX, 1.9) * (D + .5);
  float fwd = S * uH * .10 + go, low = pow(S, 1.6);
  vec3 ro = vec3(0., -.35 * S + fwd, 0.); ro.z = mix(F, .25 + hgt(ro.xy), low);
  vec3 fw = vec3(0., cos(pit), sin(pit)), upv = vec3(0., -sin(pit), cos(pit)), rd = normalize(fw * F + vec3(1,0,0) * sc.x + upv * sc.y);
  // \u73AF\uFF1A\u7ACB\u5728\u524D\u65B9\uFF0C\u5706\u5FC3\u843D\u5728\u753B\u9762 47% \u9AD8\u5904
  float R = uRs * D / F, ty = (.03 + F * tan(.115)) / (F - .03 * tan(.115)); vec3 rc = vec3(0., ro.y - go + D, 0.); rc.z = .25 + hgt(vec2(0., ro.y - go)) + D * ty - (1. - S) * 1.6;
  // \u5730\u5F62
  float t = -1., pt = 0., ph = 1.; if (rd.z < .28) { float top = .72 * S, s = ro.z > top ? max(.04, (ro.z - top) / -min(rd.z, -.0001)) : .04; pt = s; for (int i = 0; i < 52; i++){ vec3 p = ro + rd * s; if (p.z > top + .01 && rd.z > 0.) break; float k = p.z - hgt(p.xy); if (k < 0.) { t = mix(pt, s, ph / (ph - k)); break; } pt = s; ph = k; s += max(k * .7, .012 + s * .026); if (s > 20.) break; } }
  float far = t < 0. ? 1. : 1. - exp(-pow(t / 7.5, 1.6)); vec3 col = sky(rd, cell), nat = vec3(0.); float lit = 0.;
  if (t > 0.) { vec3 p = ro + rd * t; float ep = .012 + t * .006, h0 = hgt(p.xy); vec3 n = normalize(vec3(h0 - hgt(p.xy + vec2(ep,0)), h0 - hgt(p.xy + vec2(0,ep)), ep));
    vec3 L = normalize(vec3(-.13, .80, .60)); float df = clamp(dot(n, L) * 1.9 - .52, 0., 1.), sh = 1.;
    if (t < 9.) for (int i = 1; i < 6; i++){ float s = .05 * exp2(float(i) * .8); vec3 q = p + L * s; sh = min(sh, 1. + (q.z - hgt(q.xy) - .004) * 9. / s * .5); } df *= clamp(sh, 0., 1.);
    float v = far < .97 ? flow(p.xy) : .5;
    // \u73AF\u7684\u5F71\u5B50\uFF1A\u957F\u957F\u5730\u6295\u5230\u811A\u4E0B\uFF1B\u7A7F\u8FC7\u73AF\u7167\u8FDB\u6765\u7684\u90A3\u4E00\u7247\u66F4\u4EAE
    float k = (rc.y - p.y) / L.y, rg = 0.; if (k > 0.) { vec3 q = p + L * k - rc; float z = length(q.xz) / R, soft = .02 + k * .012; rg = 1. - smoothstep(1., 1. + soft * 2., z);
      df *= 1. - .85 * (1. - smoothstep(.052, .052 + soft, abs(z - 1.))) * smoothstep(9., 2., k); }
    // \u98CE\uFF1A\u5F88\u957F\u7684\u4EAE\u7EB9\u8D34\u7740\u5730\u9762\u6D41\u8FC7
    vec2 wd = p.xy + uPan; float wi = smoothstep(.74, .95, vn(vec2(dot(wd, vec2(.97,-.24)) * 1.1 - uT * .45, dot(wd, vec2(.24,.97)) * 15.))) * smoothstep(.35, .7, vn(wd * .7 - uT * .06));
    // \u6D41\u5149\u7684\u660E\u6697\u51B3\u5B9A\u662F\u7C89\u8FD8\u662F\u7D2B\uFF0C\u53D7\u5149\u51B3\u5B9A\u6DF1\u6D45
    vec3 lil = mix(dn(1, 4), dn(3, 5), smoothstep(.0, .55, df)), ros = mix(mix(uP[2], uP[8], .55), uP[10], uDay); ros = mix(ros, dn(9, 11), smoothstep(.0, .5, df));
    col = mix(lil, ros, smoothstep(mix(.50, .34, uDay), mix(.80, .62, uDay), v)); col = mix(col, dn(4, 7), smoothstep(.45, 1., df) * (.25 + .35 * smoothstep(.55, .95, v) + .35 * rg)); col = mix(col, dn(12, 7), wi * (.3 + .5 * df) * exp(-t * .22));
    // \u4E00\u5708\u5708\u4ECE\u73AF\u811A\u4E0B\u6DCC\u8FC7\u5730\u9762\u7684\u5149
    float rr = length(p.xy - rc.xy), w = rr - mod(uH * .55, 5.) - .2; col = mix(col, dn(13, 7), .55 * exp(-w * w * 90.) * smoothstep(4.6, .6, rr) * smoothstep(.9, 1., uE));
    col = mix(col, mix(dn(10, 7), dn(3, 11), mix(.7, .35, uDay)), far);
    vec2 u = p.xy / vec2(uN.x / uN.y, 1.) + .5; u = 1. - abs(1. - mod(u, 2.)); nat = textureLod(uG, u, 2.4).rgb; // \u8FD9\u4E00\u9875\u539F\u6765\u7684\u6837\u5B50
  }
  // \u73AF\u672C\u8EAB\uFF0C\u548C\u73AF\u91CC\u6F0F\u51FA\u6765\u7684\u5149
  float rp = (rc.y - ro.y) / rd.y, r = 9.; if (rd.y > .001 && rp > 0.) { vec3 p = ro + rd * rp; vec2 q = p.xz - rc.xz; r = length(q) / R; bool front = t < 0. || rp < t; float th = .052;
    if (front && S > .3) { col += (1. - smoothstep(.0, 1., r)) * mix(.05, .10, uDay); col = mix(col, dn(9, 7), exp(-max(r - 1., 0.) * 5.) * .35 * step(1., r));
      float a = (r - 1.) / th; if (abs(a) < 1.) { float sd = dot(normalize(vec2(q.x, q.y)) * a, normalize(vec2(-.8, .6))) + .35 * sqrt(1. - a * a); col = mix(dn(12, 4), dn(6, 7), smoothstep(-.35, .55, sd)); } } }
  col = snap(clamp(col + (b - .5) * mix(.10, .085, uDay), 0., 1.));
  // \u4ECE\u8FD9\u4E00\u9875\u7684\u989C\u8272\u8F6C\u6210\u90A3\u8FB9\u7684\u989C\u8272\uFF1A\u4E00\u683C\u683C\u7FFB
  if (t > 0.) { float m = clamp((S * 2.6 - .25 - 1.15 * exp(-t * .55) - .22 * vn(cell * .035)) * 2.2, 0., 1.); col = mix(nat, col, step(b, m)); }
  float wv = clamp((pow(uX, 1.7) * 2.6 - r * .62) * 2.4, 0., 1.); wv = wv > .97 ? 1. : clamp(floor(wv * 8. + b - .1) / 8., 0., 1.);
  col = mix(col, vec3(1.), wv * step(.0001, uX)); o = vec4(mix(col, vec3(1.), smoothstep(.80, .98, uX)), 1.); }`,it=`#version 300 es
precision highp float; uniform sampler2D uG, uS; uniform float uC, uK; uniform vec2 uR; out vec4 o;
void main(){ ivec2 c = ivec2(floor(gl_FragCoord.xy / uC)); o = vec4(mix(texture(uG, gl_FragCoord.xy / uR).rgb, texelFetch(uS, c, 0).rgb, uK), 1.); }`;function _e(o,e){let t=o.getContext("webgl2"),r=(l,x)=>{let f=t.createShader(l);if(t.shaderSource(f,x),t.compileShader(f),!t.getShaderParameter(f,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(f));return f},u=l=>{let x=t.createProgram();if(t.attachShader(x,r(t.VERTEX_SHADER,rt)),t.attachShader(x,r(t.FRAGMENT_SHADER,l)),t.bindAttribLocation(x,0,"aP"),t.linkProgram(x),!t.getProgramParameter(x,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(x));return{p:x,u:new Proxy({},{get:(f,g)=>f[g]??=t.getUniformLocation(x,g)})}},T=u(at),c=u(it),d=t.createBuffer(),R=t.createTexture(),m=t.createTexture(),y=t.createFramebuffer(),p=0,A=0,M=0,F=0;t.bindBuffer(t.ARRAY_BUFFER,d),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW);let W=(l,x,f,g)=>{t.bindTexture(t.TEXTURE_2D,l),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,f,g,0,t.RGBA,t.UNSIGNED_BYTE,null);for(let[_,C]of[[t.TEXTURE_MIN_FILTER,x],[t.TEXTURE_MAG_FILTER,x],[t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE]])t.texParameteri(t.TEXTURE_2D,_,C)},n=()=>Math.min(.258,.41*o.width/o.height);return{draw:l=>{let x=Math.max(1,Math.round(4*l.dpr));if(t.bindVertexArray(null),t.disable(t.BLEND),t.disable(t.DEPTH_TEST),t.disable(t.CULL_FACE),t.activeTexture(t.TEXTURE0),t.bindFramebuffer(t.FRAMEBUFFER,null),p!==o.width||A!==o.height){p=o.width,A=o.height,M=Math.ceil(p/x),F=Math.ceil(A/x),W(m,t.NEAREST,M,F),t.bindFramebuffer(t.FRAMEBUFFER,y),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,m,0),t.bindFramebuffer(t.FRAMEBUFFER,null),t.bindTexture(t.TEXTURE_2D,R),t.texImage2D(t.TEXTURE_2D,0,t.RGB8,p,A,0,t.RGB,t.UNSIGNED_BYTE,null);for(let[_,C]of[[t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_LINEAR],[t.TEXTURE_MAG_FILTER,t.LINEAR],[t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE]])t.texParameteri(t.TEXTURE_2D,_,C)}t.bindTexture(t.TEXTURE_2D,R),l.e<1&&(t.copyTexSubImage2D(t.TEXTURE_2D,0,0,0,0,0,p,A),t.generateMipmap(t.TEXTURE_2D)),t.bindBuffer(t.ARRAY_BUFFER,d),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0);let{p:f,u:g}=T;t.useProgram(f),t.bindFramebuffer(t.FRAMEBUFFER,y),t.viewport(0,0,M,F),t.uniform1i(g.uG,0),t.uniform2f(g.uN,p/x,A/x),t.uniform2f(g.uPan,l.pan[0],l.pan[1]);for(let[_,C]of[["uE",l.e],["uX",l.x],["uH",l.h],["uT",l.time],["uDay",l.day],["uRs",n()]])t.uniform1f(g[_],C);t.uniform3fv(g["uP[0]"],e),t.drawArrays(t.TRIANGLES,0,3),{p:f,u:g}=c,t.useProgram(f),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,p,A),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,m),t.uniform1i(g.uG,0),t.uniform1i(g.uS,1),t.uniform1f(g.uC,x),t.uniform2f(g.uR,p,A),t.uniform1f(g.uK,(l.k??1)*Math.min(1,l.e*14)),t.drawArrays(t.TRIANGLES,0,3),t.bindTexture(t.TEXTURE_2D,null),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,null)},ring:()=>n()*innerHeight}}var Se="data:image/png;base64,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";var Le="data:image/png;base64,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";var Fe="data:image/png;base64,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";var Ue="data:image/png;base64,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";var s=o=>document.getElementById(o),de=document.documentElement,q=(o,e=0,t=1)=>Math.max(e,Math.min(t,o)),st=be(s("g")),Me=Ae(s("g")),H=matchMedia("(prefers-reduced-motion: reduce)"),ue=Pe(s("g"),{wide:{w:480,h:270,ring:[240,143,59],day:Se,night:Le},tall:{w:180,h:320,ring:[89.5,166,59],day:Fe,night:Ue}}),re=_e(s("g"),fe),Z=1,le=.12,X=7*le,k=9*le+.26,ft=[[1,2,3,3,4,5,5,6,8],[1,2,3,5,8,12,18,26,40],[1,1,2,2,3,3,4,5,6],[1,1,1,1,1,1,1,1,1]],z=0,j=0,U=0,E="idle",w=0,ae=0,oe=40,me=performance.now(),te=null,$=!1,he=[0,0],N=1,Ee=new Set,Ce=0;var O=[],pe="raw",mt=()=>(O.length||(O=[0,1,2].sort(()=>Math.random()-.5),O.at(-1)===U&&O.reverse()),O.pop()),ee=1,Q=0,ie=0,pt=Object.getOwnPropertyDescriptor(window,"devicePixelRatio")??Object.getOwnPropertyDescriptor(Window.prototype,"devicePixelRatio"),ve=()=>pt.get.call(window),Ie=!1;Object.defineProperty(window,"devicePixelRatio",{configurable:!0,get:()=>Ie?Math.max(.8,Math.min(ve(),2)*ee):ve()});function vt(o){window.__dt==null&&(ie++,!(ie<4)&&(Q=Q*.75+(o>21?Math.min(o,34)-16.7:0)*.25,Q>8&&ee>.55&&Math.min(ve(),2)*ee>.85&&(ee*=.8,Q=0,ie=0)))}var S,ce,Te,G,xe={},xt=()=>j?"wake":"dream";function ye(o=!0){if(!S){S=new AudioContext,ce=S.createGain(),ce.gain.value=.64,ce.connect(S.destination);for(let e in SND)for(let t in SND[e])xe[e+t]=S.decodeAudioData(Uint8Array.from(atob(SND[e][t]),r=>r.charCodeAt(0)).buffer).then(r=>xe[e+t]=r)}o&&S.state!=="running"&&S.resume()}setTimeout(()=>ye(!1),60);function K(o,e=0,t={}){if(!S||s("mute").checked)return null;let r=xe[o+xt()],u=performance.now(),T=!1,c,d,R={stop(y=.05){T=!0,d&&(d.gain.cancelScheduledValues(S.currentTime),d.gain.setTargetAtTime(0,S.currentTime,y/3),c.stop(S.currentTime+y*2))}},m=y=>{if(T)return;let p=t.loop?0:(performance.now()-u)/1e3;c=S.createBufferSource(),d=S.createGain(),c.buffer=y,c.loop=!!t.loop,d.gain.value=t.in?0:1,t.in&&d.gain.linearRampToValueAtTime(1,S.currentTime+t.in),c.connect(d).connect(ce),c.start(0,e+p)};return r instanceof AudioBuffer?m(r):r.then(m),R}function Be(o){te=o,U=o.hasAttribute("data-gate")?3:mt(),document.body.dataset.fx=U;let e=o.getBoundingClientRect();he=[e.left+e.width/2,e.top+e.height/2];let t=new URL(o.href);$=U!==3&&s("once").checked&&Ee.has(t.host),s("host").replaceChildren(...(o.dataset.host||t.host.replace(/^www\./,"")).split(/(?=\.)/).flatMap((r,u)=>u?[document.createElement("wbr"),r]:[r])),s("path").textContent=U===3?"":decodeURI(t.pathname+t.search).replace(/\/$/,"")||"",s("ask").style.setProperty("--ring",(Z?re:ue).ring()+"px"),w=0,ae=0,N=1,E="in",de.classList.add("leaving"),s("page").inert=!0,s("bar").inert=!0,G?.stop(),G=K($?"full":"in"),H.matches&&(w=$?k:X,N=0)}function dt(){E="hold",s("ask").hidden=!1,s("ask").offsetWidth,s("ask").classList.add("on"),s("go").focus({preventScroll:!0}),Te=K("hold",0,{loop:!0,in:.9})}function ht(){E==="hold"&&(E="out",H.matches&&(w=k),ke(),Te?.stop(.5),G=K("out"))}function Ne(){if(!["in","hold","out"].includes(E))return;let o=$||E==="out";Te?.stop(.3),G?.stop(.06),G=o?K("full"+pe,k-w,{in:.03}):K(pe,X-w,{in:.03}),ke(),E="back"}function ke(){s("ask").classList.remove("on"),setTimeout(()=>!s("ask").classList.contains("on")&&(s("ask").hidden=!0),160)}function Et(){if(E="gone",Ee.add(new URL(te.href).host),s("real").checked){location.href=te.href;return}s("there").hidden=!1,s("there-t").textContent=s("host").textContent,s("ret").focus({preventScroll:!0})}function Ge(){s("there").hidden=!0,w=k,E="back",G?.stop(),G=K("full"+pe)}function Xe(){E="idle",w=0,de.classList.remove("leaving"),s("page").inert=!1,s("bar").inert=!1,te?.focus({preventScroll:!0}),te?.animate([{textShadow:"0 0 16px currentColor"},{textShadow:"0 0 16px transparent"}],700)}addEventListener("pageshow",o=>o.persisted&&E==="gone"&&Ge());document.addEventListener("click",o=>{let e=o.target.closest('a[href^="http"]');!e||o.button||o.ctrlKey||o.metaKey||o.shiftKey||o.altKey||(o.preventDefault(),ye(),E==="idle"&&Be(e))});addEventListener("keydown",o=>{o.key==="Escape"&&(o.preventDefault(),Ne()),o.key==="Tab"&&E==="hold"&&(o.preventDefault(),(document.activeElement===s("go")?s("stay"):s("go")).focus())});addEventListener("mousedown",o=>E==="hold"&&!o.target.closest("button")&&o.preventDefault());s("go").onclick=ht;s("stay").onclick=Ne;s("ret").onclick=Ge;s("forget").onclick=()=>Ee.clear();ue.loaded.then(()=>window.__ready=!0);for(let o of document.querySelectorAll("[data-k]"))o.onclick=()=>{Z=+o.dataset.k;for(let e of document.querySelectorAll("[data-k]"))e.setAttribute("aria-pressed",e===o)};s("gate").onclick=()=>{ye();let o=document.querySelector("[data-gate]");E==="idle"&&(Be(o),he=[innerWidth/2,innerHeight*.47])};s("face").onclick=()=>{j=1-j,de.dataset.face=j?"wake":"dream"};var Tt=o=>{let e=Math.floor(o),t=o-e;return e+1-Math.pow(1-t,3)};function qe(o){requestAnimationFrame(qe);let e=window.__dt??Math.min(E==="idle"?.05:.3,(o-me)/1e3);E==="idle"||E==="gone"?(ie=0,Q=0):vt(o-me),Ie=E!=="idle",me=o,z+=(j-z)*Math.min(1,e*5),(E==="in"||E==="out")&&(w+=e,!$&&E==="in"&&w>=X&&(w=X,dt()),w>=k&&(w=k,Et())),E==="back"&&(w-=e,w<=0&&Xe()),H.matches&&E!=="idle"&&(N=q(N+(E==="back"?-e:e)*5),E==="back"&&(w=N>0?X:0,N<=0&&Xe())),E!=="idle"&&E!=="gone"&&(ae+=e),oe+=E==="back"?-e*1.6:e;let t=q(w/le,0,9),r=q(Tt(Math.min(t,6.999))/7),u=q((w-X)/(k-X)),T=u<=0?0:q(.35*Math.min(1,(w-X)/le/2)+.65*u),c=q(1-w/.26),d=s("sheet").getBoundingClientRect();s("page").style.opacity=s("bar").style.opacity=w>0?c:"";let R=()=>st.draw({time:oe,night:we.articles.flat(),quiet:De.articles,pan:[.9+.25,-.25+.55],hot:[0,0,0],mouse:[-999,-999],day:z,coarse:H.matches?1:ft[U][Math.min(8,Math.floor(t))],veil:1,place:[1,0,0],gain:.85,glass:[{x:d.left,y:d.top,w:d.width,h:d.height,r:2,a:c,fill:.6}],crystals:[]});U===3&&Z&&w>=X&&!H.matches||R();let m=w>0;if(s("ask").style.setProperty("--ring",(Z?re:ue).ring()+"px"),!m&&Ce<3){Me({dpr:1,e:.5,x:0,h:0,day:z,o:[0,0],m:Ce++});for(let y of[.5,1])re.draw({time:oe,pan:[1.15,.3],dpr:Math.min(devicePixelRatio||1,2),e:y,x:0,h:0,day:z});R()}m&&(U===3?Z?re.draw:ue.draw:Me)({time:oe,pan:[1.15,.3],dpr:Math.min(devicePixelRatio||1,2),e:r,x:U===3?u:T,h:ae,day:z,o:he,m:U,k:H.matches?N:1}),window.__s={bag:O.length,mode:E,t:w,h:ae,m:U,q:ee}}requestAnimationFrame(qe);})();
