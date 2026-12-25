/* node design/mocks/exit-door/build.mjs：把 main.js（用真站的 ground.js）打成 bundle.js，双击 index.html 即可看 */
import { build } from 'esbuild'; import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
await build({ entryPoints: ['main.js'], absWorkingDir: dirname(fileURLToPath(import.meta.url)), bundle: true, minify: true, outfile: 'bundle.js', format: 'iife' });
