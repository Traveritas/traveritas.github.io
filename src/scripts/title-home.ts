/* ─────────────────────────────────────────────────────────────
   AveritA 首页半抽象晶构铭文 · 生命周期与交互控制
   · 零逐帧布局读取：仅在挂载与 Resize 时烘焙一次自定义晶构 SDF 并缓存矩形。
   · 与轻量 SVG 光学线稿层（14° 中轴 / 双 A 共鸣光弧 / i 顶四芒晶星）共享 680×180 坐标系。
   · 交互彩蛋：
       1. 指针靠近：局部 14° 折光棱镜聚焦 + 晶面折痕提亮
       2. 双 A 镜像共鸣：悬停首 A 或末 A，对岸 A 同步折光，顶部镜像光弧悄然亮起
       3. i 顶四芒晶星：悬停 i 时四芒星轻旋 45° 并绽放光针
       4. 点击 / 轻触：自触点沿 14° 铺开 Bayer 像素碎晶涟漪，瞬息融化再重凝
       5. 三门呼应：悬停断章 / 闪念 / 造物时，标题折射内里染上对应淡色
   ───────────────────────────────────────────────────────────── */

import { bakeTitleTexture, type TitleBake } from './title-sdf';
import { playFx } from './sound';

export interface TitleGroundApi {
  setTitleTexture: (data: Uint8Array, w: number, h: number) => void;
}

export interface TitleDrawPayload {
  x: number;
  y: number;
  w: number;
  h: number;
  enter: number;
  alpha: number;
  smooth: number;
  ptr: [number, number, number, number];
  pulses: Float32Array;
  dot: [number, number, number, number];
  tint: [number, number, number];
}

export interface HomeTitleController {
  mount: (root: Element, now: number, isBoot: boolean) => void;
  unmount: () => void;
  onBootDone: (now: number) => void;
  step: (
    now: number,
    dt: number,
    smoothTime: number,
    mouse: number[],
    viewA: number,
    reduced: boolean,
    doorTint: number[] | null,
  ) => TitleDrawPayload | null;
}

const BASE_TINT: [number, number, number] = [0.92, 0.89, 1.0];
const PULSE_MS = 1380;
const ENTER_MS = 1280;
const MAX_PULSES = 4;

interface PulseWave {
  u: number;
  v: number;
  start: number;
  active: boolean;
}

