/* 先起 dev，再：BASE=http://127.0.0.1:4377 node design/mocks/home-ornament/shots.cjs [a|b|c|now] */
const path = require('path'), fs = require('fs');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));
const B = process.env.BASE || 'http://127.0.0.1:4321', orn = fs.readFileSync(path.join(__dirname, 'ornament.js'), 'utf8'), line = fs.readFileSync(path.join(__dirname, 'line.js'), 'utf8');
const V = { now: {}, a: { ring: 1, jewel: 1 }, a1: { ring: 1, jewel: 1, small: 'px' }, a2: { ring: 1, jewel: 1, small: 'xt' }, b: { star: 1, jewel: 1 }, c: { ring: 1, star: 1, jewel: 1 } };
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--force-device-scale-factor=1', '--hide-scrollbars', '--use-gl=angle'] });
  const jobs = Object.entries(V).filter(([k]) => !process.argv[2] || process.argv[2].split(',').includes(k)).flatMap(([k, o]) => ['dream', 'wake'].map((f) => [k, o, f]));
  const one = async ([k, o, f]) => {
    const p = await br.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => console.log(k, f, 'ERR', String(e).slice(0, 300)));
    let hit = 0;
    await p.route(/\/src\/scripts\/ground\.js/, async (r) => { const res = await r.fetch(); const t = await res.text(); const n = t.replace('export function createGround(', 'function __createGround('); if (n !== t) hit++; const m = o.jewel ? n.replace('hue * 0.62', 'hue * 1.0') : n; /* 昼：只染色、不压暗 */ await r.fulfill({ response: res, body: m + '\n' + orn }); });
    await p.addInitScript(`try{localStorage.setItem('xm-ave','off')}catch{};window.__orn=${JSON.stringify(o)};`);
    await p.goto(B + '/' + (f === 'wake' ? '?face=wake' : ''), { waitUntil: 'load' });
    await p.waitForSelector('html.booted', { timeout: 20000 }); await p.waitForTimeout(4500);
    if (o.jewel && !o.small) await p.evaluate(line + ';window.__line()');
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, `${k}-${f}.png`) });
    console.log('ok', k, f, 'patched', hit); await p.close();
  };
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await one(jobs.shift()); }));
  await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
