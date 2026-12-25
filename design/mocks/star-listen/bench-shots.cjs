/* node bench-shots.cjs <d|m> [七位构件号…]：同一页里依次换成每一套并截图；d 另测点选与随机 */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const [, , v = 'd', ...sets] = process.argv, out = path.join(__dirname, '.shots'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await b.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = []; p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => log.push('ERR ' + e)); p.on('console', (c) => c.type() === 'error' && log.push(c.text().slice(0, 900)));
  await p.goto('file:///' + path.join(__dirname, 'bench.html').replace(/\\/g, '/')); await p.waitForFunction(() => window.__c?.shown, null, { timeout: 25000 }); log.push('首编 ' + (await p.evaluate(() => __c.ms)) + 'ms');
  await p.screenshot({ path: `${out}/w${v}-idle.png` }); await p.click('#play'); await p.waitForTimeout(1500);
  for (const s of sets) { await p.evaluate((s) => [...s].forEach((k, i) => document.querySelector(`[data-p="${i}"][data-k="${k}"]`).click()), s); await p.waitForFunction((s) => __c.shown === s, s); log.push(s + ' ' + (await p.evaluate(() => __c.ms)) + 'ms'); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/w${v}-${s}.png` }); }
  const fps = () => p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1200 ? r(Math.round(n / 1.2)) : requestAnimationFrame(f); })(); }));
  log.push('fps ' + (await fps()));
  if (v === 'd') { const st = () => p.evaluate(() => __s.pick), a = await st(), r = await p.locator('#m').boundingBox(); await p.mouse.click(r.x + r.width * 0.60, r.y + r.height * 0.52); await p.waitForTimeout(150); const c = await st(); await p.click('#dice'); await p.waitForTimeout(150); log.push(`点窗 ${a}→${c} 随机→${await st()}`); await p.click('#face'); await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/wd-night.png` }); }
  log.push(JSON.stringify(await p.evaluate(() => __s))); console.log(v, log.join('\n')); await b.close();
})();