export function createHomeTitle(ground: TitleGroundApi | null): HomeTitleController {
  let stage: HTMLElement | null = null;
  let bake: TitleBake | null = null;
  let rect = { left: 0, top: 0, width: 0, height: 0 };
  let ready = false;
  let ro: ResizeObserver | null = null;
  let resizeTimer = 0;

  let enterStart = -1;
  let waitingBoot = false;

  // 指针与 i 顶星核柔化态
  const ptr = { u: 0.5, v: 0.5, focus: 0, letter: -1 };
  let iHover = 0;
  let starBoost = 0;

  // 4 道并发点击碎晶涟漪（连点叠加，旧波自然演完不重置）
  const waves: PulseWave[] = Array.from({ length: MAX_PULSES }, () => ({ u: 0.5, v: 0.5, start: -1e9, active: false }));
  const pulseBuf = new Float32Array(MAX_PULSES * 4);
  const tint: [number, number, number] = [...BASE_TINT];

  function refreshRect() {
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function rebake() {
    if (!ground || !stage) return;
    refreshRect();
    const next = bakeTitleTexture(stage);
    if (!next) return;
    bake = next;
    ground.setTitleTexture(next.data, next.width, next.height);
    ready = true;
    stage.classList.add('is-gl');
  }

  function scheduleRebake() {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => rebake(), 90);
  }

  function onClick(e: MouseEvent) {
    if (!stage || !bake || !ready) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    refreshRect();
    const x0 = rect.left - bake.padX;
    const y0 = rect.top - bake.padY;
    const u = Math.max(0.05, Math.min(0.95, (e.clientX - x0) / Math.max(bake.boxW, 1)));
    const v = Math.max(0.1, Math.min(0.9, (e.clientY - y0) / Math.max(bake.boxH, 1)));
    // 优先用空闲槽位；全满时只复用最早发起（最接近淡出）的那一道
    let slot = waves.find((w) => !w.active);
    if (!slot) {
      slot = waves.reduce((oldest, cur) => (cur.start < oldest.start ? cur : oldest), waves[0]);
    }
    slot.u = u;
    slot.v = v;
    slot.start = performance.now();
    slot.active = true;
    starBoost = 1;
    const pan = Math.max(-0.35, Math.min(0.35, (e.clientX / Math.max(innerWidth, 1) - 0.5) * 0.6));
    playFx('hover', { gain: 0.72, jitter: 0.02, pan });
  }

  function unmount() {
    clearTimeout(resizeTimer);
    ro?.disconnect();
    ro = null;
    if (stage) {
      stage.removeEventListener('click', onClick);
      stage.classList.remove('is-gl');
    }
    removeEventListener('resize', scheduleRebake);
    stage = null;
    bake = null;
    ready = false;
    waitingBoot = false;
    ptr.focus = 0;
    ptr.letter = -1;
    iHover = 0;
    starBoost = 0;
    for (const w of waves) w.active = false;
    pulseBuf.fill(0);
  }

  function mount(root: Element, now: number, isBoot: boolean) {
    unmount();
    if (!ground) return;
    const target = root.querySelector<HTMLElement>('.home .title-stage');
    if (!target) return;
    stage = target;
    waitingBoot = isBoot;
    enterStart = isBoot ? -1 : now;

    stage.addEventListener('click', onClick);
    addEventListener('resize', scheduleRebake, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => scheduleRebake());
      ro.observe(stage);
    }

    // 自定义几何字形不依赖 WebFont，直接烘焙即可
    rebake();
  }

  function onBootDone(now: number) {
    if (!waitingBoot) return;
    waitingBoot = false;
    enterStart = now + 40;
    if (stage && !ready) rebake();
    else refreshRect();
  }

  function step(
    now: number,
    dt: number,
    smoothTime: number,
    mouse: number[],
    viewA: number,
    reduced: boolean,
    doorTint: number[] | null,
  ): TitleDrawPayload | null {
    if (!stage || !bake || !ready || viewA < 0.002) return null;

    const k = (r: number) => (reduced ? 1 : 1 - Math.exp(-dt * r));
    const x = rect.left - bake.padX;
    const y = rect.top - bake.padY;
    const w = bake.boxW;
    const h = bake.boxH;

    // 1) 进场凝晶进度（0 → 1.6）
    let enter = 1.6;
    if (!reduced) {
      if (waitingBoot || enterStart < 0) enter = 0;
      else enter = Math.max(0, Math.min(1.6, ((now - enterStart) / ENTER_MS) * 1.6));
    }

    // 2) 指针聚焦、悬停字符与双 A 镜像共鸣
    const mx = mouse[0];
    const my = mouse[1];
    const rawU = (mx - x) / Math.max(w, 1);
    const rawV = (my - y) / Math.max(h, 1);
    const dxOut = Math.max(rect.left - mx, 0, mx - (rect.left + rect.width));
    const dyOut = Math.max(rect.top - my, 0, my - (rect.top + rect.height));
    const distOut = Math.hypot(dxOut, dyOut);
    const near = reduced ? 0 : Math.max(0, 1 - distOut / 96);
    const focusT = near * near * (3 - 2 * near);

    if (focusT > 0.01) {
      const cu = Math.max(0, Math.min(1, rawU));
      const cv = Math.max(0, Math.min(1, rawV));
      ptr.u += (cu - ptr.u) * k(11);
      ptr.v += (cv - ptr.v) * k(11);
    }
    ptr.focus += (focusT - ptr.focus) * k(focusT > ptr.focus ? 8 : 4.5);

    let hovIdx = -1;
    if (distOut < 20 && bake.charCenters.length) {
      let bestD = Infinity;
      for (let i = 0; i < bake.charCenters.length; i++) {
        const d = Math.abs(rawU - bake.charCenters[i][0]);
        if (d < bestD) {
          bestD = d;
          hovIdx = i;
        }
      }
    }
    ptr.letter = hovIdx >= 0 ? (hovIdx + 0.5) / bake.charCenters.length : -1;

    // i 顶晶星微光响应
    const dotDx = (rawU - bake.dotUv[0]) * w;
    const dotDy = (rawV - bake.dotUv[1]) * h;
    const dotDist = Math.hypot(dotDx, dotDy);
    const wantI = reduced ? 0 : hovIdx === 4 ? 1 : Math.max(0, 1 - dotDist / 72);
    iHover += (wantI - iHover) * k(7);
    starBoost += (0 - starBoost) * k(3.0);

    // 3) 4 道并发点击 14° 碎晶波纹
    for (let i = 0; i < MAX_PULSES; i++) {
      const wv = waves[i];
      const o4 = i * 4;
      if (wv.active && !reduced) {
        const elapsed = now - wv.start;
        if (elapsed >= PULSE_MS) {
          wv.active = false;
          pulseBuf[o4] = 0;
          pulseBuf[o4 + 1] = 0;
          pulseBuf[o4 + 2] = 0;
          pulseBuf[o4 + 3] = 0;
        } else {
          const t = Math.max(0, elapsed / PULSE_MS);
          const p = 1 - Math.pow(1 - t, 1.65);
          const s = Math.sin(Math.min(1, t * 5) * (Math.PI * 0.5));
          pulseBuf[o4] = wv.u;
          pulseBuf[o4 + 1] = wv.v;
          pulseBuf[o4 + 2] = p;
          pulseBuf[o4 + 3] = s;
        }
      } else {
        pulseBuf[o4 + 3] = 0;
      }
    }

    // 4) 三门悬停淡色呼应
    const targetTint = doorTint
      ? [
          BASE_TINT[0] * 0.55 + doorTint[0] * 0.45,
          BASE_TINT[1] * 0.55 + doorTint[1] * 0.45,
          BASE_TINT[2] * 0.55 + doorTint[2] * 0.45,
        ]
      : BASE_TINT;
    for (let i = 0; i < 3; i++) {
      tint[i] += (targetTint[i] - tint[i]) * k(3.2);
    }

    return {
      x,
      y,
      w,
      h,
      enter,
      alpha: viewA,
      smooth: reduced ? 0 : smoothTime,
      ptr: [ptr.u, ptr.v, ptr.focus, ptr.letter],
      pulses: pulseBuf,
      dot: [bake.dotUv[0], bake.dotUv[1], iHover, starBoost],
      tint: [tint[0], tint[1], tint[2]],
    };
  }

  return { mount, unmount, onBootDone, step };
}
