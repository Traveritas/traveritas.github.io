/* ─────────────────────────────────────────────────────────────
   AveritA 首页半抽象晶构铭文 · 生命周期与交互控制
   · 零逐帧布局读取：仅在挂载与 Resize 时烘焙一次自定义晶构 SDF 并缓存矩形。
   · 与轻量 SVG 光学线稿层（14° 中轴 / 双 A 共鸣光弧 / i 顶四芒晶星）共享 680×180 坐标系。
   · 交互彩蛋：
       1. 指针靠近：局部 14° 折光棱镜聚焦 + 晶面折痕提亮
       2. 双 A 镜像共鸣：悬停首 A 或末 A，对岸 A 同步折光，顶部镜像光弧悄然亮起
       3. i 顶四芒晶星：悬停 i 时四芒星轻旋 45° 并绽放光针
       4. 点击 / 轻触：自触点沿 14° 铺开 Bayer 像素碎晶涟漪，瞬息融化再重凝（最多 4 道并发）
       5. 连点过载彩蛋：4 道涟漪尚未散尽时再点（第 5 下），标题会散成一团漂浮像素微尘，期间不响应点击与悬停特效，随后自动重凝恢复
       6. 三门呼应：悬停断章 / 闪念 / 造物时，标题折射内里染上对应淡色
   ───────────────────────────────────────────────────────────── */

import { bakeTitleTexture, type TitleBake } from './title-sdf';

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
  scatter: [number, number, number, number];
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
const PULSE_MS = 920;
const ENTER_MS = 1280;
const MAX_PULSES = 4;
// 连点过载彩蛋节奏（总计 3.6s：散开 → 静悬成团 → 缓速重凝）
const SCATTER_BURST_MS = 520;
const SCATTER_HOLD_MS = 1480;
const SCATTER_RECOVER_MS = 1600;
const SCATTER_TOTAL_MS = SCATTER_BURST_MS + SCATTER_HOLD_MS + SCATTER_RECOVER_MS;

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

  // 4 道并发点击碎晶涟漪（未满时叠放；全满后再点则触发散开彩蛋，不抢占旧波）
  const waves: PulseWave[] = Array.from({ length: MAX_PULSES }, () => ({ u: 0.5, v: 0.5, start: -1e9, active: false }));
  const pulseBuf = new Float32Array(MAX_PULSES * 4);
  // 过载散开态（xy 触点 uv，start 起始时刻，active 是否处于冷却/重凝周期）
  let scatterActive = false;
  let scatterStart = -1e9;
  let scatterU = 0.5;
  let scatterV = 0.5;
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
    const now = performance.now();
    // 散开与重凝期间不响应任何点击特效，等待自动恢复
    if (scatterActive) {
      if (now - scatterStart < SCATTER_TOTAL_MS) return;
      scatterActive = false;
    }
    refreshRect();
    const x0 = rect.left - bake.padX;
    const y0 = rect.top - bake.padY;
    const u = Math.max(0.05, Math.min(0.95, (e.clientX - x0) / Math.max(bake.boxW, 1)));
    const v = Math.max(0.1, Math.min(0.9, (e.clientY - y0) / Math.max(bake.boxH, 1)));
    // 先回收已到期但尚未在下一帧清理的槽位，避免临界点误触发散开
    for (const w of waves) {
      if (w.active && now - w.start >= PULSE_MS) w.active = false;
    }
    const slot = waves.find((w) => !w.active);
    if (!slot) {
      // 4 道涟漪仍在场时触发第 5 次点击：散成一团微尘并进入冷却恢复（旧波随散开自然融去）
      scatterActive = true;
      scatterStart = now;
      scatterU = u;
      scatterV = v;
      return;
    }
    slot.u = u;
    slot.v = v;
    slot.start = now;
    slot.active = true;
    starBoost = 1;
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
    scatterActive = false;
    scatterStart = -1e9;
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

    // 1.5) 连点过载散开进度（scatterAmt: 0..1，burst: 瞬时冲量/微闪 0..1）
    let scatterAmt = 0;
    let scatterBurst = 0;
    if (scatterActive) {
      if (reduced) {
        scatterActive = false;
      } else {
        const elapsed = Math.max(0, now - scatterStart);
        if (elapsed >= SCATTER_TOTAL_MS) {
          scatterActive = false;
        } else if (elapsed < SCATTER_BURST_MS) {
          const t = elapsed / SCATTER_BURST_MS;
          scatterAmt = 1 - Math.pow(1 - t, 3);
          scatterBurst = Math.sin(t * Math.PI);
        } else if (elapsed < SCATTER_BURST_MS + SCATTER_HOLD_MS) {
          scatterAmt = 1;
        } else {
          const t = (elapsed - SCATTER_BURST_MS - SCATTER_HOLD_MS) / SCATTER_RECOVER_MS;
          const ease = t * t * (3 - 2 * t);
          scatterAmt = 1 - ease;
          scatterBurst = Math.sin(t * Math.PI) * 0.45;
        }
      }
    }
    const calm = 1 - scatterAmt;

    // 2) 指针聚焦、悬停字符与双 A 镜像共鸣（散开期间收敛为静息，不响应交互特效）
    const mx = mouse[0];
    const my = mouse[1];
    const rawU = (mx - x) / Math.max(w, 1);
    const rawV = (my - y) / Math.max(h, 1);
    const dxOut = Math.max(rect.left - mx, 0, mx - (rect.left + rect.width));
    const dyOut = Math.max(rect.top - my, 0, my - (rect.top + rect.height));
    const distOut = Math.hypot(dxOut, dyOut);
    const near = reduced || scatterActive ? 0 : Math.max(0, 1 - distOut / 96);
    const focusT = near * near * (3 - 2 * near);

    if (focusT > 0.01) {
      const cu = Math.max(0, Math.min(1, rawU));
      const cv = Math.max(0, Math.min(1, rawV));
      ptr.u += (cu - ptr.u) * k(11);
      ptr.v += (cv - ptr.v) * k(11);
    }
    ptr.focus += (focusT - ptr.focus) * k(focusT > ptr.focus ? 8 : 5.5);

    let hovIdx = -1;
    if (!scatterActive && distOut < 20 && bake.charCenters.length) {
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
    const wantI = reduced || scatterActive ? 0 : hovIdx === 4 ? 1 : Math.max(0, 1 - dotDist / 72);
    iHover += (wantI - iHover) * k(7);
    starBoost += (0 - starBoost) * k(scatterActive ? 8.0 : 3.0);

    // 3) 4 道并发点击 14° 碎晶波纹（若已触发散开，旧波随 scatterAmt 平滑淡入微尘而不突兀消失）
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
          const s = Math.sin(Math.min(1, t * 5) * (Math.PI * 0.5)) * (0.15 + 0.85 * calm);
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
      scatter: [scatterU, scatterV, scatterAmt, scatterBurst],
      dot: [bake.dotUv[0], bake.dotUv[1], iHover, starBoost],
      tint: [tint[0], tint[1], tint[2]],
    };
  }

  return { mount, unmount, onBootDone, step };
}
