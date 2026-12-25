# 像素收音机与工作台（2026-12-25 从站里收下来的）

站上只用八面。这里是接进站里、跑通过的那一版，留着以后用；原型与来由看上一层的 `flow.html`。

| 这里 | 原来的位置 |
| --- | --- |
| `deck-machine.js` | `src/scripts/deck-machine.js`（着色器，一套拼法编一个程序） |
| `deck.ts` | `src/data/deck.ts`（七处构件的名字与号） |
| `deck-with-machine.ts` | `src/scripts/deck.ts`（八面 / 机器可切换，圆盘边上收起、展开、工作台三种状态） |
| `Deck.astro` | `src/components/chrome/Deck.astro` |
| `bench.astro` | `src/pages/bench/index.astro`（英文页 `src/pages/en/bench/` 只包一层） |
| `bench.css` | `src/styles/site.css` 末尾 |
| `deck-shots.cjs` | `scripts/deck-shots.cjs` |

接回去还要补：`Base.astro` 与 `site.ts` 的 place 加 `bench`；换页落定时调 `deckRoute()`；`toolstar.ts` 点空白与 Esc 先调 `deckCollapse()`、
走到工作台时收起圆盘；`i18n.ts` 的 `deck` 加 open 听歌的小装置 / swap 点一处，换那一处 / toBench 去工作台 / bench 工作台 / benchDesc / kind 样子 / dice 随机拼一台。

默认那台每画一张约 6 毫秒，最复杂的约 10 毫秒（测试机，220×220）；真手机没试过。
