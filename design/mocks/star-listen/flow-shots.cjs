/* node flow-shots.cjs <d|m>：走一遍整条路，边走边核对 */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const v = process.argv[2] || 'd', out = path.join(__dirname, '.shots'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await b.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = []; p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => log.push('ERR ' + e)); p.on('console', (c) => c.type() === 'error' && log.push(c.text().slice(0, 900)));
  const url = 'file:///' + path.join(__dirname, 'flow.html').replace(/\\/g, '/'), st = () => p.evaluate(() => __s), wait = (t) => p.waitForTimeout(t), ok = (n, c, x = '') => log.push((c ? 'ok  ' : 'BAD ') + n + ' ' + x), shot = (n) => p.screenshot({ path: `${out}/p${v}-${n}.png` });
  const mid = async (q, i = 0) => { const r = await p.locator(q).nth(i).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2, r.width]; };
  try {
    await p.goto(url); await p.waitForFunction(() => window.__c?.shown); await wait(2200); const d0 = (await st()).drawn; await wait(400); ok('边上静止时不重画', (await st()).drawn === d0); await shot('1rim');
    let [x, y, w] = await mid('#m'); await p.mouse.click(x, y); await wait(1300); ok('点开', (await st()).at === 'mini'); await p.click('#ctl .play'); await wait(1800); let s = await st(); ok('放音', !s.paused && s.loud > 0.02, s.loud.toFixed(2)); await shot('2mini');
    const pos = s.pos; await p.click('#bench'); await wait(1500); s = await st(); ok('进工作台，音乐接着放', s.at === 'bench' && s.pos > pos + 1, `${pos.toFixed(1)}→${s.pos.toFixed(1)}s`); await shot('3bench');
    const opt = p.locator('[data-p="4"][data-k="1"]'); await opt.hover(); await wait(2200); const t = Date.now(); await opt.click(); await p.waitForFunction(() => __c.shown[4] === '1'); ok('指过再点', true, Date.now() - t + 'ms'); 
    const [a, c] = await mid('.star', 1), win = async () => { const [x, y, w] = await mid('#m'); return [x + w * 0.05, y - 0.01 * w]; }; const [wx, wy] = await win(); await p.mouse.move(a, c); await p.mouse.down(); await p.mouse.move(wx - w, wy + w, { steps: 8 }); await wait(500); await shot('4drag'); await p.mouse.move(wx, wy, { steps: 6 }); await wait(200); await p.mouse.up(); await wait(1500); s = await st(); ok('拖进去换星', s.held === 'site' && !s.paused); await shot('5swapped');
    await p.mouse.move(wx, wy); await p.mouse.down(); await p.mouse.move(wx - 40, wy + 120, { steps: 6 }); await p.mouse.move(20, wy + 330, { steps: 6 }); await p.mouse.up(); await wait(1100); s = await st(); ok('从窗里拖出来', s.held === null, 'pick ' + s.pick); await shot('6empty');
    const [e, f] = await mid('.star', 0); await p.mouse.click(e, f); await wait(900); ok('点星放回', (await st()).held === 'piano'); const pick = (await st()).pick;
    await p.click('#face'); await p.click('#back'); await wait(1200); await shot('7mini-night'); await p.keyboard.press('Escape'); await wait(1900); ok('收回边上，还在放', (await st()).at === 'rim' && !(await st()).paused); await shot('8rim-night');
    await p.reload(); await p.waitForFunction(() => window.__s); await wait(300); s = await st(); ok('刷新后记得', s.pick === pick && s.held === 'piano', s.pick);
    await p.goto('about:blank'); await p.goto(url + '#2113122'); await p.waitForFunction(() => window.__s); s = await st(); ok('链接直达', s.at === 'bench' && s.pick === '2113122');
    await p.waitForFunction(() => __c.shown); log.push('fps ' + (await p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1200 ? r(Math.round(n / 1.2)) : requestAnimationFrame(f); })(); }))));
  } catch (e) { log.push('STOP ' + String(e).slice(0, 400)); await shot('stop'); }
  console.log(v + '\n' + log.join('\n')); await b.close();
})();
