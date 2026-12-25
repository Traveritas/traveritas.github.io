/* 离站原型（../exit-door）的流程原样搬来，多一种只给 NEXUS 的画面（m = 3，见 nexus-fx.js） */
import { createGround, NIGHTS, QUIETS } from '../../../src/scripts/ground.js';
import { createExit } from '../../../src/scripts/exit-fx.js';
import { createNexus, PAL } from './nexus-fx.js';
import { createLie } from './lie-fx.js';
import wd from './wide-day.png'; import wn from './wide-night.png'; import td from './tall-day.png'; import tn from './tall-night.png';
const $ = (i) => document.getElementById(i), root = document.documentElement, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ground = createGround($('g')), fx = createExit($('g')), RM = matchMedia('(prefers-reduced-motion: reduce)');
const nx = createNexus($('g'), { wide: { w: 480, h: 270, ring: [240, 143, 59], day: wd, night: wn }, tall: { w: 180, h: 320, ring: [89.5, 166, 59], day: td, night: tn } });
const lie = createLie($('g'), PAL); let kind = 1; // 1 地面躺下来 · 0 翻成一张画
const BEAT = 0.12, HOLD = 7 * BEAT, END = 9 * BEAT + 0.26, COARSE = [[1, 2, 3, 3, 4, 5, 5, 6, 8], [1, 2, 3, 5, 8, 12, 18, 26, 40], [1, 1, 2, 2, 3, 3, 4, 5, 6], [1, 1, 1, 1, 1, 1, 1, 1, 1]];
let day = 0, dayT = 0, m = 0, mode = 'idle', t = 0, h = 0, gt = 40, last = performance.now(), link = null, nonstop = false, from = [0, 0], k = 1;
const been = new Set(); let warm = 0, auto = true, bag = [], back = 'raw';
const pick = () => { if (!bag.length) { bag = [0, 1, 2].sort(() => Math.random() - 0.5); if (bag.at(-1) === m) bag.reverse(); } return bag.pop(); }; // 洗牌：三种轮完再洗，接缝处也不重样

/* 掉帧时才降画布精度（只在离站这段里，回来就还原）。接进站里时这里换成 ground 的一个参数 */
let q = 1, slow = 0, seen = 0; const realDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio') ?? Object.getOwnPropertyDescriptor(Window.prototype, 'devicePixelRatio');
const dpr0 = () => realDpr.get.call(window); let lowOn = false;
Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => (lowOn ? Math.max(0.8, Math.min(dpr0(), 2) * q) : dpr0()) });
function pace(ms) { if (window.__dt != null) return; seen++; if (seen < 4) return; slow = slow * 0.75 + (ms > 21 ? Math.min(ms, 34) - 16.7 : 0) * 0.25; if (slow > 8 && q > 0.55 && Math.min(dpr0(), 2) * q > 0.85) { q *= 0.8; slow = 0; seen = 0; } }

/* ── 声音 ── */
let ac, bus, loop, one; const bufs = {};
const face = () => (dayT ? 'wake' : 'dream');
function audio(wake = true) { if (!ac) { ac = new AudioContext(); bus = ac.createGain(); bus.gain.value = 0.64; bus.connect(ac.destination); for (const n in SND) for (const f in SND[n]) bufs[n + f] = ac.decodeAudioData(Uint8Array.from(atob(SND[n][f]), (c) => c.charCodeAt(0)).buffer).then((b) => (bufs[n + f] = b)); } if (wake && ac.state !== 'running') ac.resume(); }
setTimeout(() => audio(false), 60); // 开页就备好，第一次点才不卡
function play(n, off = 0, o = {}) {
  if (!ac || $('mute').checked) return null; const b = bufs[n + face()], t0 = performance.now(); let dead = false, s, g; const hdl = { stop(f = 0.05) { dead = true; if (!g) return; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, f / 3); s.stop(ac.currentTime + f * 2); } };
  const go = (b) => { if (dead) return; const late = o.loop ? 0 : (performance.now() - t0) / 1000; s = ac.createBufferSource(); g = ac.createGain(); s.buffer = b; s.loop = !!o.loop; g.gain.value = o.in ? 0 : 1; if (o.in) g.gain.linearRampToValueAtTime(1, ac.currentTime + o.in); s.connect(g).connect(bus); s.start(0, off + late); };
  b instanceof AudioBuffer ? go(b) : b.then(go); return hdl;
}

