---
# ─────────────────────────────────────────────────────────────
#  项目模板 · 复制到 src/content/projects/ 后改名即可
#
#  · 文件名就是 URL：my-project.md → /projects/my-project/
#  · 编号 PRJ-01 / PRJ-02 … 按 date 先后自动编号，最旧的为 PRJ-01，不用手写
#  · 项目没有脚手架，复制本文件是最快的方式
#  · 以 _ 开头的文件会被 loader 跳过（**/[^_]*.md），可用来暂存草稿
# ─────────────────────────────────────────────────────────────

title: 项目名 # 必填。纯文本字段，不解析 markdown，也不支持 [[醒|梦]]
description: 一句话说清它是什么。 # 选填。列表页标题下的副标题
date: 2026-09-24 # 必填。越早编号越小，同时决定列表页从新到旧的排序
status: 进行中 # 自由文本，原样显示在标题下
pace: slow # 选填。名录里这一行的轻重：active / slow / paused / archived，缺省 slow
draft: true # 写完改 false。draft 不进构建、不进列表页

# links:                               # 选填。页尾「相关链接」，没有就整块不出
#   - label: GitHub 仓库               #   href 必须是完整 https:// 地址（schema 校验 url）
#     href: https://github.com/Traveritas/traveritas.github.io

# related:                             # 选填。页尾「关联记述」互链，href 写站内路径（不做 url 校验）
#   - label: 《母题探索记录：从碎块到花》——三轮探索与两次否决的完整记录
#     href: /articles/motif-exploration-log/

# note:                                # 选填。页尾的琥珀左边注
#   awake: 醒面的注记，冷静、笃定，像给自己留下的朴素记录。   # awake 与 dream 两个都必须写，
#   dream: “梦面的注记，可以是一句诗性的引用。”          # 只给一个会校验失败
---

一句话说明这个项目要做什么。

## 意图

- 它要解决什么、为什么值得做
- 边界：明确不做什么

## 路径

- [x] 已经完成的一步
- [ ] 正在进行的一步

任务清单中：已勾选的是琥珀色 ✓，未勾选的是灰色 ○。

h2 的小节序号（01、02、03）由构建期插件 src/markdown/ordinal.mjs 自动注入，标题里不要再手写编号。
