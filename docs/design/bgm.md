# 环境声（BGM）· 两态音频与流水线

站点的背景音乐：醒 / 梦各一套 **开场（intro + 一遍 loop 的合并稿）→ loop（→ outro）**，
两态同长同格、并行同相位，长按入梦时不是「切歌」，而是**跟着那根 -4° 线一起交叉换面**。
开场把原来分开的 intro 与 loop 第一遍合成一条母带，intro→loop 的接缝修在母带内部；
开场演到尽头，运行时在同一采样点上由 loop 无缝续上。outro 成片目前**备而不用**（见 §3.3）。

---

> **2026-12-25 起**：站上默认放的是「未晞」（钢琴，编曲 Opus 5.6；内部叫 `piano`）（`public/audio/piano/`，开场 26.667s + 循环 53.333s，两面同长），
> 下面 §1–§2 写的是最初那首「忘言」（编曲 Opus 5.5 与 Traveritas；内部叫 `first`，成片原样留在 `public/audio/`）。两首都登记在 `src/data/tracks.ts`：
> 每首带自己的目录、版本号、开场与循环的边界、以及**音效用哪个调**。运行时（§3）对哪首都一样。
> - 钢琴的源 wav 在 `design/mocks/bgm-piano/`（不进仓库），成片是 `libmp3lame -q:a 8`，两面响度差 ≤0.1 dB，解码样点数与源逐一相等。
>   换稿后改 `tracks.ts` 里的 `version`。
> - 加一首：两面各一条 open / loop（同长、同相位、接缝干净），在 `tracks.ts` 添一行；调不在现有两种里的话，
>   给 `synth.py` 加一张挪音表，再在 `export-fx.py` 的 `KEYS` 里登记。
> - 切换的入口是打开「声音」时展开的八面（`src/scripts/deck.ts`）：一首曲子对应一颗星，星的名字、形与颜色写在 `tracks.ts` 的 `star` 里，加了曲子就自动多一颗。
> - 切换：`sound.ts` 的 `setTrack(id)` 负责换曲（淡出 → 从新曲子的开场重来，音效一起换调，选择记在 `localStorage['xm-track']`）。

## 1. 资产

成片在 `public/audio/`，六个文件，随站点一起发布：

| 文件 | 段落 | 时长 | 成片响度 | 真峰值 | 体积 |
| --- | --- | --- | --- | --- | --- |
| `wake-open.mp3` | 醒 · 开场（intro+一遍 loop） | 76.364s | −15.20 LUFS | −6.97 dBTP | 766 KB |
| `wake-loop.mp3` | 醒 · 循环 | 50.909s | −14.45 LUFS | −6.74 dBTP | 553 KB |
| `wake-outro.mp3` | 醒 · 收束（**运行时不用**） | 18.182s | −19.94 LUFS | −8.31 dBTP | 178 KB |
| `dream-open.mp3` | 梦 · 开场（intro+一遍 loop） | 76.364s | −15.38 LUFS | −0.71 dBTP | 931 KB |
| `dream-loop.mp3` | 梦 · 循环 | 50.909s | −14.38 LUFS | −0.63 dBTP | 706 KB |
| `dream-outro.mp3` | 梦 · 收束（**运行时不用**） | 19.091s | −18.53 LUFS | −6.12 dBTP | 170 KB |

源文件**不进仓库**（`D:\myDownloads\personalwebsite-<awake|dream>-<intro+loopAB|loopAB|outro>.wav`）。
开场是 `intro+loopAB` 合并母带、loop 是独立源，都是各自一整次渲染（接缝修在母带内部）；
醒面最近一轮换稿（2026-09-28 深夜的 `-newest`）**母带与 loop 同批换掉**，梦面与醒面的
outro 一字未动。换音频要重跑流水线，成片才跟着变；
仓库里存成片，是为了别处 clone 下来也能直接 build。
重跑会一并刷新 `src/data/bgm-assets.ts`（成片版本号 + `OPEN_SEAM`），**别漏提交它**——
它是换稿后浏览器肯取新曲子的唯一依据（详见 §2）。

