/* 听歌的小装置：走一遍并截图。node scripts/deck-shots.cjs <d|m> [octa|machine]（先 npm run dev；BASE= 换地址）→ .shots/dk-* */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const [, , v = 'd', kind = 'octa'] = process.argv, OUT = path.join(__dirname, '..', '.shots'), B = process.env.BASE || 'http://127.0.0.1:4321';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await br.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = [];
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => log.push('ERR ' + e));
  p.on('console', (m) => /error|warning/.test(m.type()) && !/404|GPU stall/.test(m.text()) && log.push(m.type() + ' ' + m.text().slice(0, 500)));
  await p.addInitScript((k) => { if (!localStorage.getItem('xm-ave')) { localStorage.setItem('xm-ave', 'off'); localStorage.setItem('xm-deck', JSON.stringify({ kind: k })); } }, kind);
  const st = () => p.evaluate(() => ({ ...__deck(), snd: __sound.state(), path: location.pathname + location.hash })), wait = (t) => p.waitForTimeout(t);
  const ok = (n, c, x = '') => log.push((c ? 'ok  ' : 'BAD ') + n + ' ' + x), shot = (n) => p.screenshot({ path: `${OUT}/dk-${v}-${kind[0]}-${n}.png` });
  const fps = () => p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1000 ? r(n) : requestAnimationFrame(f); })(); }));
  const boot = () => p.waitForFunction(() => document.documentElement.classList.contains('booted') && window.__deck, null, { timeout: 24000 });
  const sound = async () => { await p.click('.ts-star'); await wait(500); await p.click('.ts-tool[data-t="sound"]'); };
  try {
    await p.goto(B + (v === 'm' ? '/articles/' : '/') + '?face=wake'); await boot(); await wait(900);
    await sound(); await wait(1500); let s = await st(); ok('开声音，坐在圆盘外', s.at === 'rim' && s.dev.a > 0.95, `x=${s.dev.x | 0} y=${s.dev.y | 0}`); await shot('1rim');
    await p.mouse.click(s.dev.x, s.dev.y); await wait(60); const a = (await st()).stars[1]; await shot('2roll'); await wait(1400); s = await st(); ok('展开；星从上面转下来', s.at === 'mini' && a.off > 10 && Math.abs(s.stars[1].off) < 1, `off ${a.off.toFixed(0)}→${s.stars[1].off.toFixed(1)}`);
    ok('页面里只留工作台入口', (await p.locator('.dk-ctl > *').count()) === 1); await p.mouse.click(s.dev.x, s.dev.y); await p.waitForFunction(() => __deck().loud > 0.03, null, { timeout: 12000 }).catch(() => {}); await wait(900); s = await st(); ok('放音', s.playing && s.loud > 0.02, `loud ${s.loud.toFixed(2)} master ${s.snd.master}`); await shot('3mini'); log.push('fps 展开 ' + (await fps()));
    if (kind === 'octa') { await p.mouse.click(s.dev.x, s.dev.y); const f = await p.evaluate(async () => { const o = []; for (let i = 0; i < 12; i++) { o.push(__deck().rays); await new Promise((r) => setTimeout(r, 250)); } return o; }); ok('停下时光束慢慢走完', f[1] > f[0] * 0.3 && f[11] < f[0] * 0.2, f.join(' ')); await p.mouse.click(s.dev.x, s.dev.y); await wait(2500); s = await st(); }
    const o = s.stars[1]; await p.mouse.move(o.x, o.y); await p.mouse.down(); await p.mouse.move((o.x + s.dev.x) / 2, (o.y + s.dev.y) / 2, { steps: 6 }); await wait(300); await shot('4drag'); await p.mouse.move(s.dev.x + 20, s.dev.y, { steps: 5 }); await wait(250); await p.mouse.up(); await wait(3200); s = await st(); ok('拖进去换曲', s.star === 'first' && s.snd.track === 'first' && s.playing && s.loud > 0.01, `loud ${s.loud.toFixed(2)}`); await shot('5swap');
    await p.mouse.click(v === 'm' ? 330 : 1200, v === 'm' ? 560 : 200); await wait(900); ok('点空白收回，圆盘还开着', (await st()).at === 'rim' && (await p.evaluate(() => document.documentElement.classList.contains('ts-open')))); s = await st(); await p.mouse.click(s.dev.x, s.dev.y); await wait(900); const arc = (await st()).snd.arc;
    await p.click('.dk-ctl a'); await p.waitForFunction(() => __deck().at === 'bench'); await wait(1900); s = await st(); ok('去工作台，音乐接着放', s.path.startsWith('/bench/') && s.snd.arc > arc && s.playing, `${arc}→${s.snd.arc}`); await shot('6bench'); log.push('fps 工作台 ' + (await fps()));
    if (kind === 'octa') await p.click('.bn-panel [data-dk-kind="machine"]');
    await p.waitForFunction(() => __deck().shown); for (const [i, k] of [[0, 2], [1, 1], [3, 3], [6, 2]]) await p.click(`[data-dk-part="${i}"][data-dk-opt="${k}"]`); await p.waitForFunction(() => __deck().shown === __deck().pick, null, { timeout: 12000 }); await wait(900); s = await st(); ok('换构件', s.pick === '2113012', s.path); log.push('fps 最复杂 ' + (await fps())); await shot('7heavy');
    await p.click('[data-dk-dice]'); await wait(200); const pk = (await st()).pick; ok('随机', pk !== '2113012', pk);
    const q = (await st()).dev, m = q.s * 0.055; await p.mouse.move(q.x + m, q.y - 4); await p.mouse.down(); await p.mouse.move(q.x - 60, q.y + 120, { steps: 6 }); await p.mouse.move(30, q.y + 210, { steps: 6 }); await p.mouse.up(); await wait(1100); s = await st(); ok('从窗里取出来就停', s.star === null && !s.playing); await shot('8empty');
    await p.click('[data-dk-play]'); await wait(1500); s = await st(); ok('再点放，星回去', s.star === 'first' && s.playing);
    await p.reload(); await boot(); await wait(1200); s = await st(); ok('刷新记得', s.kind === 'machine' && s.pick === pk && s.at === 'bench' && s.star === 'first');
    await p.goBack(); await p.waitForFunction(() => document.body.dataset.place !== 'bench'); await wait(900); ok('退回原页，装置收走', (await st()).at === 'off');
  } catch (e) { log.push('STOP ' + String(e).slice(0, 500)); await shot('stop'); }
  console.log(`— ${v} ${kind}\n` + log.join('\n')); await br.close();
})();
