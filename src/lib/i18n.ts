/* 全站多语言工具与文案表（纯 TS，无 Node / Astro 依赖，服务端与客户端脚本共用）。
   约定：中文留在根路径 /，英语走 /en/；英文版内容与中文同目录，以 .en.md / index.en.md 命名。 */

export type Lang = 'zh' | 'en';
export const LANGS: readonly Lang[] = ['zh', 'en'];
export const LANG_KEY = 'xm-lang';

export function langOf(input: URL | string): Lang {
  const p = typeof input === 'string' ? input : input.pathname;
  return p === '/en' || p.startsWith('/en/') ? 'en' : 'zh';
}

export function currentLang(): Lang {
  if (typeof document !== 'undefined' && document.documentElement.dataset.lang === 'en') return 'en';
  if (typeof location !== 'undefined') return langOf(location.pathname);
  return 'zh';
}

export function otherLang(lang: Lang): Lang {
  return lang === 'en' ? 'zh' : 'en';
}

export function stripLang(pathname: string): string {
  if (pathname === '/en' || pathname === '/en/') return '/';
  return pathname.startsWith('/en/') ? pathname.slice(3) : pathname;
}

export function withLang(path: string, lang: Lang): string {
  if (lang === 'zh') return path;
  if (/^https?:\/\//.test(path) || /^\/(?:lab|legacy|nexus)(?:\/|$)/.test(path)) return path;
  if (path === '/') return '/en/';
  if (path === '/en' || path.startsWith('/en/')) return path;
  return `/en${path.startsWith('/') ? path : `/${path}`}`;
}

export function swapLang(pathname: string, to: Lang, search = '', hash = ''): string {
  return `${withLang(stripLang(pathname), to)}${search}${hash}`;
}

/** 英文版条目 id 判定：foo.en.md → foo.en，dir/index.en.md → dir/index.en 或 dir.en */
export const isEnEntryId = (id: string) => /(?:\/index)?\.en$/.test(id);
export const baseEntryId = (id: string) => id.replace(/(?:\/index)?\.en$/, '');

/** 标签可选英文显示名映射（未填则沿用原标签名） */
export const TAG_LABELS: Record<string, string> = {};
export const tagLabel = (tag: string, lang: Lang) => (lang === 'en' ? TAG_LABELS[tag] ?? tag : tag);

/** 项目状态映射：仅译默认中文状态，自定义英文/花体（INDEV、ALPHA 等）原样保留 */
const STATUS_LABELS: Record<string, string> = {
  进行中: 'In Progress',
  构想中: 'Concept',
  已完成: 'Completed',
  已完结: 'Completed',
  暂停: 'Paused',
};
export const statusLabel = (status: string, lang: Lang) => (lang === 'en' ? STATUS_LABELS[status] ?? status : status);

/** 站壳文案 */
export const UI = {
  zh: {
    htmlLang: 'zh-CN',
    ogLocale: 'zh_CN',
    ogLocaleAlt: 'en_US',
    siteName: 'AveritA 的昼梦叙集',
    homeKick: '的昼梦叙集',
    homeKickDream: '',
    siteDesc: '在即将醒来的那一瞬，世界究竟是在成形，还是正在融化？',
    rssTitle: 'AveritA 的昼梦叙集 · 断章',
    rssDesc: '随笔、项目，与一些尚在成形的东西。',
    rssHref: '/rss.xml',
    exitStay: '留下',
    exitGo: '前往',
    exitLabel: '外链',
    exitOnce: '只问一次',
    exitAlways: '每次都问',
    skip: '跳过',
    crumbLabel: '位置',
    navLabel: '去处',
    backTop: '回到开头',
    elsewhere: '别处',
    langSwitch: 'EN',
    langLabel: '语言',
    langCurrent: '中',
    find: '寻找',
    findPlaceholder: '标题、正文、标签里的字',
    findNone: '这里没有。',
    findEnter: '回车 · 去找',
    gateDesc: '通往 NEXUS 的门。',
    enterProject: '进入这一件',
    backTo: (name: string) => `回到${name}`,
    back: '返回',
    photos: (n: number) => `${n} 张`,
    articlesRail: '篇目',
    articleNth: (i: number) => `第 ${i} 篇`,
    lostLine: '尚未命名的风景，永不停留的思绪...回去吧？',
    lostBack: '退回原处',
    toolsLabel: '工具',
    moreTools: '更多工具',
    destLabel: '去处',
    tagsLabel: '标签',
    monthsLabel: '年月',
    volLabel: '音量',
    volOf: (name: string) => `${name} 音量`,
    off: '关',
    on: '开',
    setLabel: '设置',
    setUi: '界面',
    setAve: 'Ave',
    cursorLabel: '光标',
    cursorCustom: '自绘',
    cursorSystem: '系统',
    keepFaceLabel: '记住面',
    motionLabel: '动态',
    motionFull: '完整',
    motionLight: '从简',
    aveSpeak: '说话？',
    aveYes: '好',
    aveNo: '不',
    aveChat: '闲聊？',
    avePage: '文章里？',
    aveReveal: '字幕',
    aveHold: '停留',
    aveAnchor: '位置',
    aveVol: '音量',
    aveVolHint: '→ 声音',
    aveReset: '再认识一次',
    aveClose: '收起',
    pageSheet: '本页',
    tocHeading: '目录 · CONTENTS',
    fontSize: '字号',
    sizeS: '小',
    sizeM: '中',
    sizeL: '大',
    lineHeight: '行距',
    leadM: '常',
    leadL: '疏',
    dockLabel: '阅读底栏',
    dockFace: '换面',
    dockWake: '唤醒',
    dockNight: '入夜',
    dests: {
      home: '主页',
      articles: '断章',
      moments: '闪念',
      projects: '造物',
      nexus: 'NEXUS',
      legacy: '旧处',
      github: 'GitHub',
      rss: 'RSS',
    },
    tools: {
      face: { wake: '重归夜色', dream: '唤醒世界', sub: 'FACE', aria: '换面' },
      sound: { wake: '声音', dream: '回响', sub: 'SOUND', aria: '声音' },
      go: { wake: '去处', sub: 'GO', aria: '去处' },
      find: { wake: '寻找', sub: 'FIND', aria: '寻找' },
      page: { wake: '本页', sub: 'PAGE', aria: '本页' },
      set: { wake: '设置', sub: 'PREFS', aria: '设置' },
    },
    deck: {
      play: '放',
      stop: '停',
      by: '编曲',
    },
    vols: {
      bgm: { main: '环境声', sub: 'BGM' },
      voice: { main: 'Ave', sub: 'VOICE' },
      fx: { main: '音效', sub: 'FX' },
    },
  },
  en: {
    htmlLang: 'en',
    ogLocale: 'en_US',
    ogLocaleAlt: 'zh_CN',
    siteName: 'AveritA · Folio of Reveries',
    homeKick: 'Folio of Reveries',
    homeKickDream: 'Somnia Diurna',
    siteDesc: 'In the instant before waking, is the world taking shape, or melting away?',
    rssTitle: 'AveritA · Folio of Reveries · Fragments',
    rssDesc: 'Essays, projects, and things still taking shape.',
    rssHref: '/en/rss.xml',
    exitStay: 'Stay',
    exitGo: 'Go',
    exitLabel: 'Links',
    exitOnce: 'Ask once',
    exitAlways: 'Always ask',
    skip: 'Skip',
    crumbLabel: 'Location',
    navLabel: 'Sections',
    backTop: 'Back to top',
    elsewhere: 'Elsewhere',
    langSwitch: '中',
    langLabel: 'Lang',
    langCurrent: 'EN',
    find: 'Find',
    findPlaceholder: 'Titles, text, or tags',
    findNone: 'Nothing here.',
    findEnter: 'Enter · Find',
    gateDesc: 'The gate to NEXUS.',
    enterProject: 'Open this one',
    backTo: (name: string) => `Back to ${name}`,
    back: 'Back',
    photos: (n: number) => `${n} photos`,
    articlesRail: 'Entries',
    articleNth: (i: number) => `Entry ${i}`,
    lostLine: 'An unnamed horizon, thoughts that never stay... head back?',
    lostBack: 'Return',
    toolsLabel: 'Tools',
    moreTools: 'More tools',
    destLabel: 'Go',
    tagsLabel: 'Tags',
    monthsLabel: 'Months',
    volLabel: 'Volume',
    volOf: (name: string) => `${name} volume`,
    off: 'Off',
    on: 'On',
    setLabel: 'Prefs',
    setUi: 'UI',
    setAve: 'Ave',
    cursorLabel: 'Cursor',
    cursorCustom: 'Custom',
    cursorSystem: 'System',
    keepFaceLabel: 'Keep face',
    motionLabel: 'Motion',
    motionFull: 'Full',
    motionLight: 'Reduced',
    aveSpeak: 'Speak?',
    aveYes: 'Yes',
    aveNo: 'No',
    aveChat: 'Chatter?',
    avePage: 'In posts?',
    aveReveal: 'Text',
    aveHold: 'Stay',
    aveAnchor: 'Place',
    aveVol: 'Volume',
    aveVolHint: '→ Sound',
    aveReset: 'Meet again',
    aveClose: 'Close',
    pageSheet: 'Page',
    tocHeading: 'CONTENTS · 目录',
    fontSize: 'Size',
    sizeS: 'S',
    sizeM: 'M',
    sizeL: 'L',
    lineHeight: 'Lead',
    leadM: 'Med',
    leadL: 'Wide',
    dockLabel: 'Reading bar',
    dockFace: 'Face',
    dockWake: 'Wake',
    dockNight: 'Night',
    dests: {
      home: 'Home',
      articles: 'Fragments',
      moments: 'Glimpses',
      projects: 'Artifacts',
      nexus: 'NEXUS',
      legacy: 'Archive',
      github: 'GitHub',
      rss: 'RSS',
    },
    tools: {
      face: { wake: 'Return to night', dream: 'Wake the world', sub: '换面', aria: 'Switch face' },
      sound: { wake: 'Sound', dream: 'Echoes', sub: '声音', aria: 'Sound' },
      go: { wake: 'Go', sub: '去处', aria: 'Go' },
      find: { wake: 'Find', sub: '寻找', aria: 'Find' },
      page: { wake: 'Page', sub: '本页', aria: 'Page' },
      set: { wake: 'Prefs', sub: '设置', aria: 'Preferences' },
    },
    deck: {
      play: 'Play',
      stop: 'Stop',
      by: 'Arr.',
    },
    vols: {
      bgm: { main: 'BGM', sub: '环境声' },
      voice: { main: 'Ave', sub: '人声' },
      fx: { main: 'FX', sub: '音效' },
    },
  },
} as const;

export const uiOf = (lang: Lang) => UI[lang];