> **换稿注意**：两态 open 与两态 loop **必须同长**，这是两态相位与 bed 时间轴的前提
> （`sound.ts` 取两态时长的较小者当共同长度，不等长会把另一边截胡）。
> 开场母带里 intro→loop 的边界目前定在 25.454562s（1221819 样本 @48k，经互相关核实：
> dream 的 intro 段与旧 intro 源逐样本一致正好到此，awake 的 loop 头窗也在同一位置
> 对齐），记在流水线的 `OPEN_SEAM_SAMPLE`。换稿重渲染母带若动了 intro 长度，要改它，
> 并用 `analyze.mjs` 的接缝体检重新核实。`-newest` 一稿按同法复核过：母带尾段与 loop 源
> 全长相关 0.80（旧稿 0.69），峰值仍落在旧稿同样的 +2 样本偏置上——边界未动。
> 醒侧换稿留档：`personalwebsite-awake-intro.old.*`（首版）→ `.prev.*`（第二版）→
> 独立 intro（第三版）→ 合并进 `intro+loopAB` 母带（第四版，接缝修在内部）→
> `-newest`（第五版母带 + 第四版 loop 源，2026-09-28 深夜，母带与 loop 同批换）。
> 第四版母带存档为 `personalwebsite-awake-intro+loopAB.v4.*`；第三版 loop 源仍是
> `awake-loopAB-new.wav`（与第五版换稿前的 `personalwebsite-awake-loopAB.wav` 逐字节相同）。

## 2. 等响流水线

```
node design/audio/normalize-bgm.mjs              # 重跑：测量 → 定增益 → 编码 → 自检
node design/audio/normalize-bgm.mjs --check      # 只测量不写文件
node design/audio/normalize-bgm.mjs --src <目录>  # 换源目录
```

- **量什么**：EBU R128 积分响度（LUFS）＋真峰值，用 `loudnorm` 只读一遍。
  不用 RMS：K 加权计入高频，而两态的音色分工正是「醒＝更清晰、梦＝更模糊」，
  同样 RMS 下更亮的那条听起来更响，按 LUFS 才是听感对齐。
- **怎么对齐**：默认 `--align whole`——把一态的 **open+outro** 拼成一段 programme
  量积分响度（loop 已包含在 open 里，不重复计入），两态之间用**一个**增益差对齐。
  这样整态的内部起伏（intro→loop 的落差）原样保留，不重写编曲。
  代价是逐段仍有小残差，本轮实测 open 差 0.22 dB、loop 差 0.51 dB——loop 占播放
  时间的绝大部分，听感上足够。
  另有一档 `--align segment`：open/loop/outro 逐段各自对齐，换面时任何时刻都不跳音量，
  但会把 awake 自己的 intro→loop 落差改成 dream 的。
  **用户 2026-09-27 选定「先整体对齐」**，故默认 whole。
- **增益已收拢**：2026-09-28 深夜换 `-newest` 稿后全量重跑，awake 落在 **−7.89 dB**
  （新母带比上一版热约 2 dB，故比冻结期的 −5.87 dB 更退）；dream 是参考态，仍 0 dB。
  成片整态差 0.01 dB，逐段残差最大 1.41 dB（outro 段，整体对齐的必然代价）。
