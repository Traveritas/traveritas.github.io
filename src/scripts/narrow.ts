/** 窄屏（与 site.css / lists.css 里的断点一致）。用 .matches 现取，转屏后跟着变 */
export const narrow = matchMedia('(max-width: 760px)');

/** 窄屏的停靠点：交给浏览器原生的 scroll-snap（一划只走一格，手指按着时不会被拽走）。
    只在窄屏样式里生效，见 lists.css 的 .snap-stop */
export function addSnapStops(root: HTMLElement, tops: string[]) {
  for (const top of tops) {
    const el = document.createElement('i');
    el.className = 'snap-stop';
    el.style.top = top;
    el.setAttribute('aria-hidden', 'true');
    root.append(el);
  }
}
