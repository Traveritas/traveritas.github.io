import { reducedMotion } from './lib';
import { whenBooted } from './booted';
import { addSnapStops, narrow } from './narrow';

/** 闪念（斜线时间带）：同步落位首帧并前移时间线起跑点，消除进页后的长空白 */
export function mountMoments(root: HTMLElement): () => void {
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  document.body.dataset.scrollPan = '0';

  const world = root.querySelector<HTMLElement>('.tl-world')!;
  const line = root.querySelector<HTMLElement>('.tl-line')!;
  const xEl = root.querySelector<HTMLElement>('.tl-x')!;
  const L = parseFloat(getComputedStyle(root).getPropertyValue('--L')) || 2000;
  const reduced = reducedMotion();
  const C = Math.cos((14 * Math.PI) / 180);
  const S = Math.sin((14 * Math.PI) / 180);

  const its = [...root.querySelectorAll<HTMLElement>('.tl-it')].map((el) => ({
    el,
    arm: el.querySelector<HTMLElement>('.tl-arm')!,
    card: el.querySelector<HTMLElement>('.tl-card')!,
    d: Number(el.dataset.d),
    hang: parseFloat(el.style.getPropertyValue('--hang')),
    ch: 0, // 卡片高（ResizeObserver 量，图加载完会变）
    reel: 0, // 被吸住的程度：收线 + 镜头对准它
    up: el.classList.contains('up'),
    th: 0, // 摆角
    w: 0,
    tw: 0, // 侧转
    tww: 0,
    born: -1,
  }));

  its.forEach((it) => {
    it.el.style.transform = `translate(${it.d * C}px, ${it.d * S}px)`;
    it.ch = it.card.offsetHeight;
  });

  const ro = new ResizeObserver(() => its.forEach((it) => (it.ch = it.card.offsetHeight)));
  its.forEach((it) => ro.observe(it.card));

  // 磁吸：滚轮在动的时候不管它；滚轮停下 600ms（拖滚动条 / 键盘则是 200ms）以后，才吸到最近的那个交点
  let idle = 0;
  let lastWheel = -1e9;
  const nearest = (y: number) => its.reduce((b, it) => (Math.abs(it.d - y) < Math.abs(b.d - y) ? it : b), its[0]);
  const arm = (ms: number) => {
    clearTimeout(idle);
    if (narrow.matches) return; // 窄屏由 scroll-snap 停靠
    idle = window.setTimeout(() => {
      if (performance.now() - lastWheel < 580) return arm(600);
      const n = nearest(scrollY);
      if (n && Math.abs(n.d - scrollY) > 1) scrollTo({ top: n.d, behavior: reduced ? 'instant' : 'smooth' });
    }, ms);
  };
  addEventListener('wheel', () => ((lastWheel = performance.now()), arm(600)), { passive: true, ...sig });
  addEventListener('scroll', () => arm(performance.now() - lastWheel < 580 ? 600 : 200), sig);
  addEventListener(
    'keydown',
    (e) => {
      if (!its.length) return;
      const k = its.indexOf(nearest(scrollY));
      const to =
        e.key === 'ArrowDown' || e.key === 'ArrowRight'
          ? k + 1
          : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
            ? k - 1
            : -9;
      if (to === -9) return;
      e.preventDefault();
      scrollTo({ top: its[Math.max(0, Math.min(its.length - 1, to))].d, behavior: 'smooth' });
    },
    sig,
  );

  addSnapStops(root, its.map((it) => `${it.d}px`));
  // 线是斜着走的，横着划也该走得动：左划往后一条，右划往前一条（贴着屏边起手的留给系统返回）
  let tx = -1;
  let ty = 0;
  root.addEventListener(
    'touchstart',
    (e) => {
      const p = e.touches[0];
      tx = e.touches.length === 1 && p.clientX > 24 && p.clientX < innerWidth - 24 ? p.clientX : -1;
      ty = p.clientY;
    },
    { passive: true, ...sig },
  );
  root.addEventListener(
    'touchend',
    (e) => {
      if (tx < 0 || !its.length || !narrow.matches) return;
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      tx = -1;
      if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const k = its.indexOf(nearest(scrollY)) - Math.sign(dx);
      scrollTo({ top: its[Math.max(0, Math.min(its.length - 1, k))].d, behavior: reduced ? 'instant' : 'smooth' });
    },
    { passive: true, ...sig },
  );

  let t0 = Infinity;
  let alive = true;
  let rafId = 0;
  let lock = 1;
  let s = scrollY;
  let vPrev = 0;
  let vSm = 0;
  let prev = performance.now();

  const render = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;
    const sOld = s;
    s += (scrollY - s) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
    const v = (s - sOld) / Math.max(dt, 1e-3);
    const acc = (v - vPrev) / Math.max(dt, 1e-3);
    vPrev = v;
    vSm += (v - vSm) * (1 - Math.exp(-dt * 8));

    const nn = its.length ? nearest(s) : null;
    const settle = Math.max(0, 1 - Math.abs(vSm) / 300);
    let cam = 0;
    for (const it of its) {
      it.reel += ((it === nn ? lock * settle : 0) - it.reel) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
      if (it.reel < 0.001) continue;
      const near = Math.max(0, 1 - Math.abs(it.d - s) / 70) ** 2;
      const off = (it.hang * (1 - it.reel * 0.6) + near * 40 + it.ch - 40) / 2;
      cam += it.reel * (it.up ? -off : off);
    }
    const camMax = innerHeight * 0.4;
    cam = Math.max(-camMax, Math.min(camMax, cam));
    world.style.transform = `translate3d(${-s * C}px, ${-s * S - cam}px, 0)`;
    xEl.style.transform = `translateY(${(-cam).toFixed(1)}px)`;
    // 让地面流光与三层细雨顺着 14° 时间轴的滚动方向产生视差位移
    const h = Math.max(innerHeight, 1);
    document.body.dataset.panX = (((s * C) / h) * 0.72).toFixed(4);
    document.body.dataset.panY = (-(((s * S + cam) / h) * 0.72)).toFixed(4);

    // 进场：线从接近当前焦点左侧（-120px）起势，避免在大屏上白白空等 ~400ms 才摸到第一条
    const el = Number.isFinite(t0) ? Math.max(0, (now - t0) / 1000) : 0;
    const reach = reduced ? 1e9 : Number.isFinite(t0) ? s - 120 + el * 1850 : -1e9;
    line.style.setProperty('--draw', reduced ? '1' : String(Math.max(0, Math.min(1, (reach + 2000) / (L + 2000)))));

    if (nn) {
      const gap = Math.abs(nn.d - s);
      lock += (Math.max(0, 1 - gap / 140) - lock) * (1 - Math.exp(-dt * 10));
      xEl.dataset.haloLock = lock.toFixed(3);
    }

    for (const it of its) {
      const near = Math.max(0, 1 - Math.abs(it.d - s) / 70) ** 2;
      it.el.style.setProperty('--near', near.toFixed(3));
      it.el.style.setProperty('--reel', it.reel.toFixed(3));
      if (it.born < 0 && it.d < reach) {
        it.born = now;
        it.el.classList.add('live');
        it.th = reduced ? 0 : (it.up ? -1 : 1) * (0.9 + Math.random() * 0.4);
        it.tw = reduced ? 0 : (Math.random() - 0.5) * 1.6;
      }
      if (it.born < 0) continue;
      const kSpring = it.up ? 34 : 20;
      const drive = (-acc * 0.000028 - vSm * 0.00004) * (it.up ? -1 : 1);
      it.w += (-kSpring * it.th - 3.2 * it.w + drive * 40) * dt;
      it.th += it.w * dt;
      const twT = Math.max(-0.9, Math.min(0.9, vSm * 0.0011));
      it.tww += (-26 * (it.tw - twT) - 4.5 * it.tww) * dt;
      it.tw += it.tww * dt;
      const age = (now - it.born) / 680;
      const fly = reduced ? 0 : Math.max(0, 1 - age) ** 3;
      const zoff = -600 * fly;
      const yoff = (it.up ? -1 : 1) * 260 * fly;
      it.arm.style.transform = `translate3d(0, ${yoff.toFixed(1)}px, ${zoff.toFixed(1)}px) rotateZ(${it.th.toFixed(4)}rad) rotateY(${it.tw.toFixed(4)}rad)`;
      it.arm.style.opacity = String(1 - fly);
    }
  };

  whenBooted(() => {
    if (!alive) return;
    t0 = performance.now();
    render(t0);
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
    clearTimeout(idle);
    ro.disconnect();
    ac.abort();
    delete document.body.dataset.scrollPan;
    delete document.body.dataset.panX;
    delete document.body.dataset.panY;
  };
}