/* ── 流程 ── */
function leave(a) {
  link = a; m = a.hasAttribute('data-gate') ? 3 : pick(); document.body.dataset.fx = m; const r = a.getBoundingClientRect(); from = [r.left + r.width / 2, r.top + r.height / 2]; const u = new URL(a.href);
  nonstop = m !== 3 && $('once').checked && been.has(u.host);
  $('host').replaceChildren(...(a.dataset.host || u.host.replace(/^www\./, '')).split(/(?=\.)/).flatMap((s, i) => (i ? [document.createElement('wbr'), s] : [s]))); $('path').textContent = m === 3 ? '' : decodeURI(u.pathname + u.search).replace(/\/$/, '') || ''; $('ask').style.setProperty('--ring', (kind ? lie : nx).ring() + 'px');
  t = 0; h = 0; k = 1; mode = 'in'; root.classList.add('leaving'); $('page').inert = true; $('bar').inert = true;
  one?.stop(); one = play(nonstop ? 'full' : 'in'); if (RM.matches) { t = nonstop ? END : HOLD; k = 0; }
}
function hold() { mode = 'hold'; $('ask').hidden = false; void $('ask').offsetWidth; $('ask').classList.add('on'); $('go').focus({ preventScroll: true }); loop = play('hold', 0, { loop: true, in: 0.9 }); }
function go() { if (mode !== 'hold') return; mode = 'out'; if (RM.matches) t = END; shut(); loop?.stop(0.5); one = play('out'); }
function stay() { // 从此刻倒回去
  if (!['in', 'hold', 'out'].includes(mode)) return; const long = nonstop || mode === 'out';
  loop?.stop(0.3); one?.stop(0.06); one = long ? play('full' + back, END - t, { in: 0.03 }) : play(back, HOLD - t, { in: 0.03 }); shut(); mode = 'back';
}
function shut() { $('ask').classList.remove('on'); setTimeout(() => !$('ask').classList.contains('on') && ($('ask').hidden = true), 160); }
function arrive() { mode = 'gone'; been.add(new URL(link.href).host); if ($('real').checked) { location.href = link.href; return; } $('there').hidden = false; $('there-t').textContent = $('host').textContent; $('ret').focus({ preventScroll: true }); }
function comeBack() { $('there').hidden = true; t = END; mode = 'back'; one?.stop(); one = play('full' + back); }
function done() { mode = 'idle'; t = 0; root.classList.remove('leaving'); $('page').inert = false; $('bar').inert = false; link?.focus({ preventScroll: true }); link?.animate([{ textShadow: '0 0 16px currentColor' }, { textShadow: '0 0 16px transparent' }], 700); }
addEventListener('pageshow', (e) => e.persisted && mode === 'gone' && comeBack());
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="http"]'); if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); audio(); if (mode === 'idle') leave(a); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); stay(); } if (e.key === 'Tab' && mode === 'hold') { e.preventDefault(); (document.activeElement === $('go') ? $('stay') : $('go')).focus(); } });
addEventListener('mousedown', (e) => mode === 'hold' && !e.target.closest('button') && e.preventDefault()); // 点空白不取消，也不丢焦点
$('go').onclick = go; $('stay').onclick = stay; $('ret').onclick = comeBack; $('forget').onclick = () => been.clear();
nx.loaded.then(() => (window.__ready = true));
for (const b of document.querySelectorAll('[data-k]')) b.onclick = () => { kind = +b.dataset.k; for (const x of document.querySelectorAll('[data-k]')) x.setAttribute('aria-pressed', x === b); };
$('gate').onclick = () => { audio(); const a = document.querySelector('[data-gate]'); if (mode === 'idle') { leave(a); from = [innerWidth / 2, innerHeight * 0.47]; } };
$('face').onclick = () => { dayT = 1 - dayT; root.dataset.face = dayT ? 'wake' : 'dream'; };

