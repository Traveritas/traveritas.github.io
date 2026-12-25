/* ─────────────────────────────────────────────────────────────
   地面与物 · 一张画布画全站

   地面：流光场只按「格」算一次（低分辨率纹理，一格一个值），
     · 玻璃外：最近邻取格 + Bayer 抖动 + 量化 → 像素
     · 玻璃里：同一张纹理双线性取 → 平滑、干净
     同一份数据，差别只在「怎么读」。玻璃 = 插值。
   物：晶体是真的几何体，折射的也是这张纹理（双线性），所以晶体里的世界永远是清楚的。

   梦：夜色 + 12fps 步进；醒：昼色 + 平滑时间。换面时两套色板插值。
   ───────────────────────────────────────────────────────────── */

const FIELD_VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

/* 第一遍：每格一个流光值（编码进 rg 两个 8bit，双线性插值仍然线性） */
const FIELD_FS = `#version 300 es
precision highp float;
uniform vec2 uGrid;   // 格数
uniform float uTime;
uniform vec2 uPan;
uniform vec3 uHot;    // 指针 / 悬停的晶体：x, y（格坐标）, 强度
uniform vec2 uHot2;
uniform vec3 uPlace;  // 三处各自的元素：断章 · 风 / 闪念 · 雨 / 造物 · 星尘（0–1）
uniform float uGain;  // 地面整体的起伏（名录、阅读压低一点）
uniform vec3 uQuiet;  // 夜里的留白：低亮部分压平的下沿、上沿, 强度（昼 = 0）
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 给整数格用的散列：h21 在整数上是周期的（雨的各列只剩四种相位、一起涌上来又一起空掉，星也排成规则的花样）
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
  // 大尺度的明暗起伏：地面上有亮的地方，也有沉下去的地方
  float big = fbm(uv * 0.32 + vec2(t * 0.006, -t * 0.004) + 3.1);
  v = clamp(v * (0.5 + 0.62 * smoothstep(0.3, 0.75, big)), 0.0, 1.0);
  v = mix(v, smoothstep(uQuiet.x, uQuiet.y, v), uQuiet.z);
  v *= uGain;
  vec2 uv0 = (g - 0.5 * uGrid) / uGrid.y;
  // 断章 · 风：沿 14° 拉得很长、很窄的亮纹，一阵一阵地流过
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
  // 闪念 · 细雨：偏 14° 从下往上升的短线，稀、慢；亮头在上，尾巴往下淡。
  // 与造物星尘一样分三层远近（远：短/暗/慢/视差小，近：长/亮/快/视差大），随 uPan 滚动产生视差。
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
  // 造物 · 星尘（照原站 wander/weather.js 的星）：一格亮芯 + 十字四邻的余光，近的再大一圈；
  // 三层远近：远的小、暗、慢、视差小，近的大、亮、快；只很慢地呼吸，不闪。
  // 星不进流光的值：单独写进 b，合成时用它自己的冷白色（原站的 206,226,255），不走地面色板
  float star = 0.0;
  if (uPlace.z > 0.001) {
    for (int l = 0; l < 3; l++) {
      float fl = float(l);
      float n = fl < 0.5 ? 8.0 : fl < 1.5 ? 11.0 : 16.0;   // 一颗星占的格（越近越疏）
      float pr = fl < 0.5 ? 0.025 : fl < 1.5 ? 0.03 : 0.02; // 这一格里有星的概率（作者：再稀一些）
      float sp = fl < 0.5 ? 0.08 : fl < 1.5 ? 0.2 : 0.45;   // 漂移（格 / 秒）
      float par = mix(0.25, 1.0, fl * 0.5);                  // 视差
      vec2 q = g + vec2(t * sp, t * sp * 0.22) + uPan * uGrid.y * par + fl * 37.0;
      vec2 cell = floor(q / n);
      float hh = h12(cell + fl * 11.3);
      if (hh > pr) continue;
      // 星心落在整格上，四周留出余光的位置（不出这一格）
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
}`;

const PAL = `
uniform vec3 uP[4];
uniform float uDay;
vec3 ramp(float v){
  vec3 c = mix(uP[0], uP[1], smoothstep(0.0, 0.42, v));
  c = mix(c, uP[2], smoothstep(0.36, 0.78, v));
  // 梦面波脊渗入一点亮芯的颜色（三处各自的温度），昼面以柔和微暖混色替代硬加，避免亮部炸白
  float band = smoothstep(0.54, 0.72, v) * (1.0 - smoothstep(0.76, 0.93, v));
  vec3 warmBand = mix(uP[3] * 0.88, vec3(0.955, 0.932, 0.952), uDay);
  c = mix(c + warmBand * band * 0.11, mix(c, warmBand, band * 0.16), uDay);
  return mix(c, uP[3], smoothstep(0.80, 1.0, v));
}
float dec(vec4 s){ return s.r + s.g / 255.0; }`;