- **参考形态**：`dream`。它的电平即目标，一个 bit 不动；只调另一态。
- **编码**：始终从无损源编一次（`libmp3lame -q:a 8` ≈100 kbps），不二次编码；
  编完再量一遍，偏差超 0.25 dB 就用残余量从源重编。
  > **为什么从 q4 降到 q8**（2026-10-27）：q4（≈165 kbps）一条 open 就 1.56 MB，
  > 线上实测（GitHub Pages，日本节点，RTT 1.0–1.6 s、均速 100–180 KB/s）光下载
  > 就要 9–15 s，正是「开声后十几秒才听见」的来源。逐档对比后定在 q8：
  > - **无缝前提不受影响**：解码后样点数仍与源 wav **逐一相等**
  >   （open 3665455、loop 2443637），`loop=true` 的无缝性来自 LAME 标签裁掉
  >   编码填充，与码率无关。开场内部接缝、loop 循环边界的跳变值实测与源 wav
  >   相差 <0.3 dB，即接缝特征由母带本身决定，不是编码引入的。
  > - **听感**：梦面源带宽到 19.6 kHz，q8 截至 15.0 kHz（q6/q7 亦为 15.6 kHz）；
  >   醒面源本身只到 10.8 kHz，q8 的按频段编码噪声比信号低 20–23 dB。
  >   环境音乐作阅读背景，这一档换来的 40% 体积划算。若要再压，q9（≈82 kbps）
  >   把梦面 8–12k 段砍到 −49.5 dBFS 噪声、醒面 8–12k 归零，**不可取**。
  > - 解码开销与码率无关（实测 76 s 立体声约 80 ms），瓶颈纯在网络，故降码率
  >   是线性收益。若要再往下压首包，下一步是**拆 open**（只发 25.45 s 的 intro，
  >   约 0.3 MB，loop 由既有预排接力），而不是继续降码率。
- **自检**：最后拿真正要发布的六个文件拼成整态再量一次，两态差值与容差一起打印，
  报告落在 `design/audio/out/normalize-report.json`。
- **成片版本号与 OPEN_SEAM**：成片文件名是固定的（`wake-loop.mp3` 等），换稿后 URL
  不变，浏览器就会一直拿缓存里的旧曲子——早先 `fetch` 还带着 `force-cache`，更不回源，
  于是出现「线上文件明明已更新，耳朵听到的还是上一版」。故流水线按六个成片内容算
  一个短版本号，写进 **`src/data/bgm-assets.ts`**（生成物，**必须一起提交**），运行时
  装进 URL 查询串：`/audio/wake-loop.mp3?v=bc55ed38`。内容一变 URL 就变，缓存自然失效。
  同文件还带 `OPEN_SEAM`（开场母带里 intro→loop 的边界，秒）：开场中段被换面拦下时，
  运行时用它从 bed 接上 loop 的当前相位（见 §3.3）。

顺带一个体检脚本：`node design/audio/analyze.mjs <目录>`——看开场母带内部接缝、
开场尽头→loop 文件开头的虚拟接缝（bed 的接力点）、loop 自身循环边界、分段包络。
**换音频后建议先跑它**：循环文件若在末尾淡出、或长度不成整小节，`loop=true` 会在
接缝处留一记咔或错拍。

## 3. 运行时

`src/scripts/sound.ts`（`BaseLayout` 里在 `initReality()` 之后调用），微章在
`src/components/chrome/Sound.astro`（左下角常驻）。

### 3.1 时间线：一条弧线 + 墙钟锚点

弧线零点（`epoch`）＝ 开场开始那一刻的**墙钟毫秒**，存在 `sessionStorage['xm-sound']`：

```
t <  openDur        → 开场，从 open 的 t 秒处接上
t ≥  openDur        → loop，相位 = (t − openDur) mod loopDur
```

于是站内换页、以及「关一下就回来」，音乐都落在**同一条时间线上**，
不会每次从零重来——「它可能随时消失，又随时可能重新被记起」。
**例外**：关声超过 `OFF_RESET_MS`（10 秒）再打开，就当人走远了——弧线弃掉
（`epoch` 重设），从零点重演开场。关了多久由存下来的 `offAt` 判断，跨页也有效。
段落时长也一并存下，换页时缓冲还没到手也能算准相位（否则会退化成从 loop 头重来）。

### 3.2 两态并行、等功率交叉

