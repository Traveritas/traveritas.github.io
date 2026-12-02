/* lab 原型用：条目太少看不出形态时，拿现有条目重复填到 n 条（填出来的打 fill 标记） */
export function fill<T>(list: T[], n: number) {
  const out: { e: T; fill: boolean; i: number }[] = list.map((e, i) => ({ e, fill: false, i }));
  for (let i = list.length; list.length && i < n; i++) out.push({ e: list[i % list.length], fill: true, i });
  return out;
}

export const LABS = [
  { href: '/lab/halos/', t: '晶体 · 衬底' },
  { href: '/lab/articles-wheel/', t: '断章 · 焦点轮' },
  { href: '/lab/moments-field/', t: '闪念 · 散页场' },
  { href: '/lab/moments-line/', t: '闪念 · 时间带' },
  { href: '/lab/projects-prism/', t: '造物 · 展台棱柱' },
  { href: '/lab/projects-drawer/', t: '造物 · 抽屉行' },
  { href: '/lab/projects-pillars/', t: '造物 · 光柱列' },
];
