import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { render } from 'astro:content';
import { entriesOf, entrySlug } from './entries';
import { excerpt } from './excerpt';
import { uiOf, withLang, type Lang } from './i18n';

/* 阅读器里没有 CSS，也没有长按换面：只给醒面。
   :::dream 块整块去掉（块内可能还有 div，按层数配对）；[[醒|梦]] 本来就只把醒面写进正文。 */
function wakeOnly(html: string): string {
  const open = '<div data-side="dream">';
  let out = '';
  let i = 0;
  for (;;) {
    const start = html.indexOf(open, i);
    if (start < 0) return out + html.slice(i);
    out += html.slice(i, start);
    let depth = 0;
    const tag = /<\/?div\b[^>]*>/g;
    tag.lastIndex = start;
    let m: RegExpExecArray | null;
    while ((m = tag.exec(html))) {
      depth += m[0][1] === '/' ? -1 : 1;
      if (depth === 0) break;
    }
    i = m ? tag.lastIndex : html.length;
  }
}

/* 站内的 /… 链接与图片在阅读器里要写成绝对地址 */
const absolutize = (html: string, site: URL) =>
  html.replace(/(\s(?:href|src))="\/(?!\/)/g, `$1="${new URL('/', site).href}`);

export async function buildRss(context: APIContext, lang: Lang) {
  const site = context.site!;
  const ui = uiOf(lang);
  const container = await AstroContainer.create();
  const articles = await entriesOf('articles', lang);

  const items = await Promise.all(
    articles.map(async (a) => {
      const { Content } = await render(a);
      const html = await container.renderToString(Content);
      const slug = entrySlug(a);
      return {
        title: a.data.title,
        description: a.data.description ?? excerpt(a.body ?? ''),
        content: absolutize(wakeOnly(html), site),
        pubDate: a.data.date,
        link: withLang(`/articles/${slug}/`, lang),
      };
    }),
  );

  return rss({
    title: ui.rssTitle,
    description: ui.rssDesc,
    site,
    items,
    customData: `<language>${ui.htmlLang}</language>`,
  });
}
