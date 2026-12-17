import { getCollection, type CollectionEntry } from 'astro:content';
import { baseEntryId, isEnEntryId, withLang, type Lang } from './i18n';

/* 三处：路径名 = 集合名；名字定为梦面那一个 */
export const SECS = {
  articles: { t: '断章', en: 'FRAGMENTS', ave: 'articles-enter' },
  moments: { t: '闪念', en: 'GLIMPSES', ave: 'moments-enter' },
  projects: { t: '造物', en: 'ARTIFACTS', ave: 'projects-enter' },
} as const;
export type Sec = keyof typeof SECS;
export const ORDER: Sec[] = ['articles', 'moments', 'projects'];

/** 主标与小副标：英文模式下反置（英文主标 + 中文小副标） */
export function secLabel(sec: Sec, lang: Lang) {
  const s = SECS[sec];
  return lang === 'en' ? { main: s.en, sub: s.t } : { main: s.t, sub: s.en };
}

/** 条目的基础 slug（去掉 .en / /index.en 后缀）与实际语言 */
export const entrySlug = (e: { id: string }) => baseEntryId(e.id);
export const entryLang = (e: { id: string }): Lang => (isEnEntryId(e.id) ? 'en' : 'zh');

/** 某一处的全部条目：新的在前（同一天按 slug）。
    lang === 'en' 时优先取同目录 .en.md，缺则静默回退到中文原篇 */
export async function entriesOf<K extends Sec>(k: K, lang: Lang = 'zh'): Promise<CollectionEntry<K>[]> {
  const all = await getCollection(k, (e: { data: { draft?: boolean } }) => !e.data.draft);
  const zh = new Map<string, CollectionEntry<K>>();
  const en = new Map<string, CollectionEntry<K>>();
  for (const e of all) {
    const base = baseEntryId(e.id);
    if (isEnEntryId(e.id)) en.set(base, e);
    else zh.set(base, e);
  }
  const picked: CollectionEntry<K>[] = [];
  if (lang === 'zh') {
    picked.push(...zh.values());
  } else {
    const keys = new Set([...zh.keys(), ...en.keys()]);
    for (const base of keys) {
      const e = en.get(base) ?? zh.get(base);
      if (e) picked.push(e);
    }
  }
  return picked.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || baseEntryId(b.id).localeCompare(baseEntryId(a.id)));
}

/** 三处合在一起、拉平成一行一条（寻找 / 标签页用）：新的在前 */
export async function allEntries(lang: Lang = 'zh') {
  const { plain, firstLine, strip } = await import('./text');
  const out = [];
  for (const sec of ORDER) {
    for (const e of await entriesOf(sec, lang)) {
      const slug = entrySlug(e);
      const d = e.data as { title?: string; plainTitle?: string; description?: string; tags?: string[]; date: Date };
      out.push({
        sec,
        id: slug,
        lang: entryLang(e),
        href: withLang(`/${sec}/${slug}/`, lang),
        title: d.plainTitle || plain(d.title || '') || firstLine(e.body ?? ''),
        desc: plain(d.description || ''),
        tags: d.tags ?? [],
        date: d.date,
        text: strip(e.body ?? '').replace(/\s+/g, ' '),
      });
    }
  }
  return out.sort((a, b) => b.date.valueOf() - a.date.valueOf() || a.id.localeCompare(b.id));
}
export type Flat = Awaited<ReturnType<typeof allEntries>>[number];
