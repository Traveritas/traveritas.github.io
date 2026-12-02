/* 名录的进场要等开屏退了再演（首次进站时 html 上先是 booting，退场后才换成 booted；站内换页已经是 booted） */
export function whenBooted(cb: () => void) {
  const html = document.documentElement;
  if (html.classList.contains('booted')) return cb();
  const mo = new MutationObserver(() => {
    if (!html.classList.contains('booted')) return;
    mo.disconnect();
    cb();
  });
  mo.observe(html, { attributes: true, attributeFilter: ['class'] });
}
