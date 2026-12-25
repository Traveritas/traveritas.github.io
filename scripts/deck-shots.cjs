/* 听歌的小装置：走一遍并截图。node scripts/deck-shots.cjs <d|m>（先 npm run dev；BASE= 换地址，PAGE= 换页，FACE=dream 夜面）→ .shots/dk-* */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const [, , v = 'd'] = process.argv, OUT = path.join(__dirname, '..', '.shots'), B = process.env.BASE || 'http://127.0.0.1:4321';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--hide-scrollbars', '--use-gl=angle', '--mute-audio'] });
  const p = await br.newPage({ viewport: v === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 } }), log = [];
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => log.push('ERR ' + e));
  p.on('console', (m) => /error|warning/.test(m.type()) && !/404|GPU stall|AudioContext was not allowed/.test(m.text()) && log.push(m.type() + ' ' + m.text().slice(0, 500)));
  await p.addInitScript(() => localStorage.setItem('xm-ave', 'off'));
  const st = () => p.evaluate(() => ({ ...__deck(), snd: __sound.state(), disc: document.documentElement.classList.contains('ts-open') })), wait = (t) => p.waitForTimeout(t);
  const ok = (n, c, x = '') => log.push((c ? 'ok  ' : 'BAD ') + n + ' ' + x), shot = (n) => p.screenshot({ path: `${OUT}/dk-${v}-${n}.png` });
  const fps = () => p.evaluate(() => new Promise((r) => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1000 ? r(n) : requestAnimationFrame(f); })(); }));
  const boot = () => p.waitForFunction(() => document.documentElement.classList.contains('booted') && window.__deck, null, { timeout: 24000 });
  const sound = async () => { await p.click('.ts-star:visible, .ts-dock-star:visible'); await wait(600); await p.click('.ts-tool[data-t="sound"]'); };
  try {
    await p.goto(B + (process.env.PAGE || '/') + '?face=' + (process.env.FACE || 'wake')); await boot(); await wait(900); ok('平时不在', !(await st()).shown);
    await sound(); await wait(60); const a = (await st()).stars[1]; await shot('1roll'); await wait(1600); let s = await st();
    ok('打开声音就展开，星转下来', s.shown && s.dev.a > 0.95 && a.off > 10 && Math.abs(s.stars[1].off) < 1, `off ${a.off.toFixed(0)}→${s.stars[1].off.toFixed(1)}`); await shot('2open');
    const hit = () => p.mouse.click(s.dev.x, s.dev.y);
    await hit(); await p.waitForFunction(() => __deck().loud > 0.03, null, { timeout: 12000 }).catch(() => {}); await wait(1500); s = await st(); ok('点八面放', s.playing && s.loud > 0.02); await shot('3play'); log.push('fps ' + (await fps()));
    await hit(); const f = await p.evaluate(async () => { const o = []; for (let i = 0; i < 12; i++) { o.push(__deck().rays); await new Promise((r) => setTimeout(r, 250)); } return o; }); ok('再点停，光束慢慢走完', !(await st()).playing && f[1] > f[0] * 0.3 && f[11] < f[0] * 0.25, f.join(' ')); await hit(); await wait(1500); s = await st();
    const o = s.stars[1]; await p.mouse.move(o.x, o.y); await p.mouse.down(); await p.mouse.move((o.x + s.dev.x) / 2, (o.y + s.dev.y) / 2, { steps: 6 }); await wait(250); await shot('4drag'); await p.mouse.move(s.dev.x + 20, s.dev.y, { steps: 5 }); await wait(250); await p.mouse.up(); await wait(3000); s = await st(); ok('拖进去换曲', s.star === 'first' && s.snd.track === 'first' && s.playing);
    await p.mouse.move(s.dev.x, s.dev.y); await p.mouse.down(); await p.mouse.move(s.dev.x + 130, s.dev.y + 160, { steps: 8 }); await p.mouse.up(); await wait(1100); s = await st(); ok('取出来就停', s.star === null && !s.playing); await shot('5empty');
    await hit(); await wait(1500); s = await st(); ok('点八面，星回去接着放', s.star === 'first' && s.playing);
    await p.click('.ts-tool[data-t="set"]').catch(() => log.push('（设置那件没点到）')); await wait(900); s = await st(); ok('换到别的工具就收走，声音不断', !s.shown && s.dev.a < 0.02 && s.playing && s.disc); await shot('6away');
    await p.click('.ts-tool[data-t="sound"]'); await wait(1500); ok('再打开又展开', (await st()).shown);
    await p.mouse.click(v === 'm' ? 330 : 1300, v === 'm' ? 480 : 260); await wait(1000); s = await st(); ok('点空白整个收起', !s.shown && !s.disc && s.playing); await shot('7closed');
    await sound(); await wait(900); await p.keyboard.press('Escape'); await wait(900); s = await st(); ok('Esc 收走装置，圆盘留着（原站的次序）', !s.shown && s.disc);
    await p.reload(); await boot(); await wait(500); s = await st(); ok('刷新记得是哪首', s.star === 'first');
  } catch (e) { log.push('STOP ' + String(e).slice(0, 500)); await shot('stop'); }
  console.log(`— ${v}\n` + log.join('\n')); await br.close();
})();
