/* node style-shots.cjs <all|0|1|2|m>：昼停 / 昼响 / 夜响；可分片同时跑 */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const v = process.argv[2] || 'all', out = path.join(__dirname, '.shots'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await b.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = []; p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => log.push('ERR ' + e)); p.on('console', (c) => c.type() === 'error' && log.push(c.text().slice(0, 600)));
  await p.goto('file:///' + path.join(__dirname, 'style.html').replace(/\\/g, '/')); if (v !== 'm') await p.click(`[data-v="${v}"]`); await p.waitForTimeout(700);
  const s = async (n) => { await p.screenshot({ path: `${out}/s${v}-${n}.png` }); log.push(n + JSON.stringify(await p.evaluate(() => __s))); };
  await s('off'); await p.click('#play'); await p.waitForTimeout(3500); await s('on'); await p.click('[data-s="1"]'); await p.click('#face'); await p.waitForTimeout(3500); await s('night');
  log.push('fps ' + (await p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1500 ? r(Math.round(n / 1.5)) : requestAnimationFrame(f); })(); }))));
  console.log(v, log.join('\n')); await b.close();
})();