两条 loop 常驻并行、**同相位**，醒度（`reality.ts` 的 `wakeMix()`）每 140 ms 采一次，
驱动 `sin/cos` 等功率交叉（τ = 0.14 s）。长按那 2.2 秒里，声音与线同步走，
中途松手也会跟着退回原面——不是「闩锁时才换歌」。

**交叉余量**：两态 loop 实测近乎不相关（r = 0.013）但瞬态峰值对齐，等功率相加会
冲到 +2.34 dBFS。故按解码后素材的真实峰值算一条 `1 − D·sin(πm)` 余量曲线
（本片源 D ≈ 0.16，交叉中段压到 0.86），把峰按在 −0.5 dB 之下。素材换了会自动重算。

### 3.3 开场（open）

- **open**：一态一条（intro+一遍 loop 的合并稿）。首次开启按当时那一面从 0 接入；
  弧线还在 open 段内就接着放（关一下就回来时，开场也从中断处续上），过了就直接落
  bed。1.1 s 淡入。
- **预排接力**：bed 的起点在开场起步时就按音频钟排到开场尽头的那个采样点——
  Web Audio 本就支持排未来时刻，轮询只负责补迟到的缓冲。开场→loop 之间没有空档。
  （旧实现等 140ms 轮询在开场结束后补排 loop，会漏出 60–200ms 的静音，2026-09-28 修掉。）
- **开场中段换面**：intro 段内（弧线位置 < `OPEN_SEAM`）→ 收掉开场、bed 从 loop 0
  接上、这半段弧线抹掉；已在开场自带的 loop 一遍里 → 开场硬停、bed 按当前相位无缝
  续上、弧线向后挪一整个 loop——音乐不回头、不重播刚听过的那一段。
- **outro：运行时不用**（2026-09-27 用户裁定「结束时直接淡出，不需要再切换到 outro」）。
  关声＝ `master` 直接淡出 1.0 s（open / loop 一起收，所以开场演到一半关声也是同一条
  淡出），随后停源并 `ctx.suspend()`。`public/audio/*-outro.mp3` 与流水线里的 outro
  一格留着备查，但站上一个字节都不会请求它；要用回来，改 `haltPlayback()` 一处。

### 3.4 自动播放与省流

- **新访客首屏绝不出声**：三路音量默认都是 0，首次开启必须是一次点按（浏览器策略）。
- 音量跨来访记在 `localStorage['xm-mix']`（三路的值 + 各自关之前的值）。记着的音量不为 0 时，
  进页就试着接上；浏览器不给许可（这一页还没有用户激活）就不假装在播——音量条照旧显示、
  淡一档（`.is-waiting`），等访客在页面上第一次点按或敲键再接上（`armUnlock`）。
  弧线（epoch）仍只记在这次来访的 sessionStorage 里：新一次来访从开场重演。
- 未开启时**一个字节都不取**；开启后先要当前形态的 open（真要演开场时才等它），
  loop 并行起步，另一态 loop 随后预取（`requestIdleCallback` 带 timeout 兜底，
  页面常驻动画会把纯 idle 回调饿住）。outro 不在预取之列。
- 切走标签页：声音退到 0.22（「世界在此处悬停」），回来即复原；时间轴不中断。
- 关声后 `ctx.suspend()`，不留后台音频（Ave 的人声那一路还开着时不挂起）。

#### `resume()` 永不 settle（2026-10-27 修的）

没有用户激活时，Chrome 的 `AudioContext.resume()` **既不 resolve 也不 reject**，就那么挂着
（实测：这一次加载里挂十几秒，之后访客点了页面也不动，只有重新调用一次 `resume()` 才会活）。
原先 `ensureCtx()` 直接 `await ctx.resume()`，于是 `turnOn()` 永久卡死在这一行：`on` 早已置真、
音量与图标照常显示，却一个源都没建、一个字节都没取，也永远走不到 `armUnlock`——症状就是
「刷新后有音量却不出声，关一下再打开才响」。

