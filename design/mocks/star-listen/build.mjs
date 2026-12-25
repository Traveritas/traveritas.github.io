/* node design/mocks/star-listen/build.mjs：把 main.js（用真站的 ground.js）打成 bundle.js，两首曲子的循环段与几条音效包成 sounds.js；双击 index.html 即可看 */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), pub = join(here, '../../../public/audio');
for (const [i, o] of [['main.js', 'bundle.js'], ['deck.js', 'deck.bundle.js'], ['style.js', 'style.bundle.js'], ['form.js', 'form.bundle.js'], ['box.js', 'box.bundle.js'], ['bench.js', 'bench.bundle.js'], ['flow.js', 'flow.bundle.js']]) await build({ entryPoints: [i], absWorkingDir: here, bundle: true, minify: true, outfile: o, format: 'iife' });
const src = readFileSync(join(here, '../../../src/data/fx-assets.ts'), 'utf8');
const IDX = JSON.parse(src.match(/FX_INDEX[^=]*= (\{.*\});/)[1]);
const out = {};
for (const [id, dir] of [['piano', 'piano'], ['site', '']]) {
  out[id] = {};
  for (const f of ['wake', 'dream']) {
    const pack = `${id}-${f}-main`, bin = readFileSync(join(pub, 'fx', pack + '.bin'));
    out[id][f] = { loop: readFileSync(join(pub, dir, f + '-loop.mp3')).toString('base64') };
    for (const n of ['tap', 'confirm', 'star-close']) { const [a, l] = IDX[pack][n][0]; out[id][f][n] = bin.subarray(a, a + l).toString('base64'); }
  }
}
writeFileSync(join(here, 'sounds.js'), 'window.SND=' + JSON.stringify(out));
