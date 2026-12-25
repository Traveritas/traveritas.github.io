# Backlog

只收**还没做**的事项，按处置方式分组。每条尽量带位置、证据与修法，供排期或转交直接取用。
已解决、已拍板、已作废的条目，连同各轮的测量记录与附录（夜读性攻坚、三段平台、换面卡顿、低端机卡顿），
都在 [`docs/archive/backlog-2026-09-21.md`](archive/backlog-2026-09-21.md)。2026-10-07 那次逐条拍板的决议也记在那里。

---

## 想法（作者提的，还没开始）

1. **收星听声的小装置**（2026-12-25）：想做一个可以纳入不同星星、把它们里面的声音提取出来的小装置。
   换音乐的入口就等它，所以「声音」和「设置」里都先不放换曲子的按钮。
   已经备好的：曲目清单 `src/data/tracks.ts`（现有「未晞」与「忘言」，每首带自己的调）、`sound.ts` 的 `setTrack(id)`
   （淡出后从新曲子的开场重来，音效一起换调，选择会记住）。加曲子的要求见 `docs/design/bgm.md` 开头。
   原型：`design/mocks/star-listen/`（index.html：八面 / 薄片 / 弦；deck.html：从「声音」点开的样子，八面 / 磁带机，作者否了这版磁带机；style.html：三种风格，作者选了像素；bench.html：收音机似的方盒 + 七处可换构件；flow.html：整条路（圆盘边上的小机器 → 原地展开 → 工作台），构件全开放、一首曲子对应一颗星；已接进站里（`src/scripts/deck.ts`），作者定为只用八面、打开「声音」就展开；收音机与工作台整套收在 `machine-in-site/`，以后可能用；先 `node build.mjs`）。
2. **闪念里多张图片的排布**（2026-12-25）：作者不太喜欢现在名录入口处多张图的排法，以后重想。
   现状在 `src/pages/moments/index.astro`、`src/scripts/list-moments.ts` 与 `src/styles/lists.css` 的 `[data-list='moments']`。
   旧站那个「多图 · 网格 / 并排 / 轮播」的设置在新站没有接上，已经去掉，不必沿用。

## 一、主页相关

1. **主页脚本出错时的揭幕兜底（待复核）**：新主页由 `html.booted` 门控，无脚本时题记直接落定；但「脚本加载了却在揭幕前抛错」时，首屏各块（`.q .c`、`.pin`、`.s-hero .rise` 等）是否会停在 `opacity:0`，需要复核，必要时补 CSS keyframes 兜底。
2. **`.sr-only` 各写一份**（主页、404）：提取进 `global.css` 全站复用。
3. **新导览轨小字对比度未普查**：`Rail.astro` / `Gauge.astro` 的半隐小字没按合成后的不透明度测过，可用 `design/.sweep-night.cjs` 的 C 段补测。
4. ghost 重影标签在暗底上的观感，待观察。

## 二、等 BaseLayout 改动一起做

1. **og:image + JSON-LD**：BaseLayout 加 `og:image`（先做一张 1200×630 默认图放进 `public/og/`），`twitter:card` 升为 `summary_large_image`，加 `og:locale zh_CN`。JSON-LD 最小集：主页 `WebSite` + `Person`，文章页 `BlogPosting`。
2. **article:published_time / modified_time**：BaseLayout 加可选 props，文章页传 `date.toISOString()`；content schema 加可选的 `updated`。
3. **skip link**：BaseLayout 的 body 首位加 `.sr-only`「跳到正文」。
4. **`scripts/overnight.ts` 改动态 import**（只有主页用得到）：静态页现在白白多载约 1.5KB gzip。
5. **五个 init 没有异常隔离**：`initBoot(); initChrome(); initNight(); initMorph(); initReality();` 顺序裸调，一个抛错后面全挂。各自加 try/catch。
6. **揭幕期焦点被面纱遮住**（WCAG 2.4.11）：进门时给 `.page` 设 `inert`，`booted` 后移除。
7. **面包屑 + BreadcrumbList**（文章 / 项目详情页），和 1 的 JSON-LD 一起做。

## 三、性能（可独立排期）

1. **新主页第 2 幕偶发首次显影卡顿**：滚到造物幕（scrollY≈2900）时偶尔出一帧约 180ms，是玻璃板模糊滤镜第一次进入视口时的光栅化。可试：给 `.slab .win svg` 预先加 `will-change: filter`；或者把滚动驱动的 `filter: blur()` 换成静态两层交叉淡化。
2. **线景地形几何搬进顶点着色器**（低优先）：Worker 里每帧约 4–5ms，已经不占主线程。
3. 回退字体 `size-adjust` / `ascent-override` 调参（低优先）。
4. 测量备忘：两版主页的 TBT 数字不能直接比，要比首帧排版的 trace 时长。复测脚本是 `design/.perf-home.cjs`。不要往页面里注入 rAF 循环来测帧率，注入本身就会逼出主线程帧。

## 四、验证欠账

- 全部性能结论都是实验室级（没有 CrUX/RUM）。上线 `web-vitals` 一方 RUM 后，复验字体 P0 和 LCP。
- GitHub Pages 实际的 Cache-Control / br 支持没有线上验证过。
- 没用真实屏幕阅读器（NVDA/VoiceOver）测过；200% 缩放、Windows 高对比度模式也没测。