现在 `resume()` 只当一个「差不多该好了」的信号（`settleResume`，600 ms 或 `statechange` 先到者），
要不要出声一律看 `ctx.state === 'running'`。起不来就退回待开启态并挂上 `armUnlock`，
访客下一次点按 / 敲键接上。

配套的两处「界面说实话」：

- `isLive()` 只表示**这一路开着**（音量 > 0），三路同一个标准；图标的第三态（起伏 / 呼吸）由它驱动，
  见 §3.4.1。它与「此刻真的有没有样本在流」是两件事：后者是 `isSounding()`——还要 `ctx` 在跑、
  环境声还要源真的起来了。曲子还在缓冲、浏览器还没给许可，都靠 `isSounding()` 判断，只用于
  滑条的 `.is-waiting` 淡一档与调试（2026-10-28 作者定：图标说的是这一路的状态，不是电平表）。
- `ctx` 的 `statechange` 会重画一次；被系统掐停（来电、音频中断）而 `on` 仍亮着时挂 `armUnlock`，
  下次点按只把 ctx 跑起来、时间轴不动。

`load()` 的失败不再钉死：`inflight` 在 `finally` 里摘掉，一次网络抖动不会让那条曲子
在整次来访里永久取不到。

### 3.4.1 三路音量

工具栏「声音 / 回响」展开成绕星的三圈弧，由内到外：**环境声（BGM）/ Ave（人声）/ 音效（FX）**，三路互不相干。
每圈的图标钉在最下面（星正右方），点它开关那一路（关时记下当前值，再点回到它；从没开过就落到默认值）；
滑条从图标沿圈往上走，最内一圈走满 90°，外两圈与它**等长**（所以走不到头）。拖弧、滚轮、方向键 /
Home / End 调音量，拉到 0 就是关。

- 音量到增益走平方曲线（拉到一半约 −12 dB）。环境声的那条乘在 `master` 上，与阅读页退后量相乘；
  人声单走一路 `voiceGain` 直出，不吃阅读页退后量与页内演出压声。
- 人声的 0 只管声音：Ave 照样出现、出字（她出不出现由「设置」里的 Ave 开关管）。人声从 0 拉起来时发
  `xm:ave` 的 `voice-on`（台词 voice-hello）。
- 音效（FX）是「薄片」一套（2026-12-25 换）：不写旋律，按「同一件东西被不同方式碰到」合成，每件事各有各的空间；昼夜两版，
  常用的几条有 2–4 种碰法轮着挑。源在 `design/mocks/sound-r4/synth.py` 与 `design/mocks/exit-door/sounds.py`，
  `python design/audio/export-fx.py` 出成片：`public/audio/fx/<调>-<面>-<main|exit>.bin`（一包约 300–380 KB）与清单 `src/data/fx-assets.ts`。
  走独立 `fxGain` 直出（不吃阅读页退后量）；拉起后先解眼前这一面，再解另一面，离站那几段最后，并在从 0 启封时播放 `unlock`。
  **轻重做在成片里**（`synth.py` 的 `LEVEL`），触发处的 `gain` 只说「这一处比平常轻 / 重」。
- 离站（`exit.ts`）的几段长声用 `playExit`：可以从中间接起，素材迟到就按迟了多久往后跳，始终对着画面。
- 接口（`sound.ts`）：`getLevel / setLevel / toggleLevel / rememberLevel / isLive / isSounding / onLevels / playFx / playExit / setTrack`，
  `toolstar.ts` 与 `site.ts` 直接调。

**图标的三个状态**（`.ts-vch`，由 `aria-pressed` 与 `.is-live` 两个点决定）：

| 状态 | 判据 | 表现 |
| --- | --- | --- |
| 关 | 音量 = 0 | 形状压平（弦成点、菱形成横线、四道光滑到 `.ts-vch` 的 `--fg-faint`），无动画 |
| 开 | 音量 > 0 | 形状展开、颜色到 `--fg-soft` |
| 响 | 上面再加 `.is-live` | 颜色到 `--fg`，并起动画：环境声三根弦 `ts-str`（1.7 / 1.3 / 2.3 s）、Ave 亮面 `ts-breathe`（2.6 s）、音效四道光 `ts-rays`（2.1 s） |