/* 第二遍：整屏合成 */
const COMP_FS = `#version 300 es
precision highp float;
uniform sampler2D uF;
uniform vec2 uRes;     // 画布 px
uniform vec2 uGrid;
uniform float uCell;   // 一格几画布 px
uniform float uCoarse; // 换页时的粗化倍数（1 = 原样）
uniform float uLv;     // 量化阶
uniform float uDpr;
uniform int uN;
uniform vec4 uR[12];   // 玻璃：x, y, w, h（画布 px，y 朝下）
uniform vec4 uRs[12];  // 玻璃：圆角, 显现 0–1, 底色浓度, 0
uniform float uVeil;   // 开屏：地面从夜色里亮起来
uniform vec4 uWash;    // 闪念：悬停那张图的颜色漫到它周围的地面上（rgb, 浓度）
uniform vec3 uWashAt;  // 漫开的中心（画布 px，y 朝下）, 半径
${PAL}
out vec4 o;
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0));
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 ys = vec2(fc.x, uRes.y - fc.y);
  // 像素：按（可能粗化过的）格取中心值
  float k = max(1.0, floor(uCoarse + 0.5));
  vec2 cell = floor(fc / (uCell * k));
  vec2 cuv = ((cell + 0.5) * k) / uGrid;
  float v = dec(texture(uF, clamp(cuv, vec2(0.0), vec2(1.0))));
  float lv = uLv;
  float q = floor(v * lv + bayer(cell) - 0.25) / lv;
  vec3 pix = ramp(clamp(q, 0.0, 1.0));
  // 格与格之间留一道极淡的缝，让「格」本身可见；夜里没有光的地方不画，真正空着
  vec2 inC = fract(fc / (uCell * k));
  float gap = step(inC.x, 1.0 / (uCell * k)) + step(inC.y, 1.0 / (uCell * k));
  pix *= 1.0 - min(gap, 1.0) * mix(0.10 * smoothstep(0.0, 0.25, q), 0.035, uDay);

  // 星尘：夜里是冷白的亮点，昼里底子亮，改成一点偏冷的暗
  vec3 starC = vec3(0.808, 0.886, 1.0);
  float sk = texture(uF, clamp(cuv, vec2(0.0), vec2(1.0))).b;
  pix = mix(pix + starC * sk * 0.9, pix * (1.0 - 0.32 * sk) + vec3(-0.02, 0.0, 0.03) * sk, uDay);
  vec3 col = pix;
  // 玻璃：同一张纹理的双线性读法（外沿极轻浮空柔影 + 内沿切边微折射 + 方向性倒角高光）
  for (int i = 0; i < 12; i++){
    if (i >= uN) break;
    vec4 R = uR[i]; vec4 S = uRs[i];
    vec2 c = R.xy + R.zw * 0.5;
    float d = sdBox(ys - c, R.zw * 0.5, S.x);
    if (d > 18.0 * uDpr) continue;
    // 外沿贴地柔影：让玻璃板微微浮离像素地面（纯解析 SDF，无额外纹理采样）
    if (d > 0.0) {
      float dSh = sdBox(ys - c - vec2(0.0, 3.0 * uDpr), R.zw * 0.5, S.x);
      float sh = exp(-max(dSh, 0.0) / (8.5 * uDpr)) * smoothstep(0.0, 1.5 * uDpr, d) * S.y;
      col = mix(col * (1.0 - sh * 0.34), mix(col, col * vec3(0.84, 0.84, 0.90), sh * 0.34), uDay);
    }
    if (d > 2.0 * uDpr) continue;
    float inside = 1.0 - smoothstep(-0.5, 0.5, d);
    vec2 rel = (ys - c) / max(R.zw * 0.5, vec2(1.0));
    // 玻璃内沿切边微折射：越近边界光线微折，做出真实厚度
    float rimBand = 1.0 - smoothstep(0.0, 20.0 * uDpr, -d);
    vec2 bevelN = normalize(rel + vec2(1e-5));
    vec2 refractOff = vec2(bevelN.x, -bevelN.y) * rimBand * 0.0085;
    vec2 suv = clamp(fc / (uCell * uGrid) + refractOff, vec2(0.0), vec2(1.0));
    vec4 fSample = texture(uF, suv);
    float sv = dec(fSample);
    // 玻璃里：平滑透出底层流光，同时守住正文可读性（不再压成死黑/纯白纸板）
    vec3 flowCol = ramp(sv * 0.78 + 0.06);
    vec3 base = mix(uP[0] * 0.88 + vec3(0.009, 0.006, 0.017), vec3(0.960, 0.958, 0.972), uDay);
    float fill = mix(S.z * 0.80, S.z * 0.76, uDay);
    vec3 clear = mix(flowCol, base, clamp(fill, 0.0, 0.92));
    // 14° 斜向极轻表面光泽（左上轻亮，右下沉静）
    float diag = clamp(0.5 - (rel.x * 0.42 + rel.y * 0.58) * 0.65, 0.0, 1.0);
    vec3 sheenCol = mix(mix(uP[3], vec3(0.86, 0.90, 1.0), 0.35), vec3(1.0, 0.99, 1.0), uDay);
    clear += sheenCol * pow(diag, 2.2) * mix(0.055, 0.045, uDay);
    // 玻璃后面的星：复用本次采样，平滑成柔光
    float ss = fSample.b;
    clear = mix(clear + starC * ss * 0.48, clear * (1.0 - 0.16 * ss), uDay);
    // 方向性玻璃倒角（左上迎光轻拂、右下背光收静，避免塑料内发光感）
    float lit = clamp(0.45 - (rel.x * 0.38 + rel.y * 0.62) * 0.85, 0.0, 1.0);
    float innerGlow = (1.0 - smoothstep(0.0, 9.0 * uDpr, -d)) * inside;
    float bevelHi = (1.0 - smoothstep(0.0, 1.6 * uDpr, -d)) * inside;
    clear += mix(uP[3] * (0.015 + 0.05 * lit), vec3(1.0) * (0.02 + 0.08 * lit), uDay) * innerGlow;
    clear += mix(vec3(0.95, 0.93, 1.0), vec3(1.0), uDay) * bevelHi * (0.03 + 0.11 * lit);
    // 外沿发丝棱：随受光方向平滑流转，不再等亮死硬
    float edge = 1.0 - smoothstep(0.0, 1.0 * uDpr, abs(d + 0.4 * uDpr));
    vec3 rimHi = mix(vec3(0.92, 0.89, 1.0), vec3(1.0, 1.0, 1.0), uDay);
    vec3 rimLo = mix(uP[1] * 0.82, vec3(0.56, 0.55, 0.68), uDay);
    vec3 rim = mix(rimLo, rimHi, smoothstep(0.18, 0.92, lit));
    vec3 g = mix(clear, rim, edge * mix(0.24 + 0.42 * lit, 0.40 + 0.42 * lit, uDay));
    col = mix(col, g, max(inside, edge) * S.y);
  }
  // 染：保留原来的明暗，只把色相换成那张图的（底子暗的地方几乎看不出，亮纹上才显）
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
}`;

/* 第三遍：晶体 */
const XTAL_VS = `#version 300 es
in vec3 aP; in vec3 aB;
uniform mat3 uRot;
uniform vec3 uC;      // 屏上中心（画布 px，y 朝下）, 尺寸（画布 px）
uniform vec2 uRes;
out vec3 vP; out vec3 vB; out vec2 vS;
void main(){
  vec3 p = uRot * aP;
  float persp = 1.0 / (1.0 - p.z * 0.22);
  vec2 s = uC.xy + p.xy * vec2(1.0, -1.0) * uC.z * persp;
  vP = p; vB = aB; vS = s;
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, -p.z * 0.5, 1.0);
}`;

const XTAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uF;
uniform vec2 uRes;
uniform vec2 uGrid;
uniform float uCell;
uniform float uA;      // 显现
uniform vec3 uTint;
uniform float uDpr;
uniform float uGlow;
uniform vec3 uCtr; // 中心（画布 px，y 朝上）, 尺寸
${PAL}
in vec3 vP; in vec3 vB; in vec2 vS;
out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (n.z < 0.0) n = -n;
  // 光学内部法线：保留切面锐利转折，同时引入面内连续厚度与光线梯度，打破纯色贴纸感
  vec3 np = normalize(n + vP * 0.24);
  vec2 fc = gl_FragCoord.xy;
  // 晶体是一枚放大镜：里面的地面放大、平滑（同一张纹理的双线性读法）
  vec2 lens = uCtr.xy + (fc - uCtr.xy) * 0.46;
  vec2 base = lens / (uCell * uGrid);
  float fr = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.1);
  float frSoft = pow(1.0 - clamp(abs(np.z), 0.0, 1.0), 1.8);
  // 色散只在掠射面与棱角边缘微弱透出（依然只做 3+1 次低分辨率采样，零额外开销）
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
  // 每个面各自接住的内部反射光 + 背面流光焦散
  float fh = fract(sin(dot(floor(n * 9.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float vi = dec(texture(uF, clamp(base - np.xy * 0.18, vec2(0.0), vec2(1.0))));

  // 夜面：深邃通透，内反射焦散随迎光渐变透出晶体微光
  vec3 cNight = refr * (0.95 + 0.35 * grad) + uP[1] * 0.05;
  vec3 caustic = mix(uP[2], uP[3], smoothstep(0.15, 0.9, vi)) * uTint;
  cNight += caustic * (0.14 + 0.24 * fh + 0.16 * pow(grad, 1.8)) * (0.35 + 0.65 * (1.0 - depth * 0.5));
  cNight += uTint * pow(max(dot(np, L2), 0.0), 2.4) * 0.16;

  // 昼面：清澈冰晶（不再整体压灰压脏），中心清透、边缘略收薄暮折射影、迎光面透出柔白光
  vec3 tintDay = mix(vec3(0.56, 0.60, 0.77), uTint * 0.72 + vec3(0.15), 0.55);
  vec3 cDay = mix(refr * tintDay * 1.06, refr * 0.92 + vec3(0.04), 0.22 + 0.48 * grad);
  cDay = mix(cDay, cDay * mix(vec3(0.74, 0.76, 0.89), uTint * 0.78, 0.45), (0.38 + 0.48 * frSoft) * (1.0 - grad * 0.5));
  cDay += mix(vec3(1.0), uTint, 0.3) * (0.04 + 0.11 * fh * vi + 0.09 * pow(grad, 2.0));

  vec3 c = mix(cNight, cDay, uDay) + prism * mix(1.0, 0.75, uDay);
  c += uTint * 0.11 * max(lam, 0.0) * (1.0 - 0.55 * uDay);
  c += mix(uP[3], vec3(1.0), uDay) * uGlow * 0.16;

  // 掠射处一圈通透反光（夜带冷色微光，昼泛清亮天光）
  vec3 frCol = mix(mix(vec3(1.0), uTint, 0.42), vec3(0.96, 0.96, 0.995), uDay);
  c = mix(c, frCol, fr * mix(0.48, 0.36, uDay));

  // 双层镜面高光：都走微弯光学法线 np，避免正对光源的大平面整块过曝成死白
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spBroad = pow(max(dot(np, H), 0.0), 14.0);
  float spSharp = pow(max(dot(np, H), 0.0), 64.0);
  c += mix(vec3(0.95, 0.94, 1.0), vec3(1.0), uDay) * (spBroad * mix(0.14, 0.15, uDay) + spSharp * mix(0.56, 0.46, uDay));
  // 柔和亮部滚降：高光透亮却保住面内色彩与棱边层次
  c = c / (vec3(1.0) + max(c - vec3(0.82), vec3(0.0)) * 0.75);

  // 呼吸感倒角棱线：随迎光与掠射角明暗变化，迎光棱闪亮、背光内棱退成极轻折痕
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
}`;

/* 晶体身后的一层：页面用 Canvas2D 画的柔光（scripts/halo.ts）。按地面同一套格取样、同一套抖动量化，
   光落到地上就成了像素；夜里加上去（亮），昼里乘上去（一层淡彩影）。贴在地面之上、晶体之下 */
const UNDER_FS = `#version 300 es
precision mediump float;
uniform sampler2D uO;
uniform vec2 uRes;    // 画布 px
uniform float uCell;  // 一格几画布 px
uniform float uDay;
uniform float uMul;   // 0：加光那一遍；1：乘影那一遍
out vec4 o;
float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0));
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y*4+i.x]) + 0.5) / 16.0; }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 cell = floor(fc / uCell);
  vec2 uv = (cell + 0.5) * uCell / uRes; uv.y = 1.0 - uv.y;
  vec4 t = texture(uO, uv);            // 预乘过的
  float a = max(max(t.r, t.g), t.b);
  vec3 hue = a > 0.0 ? t.rgb / a : vec3(0.0);
  float L = 7.0;
  float q = clamp(floor(a * L + bayer(cell) - 0.3) / L, 0.0, 1.0);
  vec2 inC = fract(fc / uCell);
  float gap = step(inC.x, 1.0 / uCell) + step(inC.y, 1.0 / uCell);
  q *= 1.0 - min(gap, 1.0) * 0.6;
  // 夜：加光（blend ONE, ONE）；昼：乘一层偏色的影（blend DST_COLOR, ZERO）
  vec3 night = hue * q * 0.9 * (1.0 - uDay);
  vec3 day = mix(vec3(1.0), hue * 0.62, q * 0.85 * uDay);
  o = vec4(mix(night, day, uMul), 1.0);
}`;

/* 2.75 遍：首页标题 AveritA（单四边形 SDF 折晶显影，复用同一张流光场 uF 与 Bayer 像素格） */
const TITLE_VS = `#version 300 es
in vec2 p;
uniform vec4 uBox; // x, y, w, h（画布 px，y 朝下）
uniform vec2 uRes;
out vec2 vUv;
void main(){
  vec2 px = uBox.xy + p * uBox.zw;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  vUv = p;
}`;

const TITLE_FS = `#version 300 es
precision highp float;
uniform sampler2D uF;
uniform sampler2D uTitle; // R: 抗锯齿字形, G: SDF(0.5=边), B: 字索引0..6, A: 字内核心深度
uniform vec2 uRes;
uniform vec2 uGrid;
uniform float uCell;
uniform float uCoarse;
uniform float uDpr;
uniform float uTime;      // 梦面 12fps 步进 / 醒面连续时间
uniform float uSmooth;    // 连续时间（顺滑响应指针与波纹）
uniform vec4 uBox;        // x, y, w, h（画布 px，y 朝下）
uniform vec2 uTexel;      // 1 / 纹理宽高
uniform vec2 uEnter;      // x: 进场凝晶进度 0..1.6, y: 全局可见度 viewA
uniform vec4 uPtr;        // xy: 指针在纹理中的 uv, z: 聚焦强度 0..1, w: 悬停字索引归一化(<0 无)
uniform vec4 uPulse[4];   // 最多 4 道并发点击波纹：xy 波源 uv, z 进度 0..1, w 强度 0..1
uniform vec4 uScatter;    // 连点过载散开：xy 触点 uv, z 散开度 0..1, w 瞬时冲量/微闪 0..1
uniform vec4 uDot;        // xy: i 顶点 uv, z: i 悬停强度, w: 额外星芒增强
uniform vec3 uTint;       // 门晶体呼应淡色
${PAL}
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
  // 边缘柔裁，确保外框永不显露硬边（散开成团时略微放宽羽化）
  vec2 efW = mix(vec2(0.03, 0.06), vec2(0.08, 0.16), sc);
  vec2 ef = smoothstep(vec2(0.0), efW, vUv) * smoothstep(vec2(0.0), efW, 1.0 - vUv);
  float edgeFade = ef.x * ef.y;

  // 基础字形、距离场与字索引
  vec4 t0 = texture(uTitle, vUv);
  float glyphA = t0.r;
  float sd = (t0.g - 0.5) * 2.0; // <0 字内，0 轮廓，>0 字外
  float charId = floor(t0.b * 7.0);
  float core = t0.a;

  // 14° 斜轴坐标（与主页 14° 斜线及面包屑分隔线严格同角）
  vec2 pA = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  float s14 = pA.x * 0.9703 + pA.y * 0.2419;
  float n14 = -pA.x * 0.2419 + pA.y * 0.9703;
  float slantU = vUv.x * 0.9703 + vUv.y * 0.2419;

  // 周期 14° 折光棱镜带：每 ~8.5 秒优雅扫过一次，其间静息
  float sweepCycle = fract(uTime * 0.118 + 0.16);
  float sweepPos = mix(-0.22, 1.34, smoothstep(0.0, 0.54, sweepCycle));
  float sweepWin = 1.0 - smoothstep(0.50, 0.58, sweepCycle);
  float sweepDist = slantU - sweepPos;
  float sweepBand = exp(-pow(sweepDist * 9.5, 2.0)) * sweepWin;
  float sweepWake = exp(-pow((sweepDist + 0.075) * 10.5, 2.0)) * sweepWin;

  // 指针局部 14° 棱镜聚焦 + 双 A 镜像共鸣（悬停首 A 或末 A，对岸的另一个 A 亮起对称棱镜光）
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
  // 对岸 A 上浮现一道镜像方向的细棱镜折射光带
  float twinAxis = (vUv.x - (isLastA > 0.5 ? 0.78 : 0.16)) * 0.9703 - (vUv.y - 0.5) * 0.2419;
  float twinPrism = exp(-pow(twinAxis * 12.0, 2.0)) * twinGlow;

  // 点击 / 轻触 14° 碎晶重凝涟漪（支持最多 4 道并发叠加，连点不断档、不重置）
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

  // 进场凝晶：沿 14° 轴与双 A 轻错峰，从地面像素格凝结成清晰晶体
  float symDist = abs(charId - 3.0) / 3.0;
  float entDelay = vUv.x * 0.34 + (1.0 - symDist) * 0.07;
  float entK = smoothstep(entDelay, entDelay + 0.52, uEnter.x);
  float entFlash = sin(clamp((uEnter.x - entDelay) / 0.52, 0.0, 1.0) * 3.14159) * (1.0 - smoothstep(0.78, 1.0, entK));

  // 汇总「棱镜折射活跃度」与「像素融化度」（含连点过载散开的径向错峰）
  float scDist = length((vUv - uScatter.xy) * vec2(aspect, 1.0));
  float scStagger = sc > 0.001 ? clamp(sc * 1.42 - scDist * 0.16, 0.0, 1.0) : 0.0;
  float prismK = clamp(sweepBand * 0.78 + ptrFocus * 0.75 + ptrPrism * 0.65 + twinGlow * 0.62 + twinPrism * 0.55 + ringFlash * 1.15 + entFlash * 0.85 + scBurst * 0.95, 0.0, 1.45);
  float coarseK = clamp((uCoarse - 1.0) / 5.5, 0.0, 1.0);
  float dissolve = clamp((1.0 - entK) * 1.12 + ringDis * 1.18 + coarseK * 0.92 + scStagger * 1.18, 0.0, 1.0);
  float solidK = 1.0 - smoothstep(0.22, 0.72, dissolve);

  // 像素态：严格锁在地面 4px Bayer 格上（只在进场、点击波、换面粗化及 14° 光带余韵时出现——静息边缘 100% 锐利干净）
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

  // 融化漂移：沿 14° 细风方向散出几格；过载散开时打散为缓慢旋浮的一团微尘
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
    // 轻微向标题中心拢回，使碎尘悬成松散的一团而非贴边铺平
    vec2 gather = (vec2(0.5, 0.5) - uvCell) * (0.14 * sc);
    scOffset = swirl + push + gather;
  }
  vec4 tc = texture(uTitle, clamp(uvCell - windDrift - scOffset, vec2(0.0), vec2(1.0)));
  float sdCell = (tc.g - 0.5) * 2.0;

  // 仅在主动融化（进场 / 点击涟漪 / 换面 / 过载散开）或 14° 光带刚掠过的极薄尾迹处显露稀疏像素微尘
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

  // 1) 轻浮折射影：极克制地把字浮离像素地面，绝不厚重脏黑
  vec2 shOff = vec2(2.0, 3.2) * uDpr / max(uBox.zw, vec2(1.0));
  float sdSh = (texture(uTitle, clamp(vUv - shOff, vec2(0.0), vec2(1.0))).g - 0.5) * 2.0;
  float shMask = (1.0 - smoothstep(-0.04, 0.32, sdSh)) * (1.0 - glyphA * solidK) * solidK;
  vec3 shCol = mix(vec3(0.015, 0.014, 0.042), vec3(0.46, 0.49, 0.62), uDay);
  float shA = shMask * mix(0.34, 0.11, uDay);

  // 2) 14° 物理棱镜色散微错位（静息为 0，仅在 14° 折光带 / 指针 / 双 A 共鸣 / 点击波掠过时出现透明色散重影）
  vec2 shearPx = vec2(0.9703, 0.2419) * prismK * (2.0 + 1.0 * ptrPrism) * uDpr / max(uBox.zw, vec2(1.0));
  float aHi = texture(uTitle, clamp(vUv + shearPx, vec2(0.0), vec2(1.0))).r;
  float aLo = texture(uTitle, clamp(vUv - shearPx, vec2(0.0), vec2(1.0))).r;
  // 只在原字轮廓外侧溢出的微米级冰蓝 / 暮粉棱镜色边
  float dispCool = max(aHi - glyphA, 0.0) * smoothstep(0.10, 0.68, prismK) * solidK;
  float dispWarm = max(aLo - glyphA, 0.0) * smoothstep(0.10, 0.68, prismK) * solidK;
  vec3 dispCol = mix(
    vec3(0.68, 0.85, 1.0) * dispCool + vec3(0.98, 0.74, 0.90) * dispWarm,
    vec3(0.38, 0.58, 0.88) * dispCool + vec3(0.76, 0.46, 0.68) * dispWarm,
    uDay
  ) * mix(0.64, 0.42, uDay);
  float dispA = clamp((dispCool + dispWarm) * mix(0.48, 0.30, uDay), 0.0, 0.65);

  // 3) 平直建筑晶面（彻底告别圆润塑料浮雕！以 14° / -76° 折面切出与三颗水晶同源的硬朗折光平面）
  float fA = sin(s14 * 6.8 + n14 * 1.9 + charId * 1.37);
  float fB = sin(s14 * 3.1 - n14 * 5.8 - charId * 0.83);
  float facet = smoothstep(-0.018, 0.018, fA) * 0.6 + smoothstep(-0.018, 0.018, fB) * 0.4;
  // 内部极细晶面折痕：只在棱镜掠过或指针悬停时微微透亮
  float crease = (1.0 - smoothstep(0.0, 0.055, abs(fA))) + (1.0 - smoothstep(0.0, 0.055, abs(fB))) * 0.7;
  crease = clamp(crease, 0.0, 1.0) * smoothstep(0.06, 0.35, core);

  // 1px 建筑级轮廓棱线方向（仅取轮廓外沿 1.5px，不膨化字干）
  vec2 grad = vec2(
    texture(uTitle, vUv + vec2(uTexel.x * 1.15, 0.0)).g - texture(uTitle, vUv - vec2(uTexel.x * 1.15, 0.0)).g,
    texture(uTitle, vUv + vec2(0.0, uTexel.y * 1.15)).g - texture(uTitle, vUv - vec2(0.0, uTexel.y * 1.15)).g
  );
  vec2 gDir = normalize(grad + vec2(1e-5));
  float rimLit = clamp(0.48 + dot(gDir, normalize(vec2(-0.52, -0.85))) * 0.52, 0.0, 1.0);
  // 极窄 1.2px 建筑棱边掩码
  float rimLine = (1.0 - smoothstep(0.0, 0.16, core)) * smoothstep(0.12, 0.92, glyphA);

  // 复用底层流光场 uF 做双线性玻璃折射（字内世界永远比像素地面更平滑通透）
  vec2 baseUv = fc / (uCell * uGrid);
  vec2 facetOff = vec2(facet - 0.5, 0.5 - facet) * 0.018 + vec2(0.9703, -0.2419) * (0.010 * prismK);
  float sep = 0.24 + 0.45 * prismK;
  float vr = dec(texture(uF, clamp(baseUv + facetOff * (1.0 + sep), vec2(0.0), vec2(1.0))));
  float vg = dec(texture(uF, clamp(baseUv + facetOff, vec2(0.0), vec2(1.0))));
  float vb = dec(texture(uF, clamp(baseUv + facetOff * (1.0 - sep), vec2(0.0), vec2(1.0))));
  vec3 refr = vec3(ramp(vr).r, ramp(vg).g, ramp(vb).b);

  // 14° 发丝折光刃（仅在字形内部闪过，呼应下方斜线）
  float razorSweep = exp(-pow(sweepDist * 48.0, 2.0)) * sweepWin * 0.72;
  float razorPtr = exp(-pow(ptrSlantDist * 52.0, 2.0)) * ptrFocus * 0.68;
  float razorTwin = exp(-pow(twinAxis * 52.0, 2.0)) * twinGlow * 0.58;
  float razor = clamp(razorSweep + razorPtr + razorTwin + ringFlash * 0.85, 0.0, 1.3);

  // 夜面：月白清透磨砂水晶板，内里流动平滑微光与平直 14° 晶面，四周镶 1px 建筑银棱
  vec3 flowNight = mix(vec3(0.70, 0.67, 0.86), mix(uP[3], vec3(0.99, 0.97, 1.0), 0.58), smoothstep(0.05, 0.92, vg));
  vec3 cNight = mix(vec3(0.905, 0.885, 0.955), flowNight * mix(vec3(1.0), uTint, 0.48), 0.28 + 0.22 * prismK);
  // 平直晶面明暗（克制、干净、像切割冰晶）
  cNight *= 0.93 + 0.13 * facet;
  cNight += refr * (0.12 + 0.18 * prismK);
  // 内部折痕微光 + 14° 光刃
  cNight += mix(vec3(0.95, 0.92, 1.0), uTint, 0.35) * (crease * (0.06 + 0.26 * prismK) + razor * 0.38);
  // 1px 轮廓银棱（迎光面极亮，背光面收成淡暮紫）
  vec3 rimNight = mix(mix(uP[2], uTint, 0.45), vec3(1.0, 0.99, 1.0), clamp(rimLit * 0.85 + prismK * 0.45, 0.0, 1.0));
  cNight = mix(cNight, rimNight, rimLine * clamp(0.32 + 0.48 * rimLit + 0.25 * prismK, 0.0, 0.92));
  cNight = cNight / (vec3(1.0) + max(cNight - vec3(0.90), vec3(0.0)) * 0.6);

  // 昼面：墨曜清透冰晶，字芯极深以保住凌厉可读性，平直晶面与 1px 银雾棱透出晨光通透感
  vec3 cDay = vec3(0.105, 0.098, 0.165);
  vec3 dayFlow = mix(vec3(0.24, 0.26, 0.40), refr * 0.56 + uTint * 0.18, 0.52);
  cDay = mix(cDay, dayFlow, 0.18 + 0.16 * facet + 0.22 * prismK);
  cDay += mix(vec3(0.88, 0.91, 1.0), uTint, 0.30) * (crease * (0.05 + 0.22 * prismK) + razor * 0.36);
  vec3 rimDay = mix(vec3(0.16, 0.15, 0.26), vec3(0.95, 0.96, 1.0), smoothstep(0.38, 0.95, rimLit + prismK * 0.38));
  cDay = mix(cDay, rimDay, rimLine * clamp(0.28 + 0.46 * rimLit + 0.25 * prismK, 0.0, 0.84));

  vec3 bodyCol = mix(cNight, cDay, uDay);
  float bodyA = glyphA * solidK;

  // 4) i 顶四芒晶星的柔和星核微光（去掉十字射线，只留星核本身的通透呼吸感）
  vec2 idPx = (vUv - uDot.xy) * uBox.zw / max(uDpr, 1.0);
  float dotSweep = exp(-pow(((uDot.x * 0.9703 + uDot.y * 0.2419) - sweepPos) * 6.5, 2.0)) * sweepWin;
  float starAmp = clamp(0.16 + 0.08 * sin(uSmooth * 1.45) + dotSweep * 0.75 + uDot.z * 0.9 + uDot.w * 0.7 + ringFlash * 0.65, 0.0, 1.5);
  float coreStar = exp(-dot(idPx, idPx) * 0.065) * starAmp * solidK * entK;
  vec3 starTint = mix(mix(vec3(1.0, 0.98, 1.0), uTint, 0.25), vec3(0.46, 0.38, 0.74), uDay);
  float starA = clamp(coreStar * mix(0.68, 0.42, uDay), 0.0, 0.85);

  // 预乘 alpha 从底到顶合成：轻浮影 → 像素微尘 → 14° 色散重影 → 平直水晶本体 → i 点星芒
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
}`;

function sh(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
  return s;
}
function prog(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'p');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

/* ── 晶体几何：都摊成不共享顶点的三角形，附重心坐标 ── */
function flatten(tris) {
  const P = [], B = [];
  for (const [a, b, c] of tris) {
    P.push(...a, ...b, ...c);
    B.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
  }
  return { P: new Float32Array(P), B: new Float32Array(B), n: tris.length * 3 };
}
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

/* 三轴星：±x ±y ±z 六支菱形尖锥，一体 */
export function starMesh(len = 1, w = 0.2) {
  const tris = [];
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const ax = axes[a].map((x) => x * s);
    const u = axes[(a + 1) % 3], v = axes[(a + 2) % 3];
    const tip = ax.map((x) => x * len);
    // 底：轴向 45° 的菱形，四角在相邻两轴上
    const q = [u, v, u.map((x) => -x), v.map((x) => -x)].map((d) => d.map((x) => x * w));
    for (let i = 0; i < 4; i++) {
      const p0 = q[i], p1 = q[(i + 1) % 4];
      tris.push(s > 0 ? [tip, p0, p1] : [tip, p1, p0]);
    }
  }
  return flatten(tris);
}
/* 双锥（n 边，上下不等长）：随笔 */
export function bipyramid(n = 6, top = 1, bot = 0.8, r = 0.42) {
  const tris = [];
  const ring = [];
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; ring.push([Math.cos(t) * r, 0, Math.sin(t) * r]); }
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    tris.push([[0, top, 0], b, a]);
    tris.push([[0, -bot, 0], a, b]);
  }
  return flatten(tris);
}
/* 被敲过的二十面体：瞬间 */
export function shard(seed = 3) {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  V = V.map((v) => v.map((x) => x * (0.82 + rnd() * 0.3)));
  V = V.map(([x, y, z]) => [x * 0.8, y * 1.1, z * 0.8]);
  return flatten(F.map((f) => f.map((i) => V[i])));
}
/* 立在角上的立方体：项目 */
export function cube() {
  const v = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x * 0.55, y * 0.55, z * 0.55]);
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const tris = [];
  for (const [a, b, c, d] of F) { tris.push([v[a], v[b], v[c]]); tris.push([v[a], v[c], v[d]]); }
  // 立在角上：把 (1,1,1) 转到 y 轴
  const ax = norm([1, 0, -1]), ang = Math.acos(1 / Math.sqrt(3));
  const R = rotAxis(ax, ang);
  return flatten(tris.map((t) => t.map((p) => mul(R, p))));
}
/* 立方体里每个三角形都是两半拼的，对角线那条棱要去掉：重心坐标里把对角那一维置大 */
export function cubeClean() {
  const m = cube();
  for (let i = 0; i < m.n; i += 3) {
    // 每个四边形拆成 (a,b,c)(a,c,d)：两个三角形共用 a-c 边。a-c 边对着 b（第一个）/ d（第二个）
    const tri = (i / 3) % 2;
    const opp = tri === 0 ? 1 : 2; // 对角线所对的顶点下标
    for (let k = 0; k < 3; k++) m.B[(i + k) * 3 + opp] = 1;
  }
  return m;
}
/* NEXUS：一枚四维晶体（超立方体）在此处的切面。切的超平面法向是 (1,1,1,1)/2，离原点 d：
   |d| 从 1 往 0 走，切面从正四面体 → 截角四面体 → 正八面体（d = 0），再往另一头翻过去。
   切面的每一个面 = 超立方体的一个立方体胞被切出来的多边形；扇形三角化，扇里的对角线不画棱。
   尺寸按外接球归一（不管切到哪儿都差不多大）。 */
const TV = [];
for (let i = 0; i < 16; i++) TV.push([0, 1, 2, 3].map((k) => ((i >> k) & 1 ? 1 : -1)));
const TE = [];
for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) if (!((i >> k) & 1)) TE.push([i, i | (1 << k), k]);
// 8 个立方体胞：某一维固定为 ±1
const TC = [];
for (let k = 0; k < 4; k++) for (const s of [-1, 1]) TC.push([k, s]);
// 超平面里的正交基（都与 (1,1,1,1) 垂直）
const HB = [[1, -1, 0, 0].map((x) => x / Math.SQRT2), [1, 1, -2, 0].map((x) => x / Math.sqrt(6)), [1, 1, 1, -3].map((x) => x / Math.sqrt(12))];
export function tesseractSlice(d) {
  const nd = (v) => (v[0] + v[1] + v[2] + v[3]) / 2;
  // 棱与超平面的交点（四维），按棱记下来
  const cut = TE.map(([a, b]) => {
    const da = nd(TV[a]) - d, db = nd(TV[b]) - d;
    if ((da > 0) === (db > 0) || da === db) return null;
    const t = da / (da - db);
    return TV[a].map((x, i) => x + (TV[b][i] - x) * t);
  });
  const to3 = (p) => HB.map((e) => e[0] * p[0] + e[1] * p[1] + e[2] * p[2] + e[3] * p[3]);
  let R = 0;
  const polys = [];
  for (const [k, s] of TC) {
    const pts = [];
    TE.forEach(([a, b], j) => {
      if (!cut[j] || TV[a][k] !== s || TV[b][k] !== s) return;
      // 切在顶点上时同一点会从几条棱各来一次：去重
      const p = to3(cut[j]);
      if (!pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-6)) pts.push(p);
    });
    if (pts.length < 3) continue;
    const c = pts.reduce((m, p) => m.map((x, i) => x + p[i] / pts.length), [0, 0, 0]);
    // 这个面的法向 = 胞的那一维投到超平面里（朝外）
    const n = norm(to3([0, 1, 2, 3].map((i) => (i === k ? s : 0))));
    const u = norm(pts[0].map((x, i) => x - c[i]));
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    pts.sort((p, q) => {
      const P = p.map((x, i) => x - c[i]), Q = q.map((x, i) => x - c[i]);
      return Math.atan2(P[0] * v[0] + P[1] * v[1] + P[2] * v[2], P[0] * u[0] + P[1] * u[1] + P[2] * u[2]) - Math.atan2(Q[0] * v[0] + Q[1] * v[1] + Q[2] * v[2], Q[0] * u[0] + Q[1] * u[1] + Q[2] * u[2]);
    });
    for (const p of pts) R = Math.max(R, Math.hypot(...p));
    polys.push(pts);
  }
  const P = [], B = [];
  let n = 0;
  for (const pts of polys) {
    const L = pts.length;
    for (let i = 1; i < L - 1; i++) {
      for (const p of [pts[0], pts[i], pts[i + 1]]) P.push(...p.map((x) => x / (R || 1)));
      // 重心坐标：对着第 1 个顶点的边是 (0,i+1)、对着第 2 个的是 (0,i)——扇里的对角线置 1 不画
      const b0 = [1, 0, 0], b1 = [0, 1, 0], b2 = [0, 0, 1];
      if (i + 1 < L - 1) for (const b of [b0, b1, b2]) b[1] = 1;
      if (i > 1) for (const b of [b0, b1, b2]) b[2] = 1;
      B.push(...b0, ...b1, ...b2);
      n += 3;
    }
  }
  return { P: new Float32Array(P), B: new Float32Array(B), n };
}

function rotAxis([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
const mul = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
export function euler(rx, ry, rz) {
  const X = rotAxis([1, 0, 0], rx), Y = rotAxis([0, 1, 0], ry), Z = rotAxis([0, 0, 1], rz);
  const mm = (A, B) => {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
    return r;
  };
  return mm(Z, mm(X, Y));
}

/* 色板（sRGB 0–1）：底 · 中 · 光带 · 亮芯
   夜：近黑的蓝托底，紫只留在亮处；三处的亮部各有一点自己的温度（断章暖、闪念粉、造物冰蓝）；
   昼：清透浅晴雾蓝过渡至极淡薄暮柔光与晨白（去灰泥、不过曝） */
export const NIGHTS = {
  home: [[0.027, 0.038, 0.075], [0.065, 0.098, 0.190], [0.300, 0.290, 0.500], [0.940, 0.860, 0.870]],
  articles: [[0.027, 0.038, 0.075], [0.062, 0.098, 0.180], [0.330, 0.310, 0.400], [0.980, 0.890, 0.780]],
  moments: [[0.034, 0.036, 0.078], [0.085, 0.095, 0.195], [0.400, 0.270, 0.420], [0.980, 0.820, 0.860]],
  projects: [[0.022, 0.040, 0.075], [0.050, 0.112, 0.190], [0.190, 0.340, 0.470], [0.840, 0.930, 0.980]],
};
/* 夜里的留白（流光场的下沿、上沿）：主页放开，名录要读字，轻一些 */
export const QUIETS = { home: [0.24, 0.80], articles: [0.34, 0.98], moments: [0.34, 0.98], projects: [0.24, 0.80] };
export const DAY = [[0.725, 0.752, 0.848], [0.828, 0.836, 0.900], [0.908, 0.888, 0.922], [0.974, 0.960, 0.968]];

export function createGround(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true });
  if (!gl) throw new Error('webgl2');
  const P1 = prog(gl, FIELD_VS, FIELD_FS);
  const P2 = prog(gl, FIELD_VS, COMP_FS);
  const P3 = prog(gl, XTAL_VS, XTAL_FS);
  const P4 = prog(gl, FIELD_VS, UNDER_FS);
  const P5 = prog(gl, TITLE_VS, TITLE_FS);
  const titleTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, titleTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let titleTexW = 0, titleTexH = 0;
  function setTitleTexture(data, w, h) {
    titleTexW = w;
    titleTexH = h;
    gl.bindTexture(gl.TEXTURE_2D, titleTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  const titleQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, titleQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
  const underTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, underTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const tex = gl.createTexture();
  const fb = gl.createFramebuffer();
  let gw = 0, gh = 0;

  const meshes = new Map();
  /* 同名再调一次 = 换形（NEXUS 的切面每帧都在变）：沿用原来的缓冲，只换数据 */
  function mesh(name, m) {
    const had = meshes.get(name);
    if (had) {
      for (const [b, arr] of [[had.bP, m.P], [had.bB, m.B]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      }
      had.n = m.n;
      return;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [];
    for (const [attr, arr] of [['aP', m.P], ['aB', m.B]]) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(P3.p, attr);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      bufs.push(b);
    }
    gl.bindVertexArray(null);
    meshes.set(name, { vao, n: m.n, bP: bufs[0], bB: bufs[1] });
  }

  const S = { dpr: 1, cell: 4, cellPx: 4 };
  /* q：画布精度（离站动画掉帧时会 < 1），平时 1 */
  function resize(q = 1) {
    S.dpr = Math.min(devicePixelRatio || 1, 2) * q;
    const W = Math.round(innerWidth * S.dpr), H = Math.round(innerHeight * S.dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W; canvas.height = H;
      // 手机地址栏伸缩时 innerHeight ≠ 100vh：显示高度跟着画布走，晶体才不会偏离页面里的锚点
      canvas.style.height = innerHeight + 'px';
    }
    S.cellPx = Math.max(2, Math.round(S.cell * S.dpr));
    const nw = Math.ceil(W / S.cellPx) + 1, nh = Math.ceil(H / S.cellPx) + 1;
    if (nw !== gw || nh !== gh) {
      gw = nw; gh = nh;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  const pal = new Float32Array(12);
  /* f: { time, night: 12 个数（四档夜色）, quiet:[下沿,上沿], pan:[x,y], hot:[x,y,k] (css px), mouse:[x,y], day, coarse, glass:[{x,y,w,h,r,a,fill}], crystals:[{mesh,x,y,size,rot,a,tint,glow}], wash:[r,g,b,k], washAt:[x,y,r] (css px), under?: 2D 画布（铺满视口，分辨率随意，按格取样） } */
  function draw(f) {
    resize(f.q);
    const W = canvas.width, H = canvas.height, d = S.dpr, cp = S.cellPx;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) pal[i * 3 + j] = f.night[i * 3 + j] + (DAY[i][j] - f.night[i * 3 + j]) * f.day;

    // 1. 场
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, gw, gh);
    gl.useProgram(P1.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(P1.u.uGrid, gw, gh);
    gl.uniform1f(P1.u.uTime, f.time);
    gl.uniform2f(P1.u.uPan, f.pan[0], f.pan[1]);
    gl.uniform3f(P1.u.uHot, (f.hot[0] * d) / cp, gh - (f.hot[1] * d) / cp, f.hot[2]);
    gl.uniform2f(P1.u.uHot2, (f.mouse[0] * d) / cp, gh - (f.mouse[1] * d) / cp);
    gl.uniform3fv(P1.u.uPlace, f.place);
    gl.uniform1f(P1.u.uGain, f.gain);
    gl.uniform3f(P1.u.uQuiet, f.quiet[0], f.quiet[1], 1 - f.day);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. 合成
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(P2.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(P2.u.uF, 0);
    gl.uniform2f(P2.u.uRes, W, H);
    gl.uniform2f(P2.u.uGrid, gw, gh);
    gl.uniform1f(P2.u.uCell, cp);
    gl.uniform1f(P2.u.uCoarse, f.coarse);
    gl.uniform1f(P2.u.uLv, 7 + f.day * 3);
    gl.uniform1f(P2.u.uDay, f.day);
    gl.uniform1f(P2.u.uDpr, d);
    gl.uniform3fv(P2.u.uP, pal);
    gl.uniform1f(P2.u.uVeil, f.veil);
    const w = f.wash || [0, 0, 0, 0], wa = f.washAt || [0, 0, 1];
    gl.uniform4f(P2.u.uWash, w[0], w[1], w[2], w[3]);
    gl.uniform3f(P2.u.uWashAt, wa[0] * d, wa[1] * d, wa[2] * d);
    const gs = f.glass.slice(0, 12);
    const R = new Float32Array(48), Rs = new Float32Array(48);
    gs.forEach((g, i) => {
      R.set([g.x * d, g.y * d, g.w * d, g.h * d], i * 4);
      Rs.set([(g.r ?? 2) * d, g.a ?? 1, g.fill ?? 0.6, 0], i * 4);
    });
    gl.uniform1i(P2.u.uN, gs.length);
    gl.uniform4fv(P2.u.uR, R);
    gl.uniform4fv(P2.u.uRs, Rs);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2.5 晶体落在地上的光
    if (f.under) {
      gl.enable(gl.BLEND);
      gl.useProgram(P4.p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, underTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f.under);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.uniform1i(P4.u.uO, 1);
      gl.uniform2f(P4.u.uRes, W, H);
      gl.uniform1f(P4.u.uCell, cp);
      gl.uniform1f(P4.u.uDay, f.day);
      // 夜的光加上去，昼的影乘上去；昼夜之间两遍各按权重
      if (f.day < 0.999) {
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.uniform1f(P4.u.uMul, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (f.day > 0.001) {
        gl.blendFunc(gl.DST_COLOR, gl.ZERO);
        gl.uniform1f(P4.u.uMul, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.BLEND);
    }

    // 2.75 首页标题 AveritA（单四边形 SDF 折晶显影，仅主页运行）
    if (f.title && titleTexW > 0 && titleTexH > 0 && f.title.alpha > 0.002) {
      const T = f.title;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P5.p);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, titleQuad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, titleTex);
      gl.uniform1i(P5.u.uF, 0);
      gl.uniform1i(P5.u.uTitle, 2);
      gl.uniform2f(P5.u.uRes, W, H);
      gl.uniform2f(P5.u.uGrid, gw, gh);
      gl.uniform1f(P5.u.uCell, cp);
      gl.uniform1f(P5.u.uCoarse, f.coarse);
      gl.uniform1f(P5.u.uDay, f.day);
      gl.uniform1f(P5.u.uDpr, d);
      gl.uniform1f(P5.u.uTime, f.time);
      gl.uniform1f(P5.u.uSmooth, T.smooth);
      gl.uniform3fv(P5.u.uP, pal);
      gl.uniform4f(P5.u.uBox, T.x * d, T.y * d, T.w * d, T.h * d);
      gl.uniform2f(P5.u.uTexel, 1 / titleTexW, 1 / titleTexH);
      gl.uniform2f(P5.u.uEnter, T.enter, T.alpha);
      gl.uniform4f(P5.u.uPtr, T.ptr[0], T.ptr[1], T.ptr[2], T.ptr[3]);
      gl.uniform4fv(P5.u.uPulse, T.pulses);
      gl.uniform4f(P5.u.uScatter, T.scatter[0], T.scatter[1], T.scatter[2], T.scatter[3]);
      gl.uniform4f(P5.u.uDot, T.dot[0], T.dot[1], T.dot[2], T.dot[3]);
      gl.uniform3f(P5.u.uTint, T.tint[0], T.tint[1], T.tint[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.BLEND);
    }

    // 3. 晶体
    if (f.crystals.length) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P3.p);
      gl.uniform1i(P3.u.uF, 0);
      gl.uniform2f(P3.u.uRes, W, H);
      gl.uniform2f(P3.u.uGrid, gw, gh);
      gl.uniform1f(P3.u.uCell, cp);
      gl.uniform1f(P3.u.uDay, f.day);
      gl.uniform1f(P3.u.uDpr, d);
      gl.uniform3fv(P3.u.uP, pal);
      for (const c of f.crystals) {
        if (c.a < 0.004 || c.size < 0.5) continue;
        const m = meshes.get(c.mesh);
        if (!m) continue;
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix3fv(P3.u.uRot, true, c.rot);
        gl.uniform3f(P3.u.uC, c.x * d, c.y * d, c.size * d);
        gl.uniform3f(P3.u.uCtr, c.x * d, H - c.y * d, c.size * d);
        gl.uniform1f(P3.u.uA, c.a);
        gl.uniform3fv(P3.u.uTint, c.tint);
        gl.uniform1f(P3.u.uGlow, c.glow || 0);
        gl.bindVertexArray(m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.n);
      }
      gl.bindVertexArray(null);
    }
  }

  return { draw, mesh, setTitleTexture, state: S };
}
