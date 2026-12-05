import { playFx } from './sound';

/** 造物（抽屉行）：同步把立方体锚点放到第一行通道上，并处理抽屉展开与临界阻尼追踪 */
export function mountProjects(root: HTMLElement): () => void {
  const ac = new AbortController();
  const sig = { signal: ac.signal };

  const xEl = root.querySelector<HTMLElement>('.dr-x')!;
  const rows = [...root.querySelectorAll<HTMLElement>('.dr-row')];
  if (!rows.length) return () => ac.abort();

  // 悬停过的那一行；指针离开列表后它留在原处，不跳回第一行
  let hover: HTMLElement | null = null;
  rows.forEach((row) => row.addEventListener('pointerenter', () => (hover = row), sig));
  rows.forEach((row) => {
    const btn = row.querySelector<HTMLButtonElement>('.dr-head')!;
    btn.addEventListener(
      'click',
      () => {
        const open = !row.classList.contains('open');
        playFx(open ? 'tap' : 'back', { gain: open ? 0.92 : 0.84, jitter: 0.012 });
        rows.forEach((r) => {
          r.classList.remove('open');
          r.querySelector('.dr-head')!.setAttribute('aria-expanded', 'false');
        });
        if (!open) return;
        row.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        setTimeout(() => {
          const r = row.getBoundingClientRect();
          if (r.bottom > innerHeight - 40 || r.top < 80) scrollBy({ top: r.top - 120, behavior: 'smooth' });
        }, 380);
      },
      sig,
    );
  });

  // 左上角点「造物」回到开头：抽屉都收起，立方体回第一行
  document.addEventListener(
    'crumb:top',
    () => {
      rows.forEach((r) => {
        r.classList.remove('open');
        r.querySelector('.dr-head')!.setAttribute('aria-expanded', 'false');
      });
      hover = null;
    },
    sig,
  );

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = 8.5;
  let px = NaN;
  let py = 0;
  let ps = 64;
  let vx = 0;
  let vy = 0;
  let vs = 0;
  let here: HTMLElement | null = null;
  let glowK = 0;
  let prev = performance.now();
  let alive = true;
  let rafId = 0;

  const render = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;
    const base = root.getBoundingClientRect();
    const open = rows.find((r) => r.classList.contains('open'));
    let tx: number;
    let ty: number;
    let ts: number;
    if (open) {
      const r = open.querySelector('.dr-slot i')!.getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      ts = r.height;
    } else {
      const r = (hover ?? rows[0]).querySelector('.dr-seat')!.getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      ts = 64;
    }

    const at = open ?? hover ?? rows[0];
    if (at !== here) {
      here?.classList.remove('here');
      at.classList.add('here');
      here = at;
    }

    tx -= base.left;
    ty -= base.top;
    if (isNaN(px) || reduced) {
      px = tx;
      py = ty;
      ps = ts;
      vx = vy = vs = 0;
    } else {
      const step = (p: number, v: number, t: number) => v + (W * W * (t - p) - 2 * W * v) * dt;
      vx = step(px, vx, tx);
      vy = step(py, vy, ty);
      vs = step(ps, vs, ts);
      px += vx * dt;
      py += vy * dt;
      ps += vs * dt;
    }

    const arrived = open ? Math.max(0, 1 - (Math.hypot(tx - px, ty - py) + Math.abs(ts - ps)) / 24) : 0;
    glowK += (arrived - glowK) * (reduced ? 1 : 1 - Math.exp(-dt * (arrived > glowK ? 2.4 : 7)));
    xEl.dataset.haloK = glowK.toFixed(3);
    xEl.style.width = xEl.style.height = `${ps.toFixed(1)}px`;
    xEl.style.transform = `translate(${(px - ps / 2).toFixed(1)}px, ${(py - ps / 2).toFixed(1)}px)`;
  };

  // 首帧同步落位，避免立方体锚点在首帧停在 (0, 0)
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
  };
}