`.is-live` 由 `isLive()` 给，等于「音量 > 0」，**三路一个标准**：曲子还在缓冲时它照样起伏，
Ave 没开口时亮面也照常呼吸。要判断「此刻真有样本在流」用 `isSounding()`（进 `.is-waiting`
的淡一档与调试），两件事分开。`prefers-reduced-motion` 下三种动画都关掉，只留前两态的形状与颜色。

### 3.4.2 Ave 人声的整包预取

人声一句一个文件，共 31 个 clip、合计 320 KB（`public/audio/ave/`）。早先每一句都在
开口那一刻才发请求，冷连接 + TTFB 就要一两秒，而 `ave.ts` 原来是 `await playVoice()`
之后才揭开字幕——那两三秒的空白就是这么来的。

现在 `ave.ts` 在 `initAve()` 里把全部 clip 的地址交给 `sound.ts` 的 `prefetchVoices()`；
**人声那一路一开**（打开声音面板、或记着的音量不为 0 时进页）就整包取回、解好，
此后任何一句都是零等待（串行取，避免并发 `decodeAudioData` 挤占主线程）。

- 没开声就一个字节都不取；中途关掉就停下，剩下的等下次开声补齐（已取的命中缓存）。
- `navigator.connection.saveData` 为真时跳过预取，用到了再取。
- 兜底：`playVoice(src, maxWaitMs)` 超时返回 `null` 且**不再补放**——字已经走完、
  声音才到反而错位，不如这一句安静；buffer 照样留在缓存里。`ave.ts` 传
  `VOICE_WAIT`（1.2 s），只在整包还没取完的那一两句上才可能走到。
- 限速实测（RTT 1200 ms / 150 KB/s）：预取后首字 **94 ms**，不预取 **1384 ms**；
  本地网络下整包 31 个 clip 约 300 ms 取完。

### 3.5 阅读页的页面级电平

长文页与关于页用 `BaseLayout` 的 `bgm="reading"` 声明意图（落到 `body[data-bgm="reading"]`），
整支曲子退 **−5 dB**（`sound.ts` 的 `READING_TRIM_DB`）——只是让开路，不是换一套音。
挂的是 `master`（进场包络那个节点），所以 open / loop 一起退，两态等响关系不变。
数字只在那一个常数里，改它两态同时挪。项目详情页若也想要，加同一个 prop 即可。

### 3.6 微章

> 站上已换成工具栏「声音」里的三圈音量（§3.4.1），微章只剩样式预览页的样张；样张点一下开关的是环境声那一路。

左下角常驻（左中留给 Rail、首屏右下留给入梦检验标尺）。构型为**音律微弦 · 悬停舒展微章**（32×30px 半透明磨砂树脂微体）。
内部为 3 根极细（1.25px）光学声学发丝：静＝平卧浅灰短点（2.5px），响＝琥珀流光随质数周期呼吸起伏，梦面带有混响柔焦（`filter: blur(0.35px)`）。
常态零文字干扰；光标移入或聚焦时向右平滑舒展至 98px，文字恒定保持：醒面「环境声」↔ 梦面「回响」，开/关状态由后方徽标（ON/OFF）及微弦振幅呈现。文案随长按换面（`data-morph` + `data-dream`）；开关态由 `html[data-sound="on"]` 统一驱动，阅读页（`body[data-bgm="reading"]`）整颗自动退避至 48% 透明度。无 JS 时整块隐藏。样张在 `/styleguide/` §五。



## 4. 验收

