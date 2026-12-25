import { reducedMotion } from './lib';
import { playFx } from './sound';
import { narrow } from './narrow';

/** 造物（抽屉行）：同步把立方体锚点放到第一行通道上，并处理抽屉展开与弹簧追踪 */
export function mountProjects(root: HTMLElement): () => void {
  const ac = new AbortController();
  const sig = { signal: ac.signal };

  const xEl = root.querySelector<HTMLElement>('.dr-x')!;
  const rows = [...root.querySelectorAll<HTMLElement>('.dr-row')];
  if (!rows.length) return () => ac.abort();

  // 窄屏展开 / 收起时按住点的那一行：上面的抽屉收拢不会把它带出屏外，板太长就慢慢提到页眉下面
  let holdId = 0;
  const release = () => cancelAnimationFrame(holdId);
  addEventListener('touchstart', release, { passive: true, ...sig });
  addEventListener('wheel', release, { passive: true, ...sig });
  const holdRow = (row: HTMLElement) => {
    release();
    const st = performance.now();
    const from = row.getBoundingClientRect().top;
    const panel = row.querySelector<HTMLElement>('.dr-panel')!.offsetHeight + 30;
    const end = from + row.querySelector<HTMLElement>('.dr-head')!.offsetHeight + panel;
    const to = Math.max(72, Math.min(from, from - (end - (innerHeight - 24))));
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - st) / 800));
      const want = from + (to - from) * (1 - (1 - k) ** 3);
      scrollBy({ top: row.getBoundingClientRect().top - want, behavior: 'instant' });
      if (k < 1) holdId = requestAnimationFrame(tick);
    };
    holdId = requestAnimationFrame(tick);
  };

  // 悬停过的那一行；指针离开列表后它留在原处，不跳回第一行
  let hover: HTMLElement | null = null;
  rows.forEach((row) => row.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && (hover = row), sig));
  // 窄屏没有悬停：立方体跟着读到的位置走。那条看不见的线随滚动从屏幕上方移到下方，首行末行都轮得到
  const readingRow = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const y = innerHeight * (0.2 + 0.56 * (max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0));
    return rows.find((r) => r.getBoundingClientRect().bottom > y) ?? rows[rows.length - 1];
  };
  rows.forEach((row) => {
    const btn = row.querySelector<HTMLButtonElement>('.dr-head')!;
    btn.addEventListener(
      'click',
      () => {
        const open = !row.classList.contains('open');
        playFx(open ? 'tap' : 'back', { jitter: 0.012 });
        rows.forEach((r) => {
          r.classList.remove('open');
          r.querySelector('.dr-head')!.setAttribute('aria-expanded', 'false');
        });
        if (!open) return;
        row.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        if (narrow.matches) return holdRow(row);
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

  const reduced = reducedMotion();
  const W = 16; // 角频率：起步干脆、加速有力（配合 dr-x 的 data-x-lock，不再被 site.ts 二次滞后抹平）
  const Z = 0.76; // 位置阻尼比：轻度欠阻尼（约 2.5% 微过冲），落位有收刹的劲头而不显弹跳
  const ZS = 1; // 尺寸阻尼比：临界阻尼，展开收起抽屉时缩放稳妥不抖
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
    const rest = narrow.matches ? readingRow() : (hover ?? rows[0]);
    if (open) {
      const r = open.querySelector('.dr-slot i')!.getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      ts = r.height;
    } else {
      const r = rest.querySelector('.dr-seat')!.getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      // 停着的几行矮，立方体也跟着小一点
      const small = rest.dataset.pace === 'paused' || rest.dataset.pace === 'archived';
      ts = small ? 44 : narrow.matches ? 52 : 64;
    }

    const at = open ?? rest;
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
      // 子步半隐式欧拉，保证高刚度弹簧在不同刷新率或偶发掉帧下手感一致
      const n = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / n;
      const k = W * W;
      const dp = 2 * Z * W;
      const ds = 2 * ZS * W;
      for (let i = 0; i < n; i++) {
        vx += (k * (tx - px) - dp * vx) * h;
        vy += (k * (ty - py) - dp * vy) * h;
        vs += (k * (ts - ps) - ds * vs) * h;
        px += vx * h;
        py += vy * h;
        ps += vs * h;
      }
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
    release();
    cancelAnimationFrame(rafId);
    ac.abort();
  };
}
