/* node deck-shots.cjs <d|m> <0|1>：收着 → 点开 → 换一颗 → 夜 → 收回；可分片同时跑 */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const [, , v = 'd', m = '1'] = process.argv, out = path.join(__dirname, '.shots'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await b.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = [];
  p.on('pageerror', (e) => log.push('ERR ' + e)); p.on('console', (c) => c.type() === 'error' && log.push(c.text().slice(0, 300)));
  p.setDefaultTimeout(5000);
  const tap = async (q, i) => { const r = await p.locator(q).nth(i).boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }; // 机身在晃，按坐标点
  await p.goto('file:///' + path.join(__dirname, 'deck.html').replace(/\\/g, '/'));
  const st = async (n) => { await p.screenshot({ path: `${out}/k${v}${m}-${n}.png` }); const s = await p.evaluate(() => window.__s); log.push(n + ' ' + JSON.stringify(s, (k, x) => (typeof x === 'number' ? +x.toFixed(2) : x))); };
  await p.click(`[data-m="${m}"]`); await p.waitForTimeout(1200); await st(0);
  await p.click('#dev'); await p.waitForTimeout(230); await st('0b'); await p.waitForTimeout(7000); await st(1);
  const at = async (i) => { const r = await p.locator('.star').nth(i).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [x0, y0] = await at(0), [x1, y1] = await at(1);
  await tap('.star', 0); await p.waitForTimeout(1600); await st('1empty');
  await p.mouse.move(x1, y1); await p.mouse.down(); await p.mouse.move(x0 - 60, y0 + 60, { steps: 10 }); await p.waitForTimeout(500); await p.mouse.move(x0, y0, { steps: 4 }); await p.mouse.up(); await p.click('#face'); await p.waitForTimeout(5000); await st(2);
  if (m === '1') { await tap('.key', 1); await p.waitForTimeout(300); log.push('paused ' + (await p.evaluate(() => __s.paused))); await tap('.key', 1); await tap('.key', 2); await p.waitForTimeout(1500); log.push('next ' + (await p.evaluate(() => __s.held))); await tap('.key', 0); await p.waitForTimeout(400); log.push('eject ' + (await p.evaluate(() => __s.held))); await tap('.key', 1); await p.waitForTimeout(1500); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(1500); await st(3);
  if (v === 'd') log.push('fps ' + (await p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1500 ? r(Math.round(n / 1.5)) : requestAnimationFrame(f); })(); }))));
  console.log(v + m + '\n' + log.join('\n')); await b.close();
})();