```
npm run build                        # 必须 100% 静态编译通过
node design/.shot-styleguide.cjs     # 样式预览页截图（含微章样张）
node design/audio/normalize-bgm.mjs --check   # 换音频后：先确认两态仍等响
node design/audio/analyze.mjs        # 换音频后：接缝与循环边界体检
```

浏览器实测要点（dev 上有 `window.__sound.state() / .probe(ms)` 调试口）：

1. 点「声音」里环境声的图标开声 → `ctx: running`，`bedIn` ≈ 76.36（开场在演、bed 已预排在弧线 76.364 处）；
2. 开场走完 → `loops: wake:run dream:run`，两态同相位，接力处听感连续无空档；
3. 长按入梦 → 2.2 秒内 `mix` 0→1、两态增益沿 sin/cos 交叉、余量同步下压；
4. 开场中段换面 → intro 段内：bed 从 loop 0 接上、`arc` 重锚；loop 段内：
   `bedPhase` > 0、`arc` 向前跳一整个 loop（音乐不回头）；
5. 换页 → `arc` 连续、不开场重演；
6. 关声 → `master` 直接归零（不接 outro）、`ctx: suspended`、探针电平为 0；
7. 关 3 秒再开 → `arc` 接着走（不重置）；关 12 秒再开 → `arc` 重置到 ~0、开场从头；
8. 长文页 / 关于页 → `state().master` ≈ 0.562（−5 dB），首页为 1。

## 5. 已知取舍

- 两态的 open 是**不同形状**：dream 从近乎无声涨起来，awake 一上来就在。
  整体等响对齐的是积分响度，故开场头几秒两态仍有明显落差——这是编曲的性格差异
  （醒＝边界明确、梦＝模糊），不是没对齐。
- `awake-open` 的源母带真峰值 +0.16 dBTP（超界）；套上本态增益 −7.89 dB 后成片
  −7.37 dBTP，安全。若未来把 awake 调回 0 dB 附近，需先在源上留峰顶余量。
- 母带里的 loop 一遍与独立的 loop 源**不是逐样本同一渲染**（重渲染差异；两处边界
  实测与 loop 自身循环边界几乎一致，接力点成立，见 `analyze.mjs`）。若实听开场→loop
  的接力仍有可闻错位，后备方案：流水线改为从母带按 `OPEN_SEAM_SAMPLE` 切出 loop 成片
  （三处接缝同源），换稿时一并裁定。
- `dream-loop` 的真峰值 −0.77 dBTP，是全场最紧的一处；若要再压低整体，
  改 `normalize-bgm.mjs` 的 `ABSOLUTE_TARGETS`（一组数，两态一起挪）。
- 运行时不做整体衰减（`master` 从 1 起），交付的就是用户自己的电平；
  若嫌作为阅读背景偏响，在 `sound.ts` 的 `master` 上挂一个常数即可（两态同时降，等响关系不变）。
- **iOS 的侧边静音拨片会连 Web Audio 一起静掉**（`<video>` 不受影响、Web Audio 受影响）：
  拨片开着时页面管线照常运转、耳朵里却是无声，某些版本上是极低电平的失真残余
  （听感即「很小的杂音」）。JS 读不到拨片状态，属系统行为——排查「iOS 没声音」先看拨片
  （2026-09-28 实测归因：iOS 18.7 诊断数据全绿，ctx 恒 48k、mp3 解码样本数与源 wav
  逐样本一致、信号管线完好，而拨片开着时全程无声）。同日 AudioContext 改为随设备
  采样率创建（原先锁 48000）：锁固定率就得走 WebKit 的实时重采样（Bug 154538 一族
  的失真路径），跟随设备让 `decodeAudioData` 的离线重采样把 48k 素材对齐过去，更稳。
- mp3 的无缝依赖解码器按 LAME 标签裁掉编码填充：**Chromium 实测样点数与源 wav 逐个相等**
  （`design/audio/out/normalize-report.json` 的 `samples` 字段），故 `loop=true` 即刻无缝。
  换格式（如 ogg/opus）需重新验证这一条。
