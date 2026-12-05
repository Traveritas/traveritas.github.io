import { navigate } from 'astro:transitions/client';
import { playFx } from './sound';
import { whenBooted } from './booted';

/** 断章（焦点轮）：挂载交互并在首帧同步完成滚筒排布，避免未定位时重叠闪现 */
export function mountArticles(root: HTMLElement): () => void {
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  document.body.dataset.scrollPan = '0.15';

  const items = [...root.querySelectorAll<HTMLElement>('.wh-it')];
  const ticks = [...root.querySelectorAll<HTMLButtonElement>('.wh-rail button')];
  const xEl = root.querySelector<HTMLElement>('.wh-x')!;
  ticks.forEach((b, k) => b.style.setProperty('--k', String(k)));

  const N = items.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => innerHeight * 0.56;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  // 回来时停在上次那一篇
  const last = Number(sessionStorage.getItem('articles-wheel') || 0);
  if (last > 0) scrollTo({ top: last * step(), behavior: 'instant' as ScrollBehavior });

  let s = scrollY / step();
  let entry = reduced ? 0 : 2.6; // 进场：多转 2.6 格再减速停下（更紧凑，更快入焦）
  let t0 = Infinity;
  let leave = 0;
  let leaving = -1;
  let focus = -1;
  let rafId = 0;
  let alive = true;

  const go = (i: number) => scrollTo({ top: clamp(i, 0, N - 1) * step(), behavior: reduced ? 'instant' : 'smooth' });

  // 滚轮：攒够一格就转一篇，转的时候锁一下，免得触控板一下滑过好几篇
  let acc = 0;
  let lockUntil = 0;
  addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now();
      acc += e.deltaY;
      if (now < lockUntil) return;
      if (Math.abs(acc) > 30) {
        go(Math.round(scrollY / step()) + Math.sign(acc));
        acc = 0;
        lockUntil = now + 420;
      }
    },
    { passive: false, ...sig },
  );
  addEventListener(
    'scrollend',
    () => {
      const i = Math.round(scrollY / step());
      if (Math.abs(scrollY - i * step()) > 2) go(i);
    },
    sig,
  );
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') (e.preventDefault(), go(Math.round(scrollY / step()) + 1));
      if (e.key === 'ArrowUp' || e.key === 'PageUp') (e.preventDefault(), go(Math.round(scrollY / step()) - 1));
    },
    sig,
  );
  ticks.forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.to)), sig));

  // 悬停在没聚焦的那篇上：虚化减轻一些，看得出能点
  let hov = -1;
  items.forEach((li, i) => {
    const a = li.querySelector('a')!;
    a.addEventListener('pointerenter', () => (hov = i), sig);
    a.addEventListener('pointerleave', () => hov === i && (hov = -1), sig);
  });
  const hk = items.map(() => 0);

  items.forEach((li, i) => {
    li.querySelector('a')!.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        if (i !== focus) return go(i);
        if (leaving >= 0) return;
        leaving = i;
        sessionStorage.setItem('articles-wheel', String(i));
        const href = (e.currentTarget as HTMLAnchorElement).href;
        // 题目飞到读页 h1 的位置（.sheet 760 宽、正文左边距 76、顶 112+72）
        const t = li.querySelector<HTMLElement>('.wh-t')!;
        const r = t.getBoundingClientRect();
        const tx = Math.max(12, innerWidth / 2 - 380 + 76) - r.left;
        const ty = 112 + 72 - r.top;
        t.classList.add('fly');
        t.style.transformOrigin = '0 0';
        t.style.transform = `translate(${tx}px, ${ty}px) scale(${34 / parseFloat(getComputedStyle(t).fontSize)})`;
        setTimeout(() => navigate(href), reduced ? 0 : 480);
      },
      sig,
    );
  });

  // 字数在焦点落定时往上数
  const countUp = (li: HTMLElement) => {
    const b = li.querySelector<HTMLElement>('.wh-count');
    const n = Number(li.dataset.n);
    if (!b || reduced) return;
    const st = performance.now();
    const tick = () => {
      if (!alive) return;
      const k = Math.min(1, (performance.now() - st) / 900);
      b.textContent = Math.round(n * (1 - (1 - k) ** 3)).toLocaleString();
      if (k < 1) requestAnimationFrame(tick);
    };
    tick();
  };

  let prev = performance.now();
  const render = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;
    const target = scrollY / step();
    s += (target - s) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
    // 进场：先快后慢地把多转的几格收回来
    if (entry > 0 && Number.isFinite(t0)) {
      const k = Math.max(0, Math.min(1, (now - t0) / 1450));
      entry = 2.6 * (1 - k) ** 3;
    }
    if (leaving >= 0) leave = Math.min(1, leave + dt * 2.6);
    const pos = s + entry;
    xEl.dataset.haloF = clamp(pos, 0, Math.max(0, N - 1)).toFixed(3);
    const R = innerHeight * 0.62;
    const f = clamp(Math.round(target), 0, Math.max(0, N - 1));
    if (N > 0 && f !== focus && entry < 0.45) {
      if (focus >= 0) playFx('hover', { jitter: 0.02, gain: 0.5, pan: 0 });
      focus = f;
      items.forEach((li, i) => li.classList.toggle('f', i === f));
      ticks.forEach((b, i) => b.classList.toggle('f', i === f));
      countUp(items[f]);
    }
    items.forEach((li, i) => {
      const d = i - pos;
      const ang = clamp(d * 0.36, -1.7, 1.7); // 一格约 20°
      const y = Math.sin(ang) * R;
      let z = (Math.cos(ang) - 1) * R;
      const x = y * 0.2493; // 沿 14° 往右下
      let a = Math.max(0, Math.cos(ang)) ** 1.6;
      const sc = 1 - Math.min(Math.abs(d), 3) * 0.1;
      let blur = Math.min(8, Math.abs(d) * 1.8);
      let spread = 0;
      if (leaving >= 0 && i !== leaving) {
        const e = leave * leave;
        z -= 900 * e;
        spread = Math.sign(d || 1) * 260 * e;
        a *= 1 - e;
        blur += 6 * e;
      }
      hk[i] += ((i === hov && i !== focus ? 1 : 0) - hk[i]) * (1 - Math.exp(-dt * 10));
      blur *= 1 - hk[i] * 0.6;
      a = Math.min(1, a * (1 + hk[i] * 0.35));
      if (leaving >= 0 && i === leaving) blur = 0;
      li.style.transform = `translate3d(${x}px, ${y + spread}px, ${z}px) rotateX(${-ang}rad) scale(${sc})`;
      li.style.opacity = a.toFixed(3);
      li.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : '';
      (li.firstElementChild as HTMLElement).style.pointerEvents = Math.abs(d) < 2.5 ? '' : 'none';
      li.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
    });
  };

  // 先同步排好首帧位置，再标记 .on 显示（杜绝未排布时的重叠闪现）
  whenBooted(() => {
    if (!alive) return;
    t0 = performance.now();
    render(t0);
    root.classList.add('on');
  });
  render(performance.now());

  const loop = (now: number) => {
    if (!alive || !root.isConnected) return;
    render(now);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    alive = false;
    cancelAnimationFrame(rafId);
    ac.abort();
    delete document.body.dataset.scrollPan;
  };
}