/* ── 每帧 ── */
const kick = (b) => { const i = Math.floor(b), f = b - i; return i + 1 - Math.pow(1 - f, 3); }; // 每一拍先冲后缓
function frame(now) {
  requestAnimationFrame(frame); const dt = window.__dt ?? Math.min(mode === 'idle' ? 0.05 : 0.3, (now - last) / 1000); if (mode === 'idle' || mode === 'gone') { seen = 0; slow = 0; } else pace(now - last); lowOn = mode !== 'idle'; last = now; day += (dayT - day) * Math.min(1, dt * 5);
  if (mode === 'in' || mode === 'out') { t += dt; if (!nonstop && mode === 'in' && t >= HOLD) { t = HOLD; hold(); } if (t >= END) { t = END; arrive(); } }
  if (mode === 'back') { t -= dt; if (t <= 0) done(); }
  if (RM.matches && mode !== 'idle') { k = clamp(k + (mode === 'back' ? -dt : dt) * 5); if (mode === 'back') { t = k > 0 ? HOLD : 0; if (k <= 0) done(); } }
  if (mode !== 'idle' && mode !== 'gone') h += dt; gt += mode === 'back' ? -dt * 1.6 : dt;
  const b = clamp(t / BEAT, 0, 9), e = clamp(kick(Math.min(b, 6.999)) / 7), x = clamp((t - HOLD) / (END - HOLD)), xs = x <= 0 ? 0 : clamp(0.35 * Math.min(1, (t - HOLD) / BEAT / 2) + 0.65 * x), txt = clamp(1 - t / 0.26);
  const r = $('sheet').getBoundingClientRect(); $('page').style.opacity = $('bar').style.opacity = t > 0 ? txt : '';
  const drawGround = () => ground.draw({ time: gt, night: NIGHTS.articles.flat(), quiet: QUIETS.articles, pan: [0.9 + 0.25, -0.25 + 0.55], hot: [0, 0, 0], mouse: [-999, -999], day, coarse: RM.matches ? 1 : COARSE[m][Math.min(8, Math.floor(b))], veil: 1, place: [1, 0, 0], gain: 0.85, glass: [{ x: r.left, y: r.top, w: r.width, h: r.height, r: 2, a: txt, fill: 0.6 }], crystals: [] }); if (!(m === 3 && kind && t >= HOLD && !RM.matches)) drawGround(); // 落定以后地面全被盖住，不画
  const on = t > 0; $('ask').style.setProperty('--ring', (kind ? lie : nx).ring() + 'px');
  if (!on && warm < 3) { fx({ dpr: 1, e: 0.5, x: 0, h: 0, day, o: [0, 0], m: warm++ }); for (const e of [0.5, 1]) lie.draw({ time: gt, pan: [1.15, 0.3], dpr: Math.min(devicePixelRatio || 1, 2), e, x: 0, h: 0, day }); drawGround(); } // 开页先各画一遍再盖掉，第一次点才不卡
  if (on) (m === 3 ? (kind ? lie.draw : nx.draw) : fx)({ time: gt, pan: [1.15, 0.3], dpr: Math.min(devicePixelRatio || 1, 2), e, x: m === 3 ? x : xs, h, day, o: from, m, k: RM.matches ? k : 1 });
  window.__s = { bag: bag.length, mode, t, h, m, q };
}
requestAnimationFrame(frame);
