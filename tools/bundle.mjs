// Bundle one app into dist/. Run from the app's folder (tools/build-app.sh does this).
//
// manim-web turns TeX into paths with MathJax, which it loads through a dynamic import of its own
// MathJaxBundle-*.js (12 MB, 3.6 MB gzipped). Left alone, esbuild copies that file into every app,
// and since each copy has its own URL, moving between topics downloads it again. Instead, every app
// imports one shared copy, lib/mathjax-<hash>.js:
//   • site/NN-topic/chunk.js imports '../lib/…' → site/lib/ (build-all.sh moves it there)
//   • dist/ served on its own (npm run serve): '..' stops at the root → dist/lib/
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(join(process.cwd(), 'package.json'));
const esbuild = require('esbuild');

const manimDist = dirname(require.resolve('manim-web'));
const mathjaxFile = readdirSync(manimDist).find((f) => /^MathJaxBundle-[\w-]+\.js$/.test(f));
if (!mathjaxFile) throw new Error(`no MathJaxBundle-*.js in ${manimDist}: did manim-web change how it loads MathJax?`);
const mathjaxSrc = join(manimDist, mathjaxFile);
const hash = createHash('md5').update(readFileSync(mathjaxSrc)).digest('hex').slice(0, 8);
const shared = `mathjax-${hash}.js`;

let redirected = 0;
const sharedMathJax = {
  name: 'shared-mathjax',
  setup(build) {
    build.onResolve({ filter: /MathJaxBundle-[\w-]+\.js$/ }, () => {
      redirected++;
      return { path: `../lib/${shared}`, external: true };
    });
  },
};

await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  splitting: true,
  minify: true,
  outdir: 'dist',
  logLevel: 'warning',
  plugins: [sharedMathJax],
});
if (!redirected) throw new Error('manim-web no longer imports MathJaxBundle-*.js: update tools/bundle.mjs');

await esbuild.build({
  entryPoints: [mathjaxSrc],
  format: 'esm',
  minify: true,
  outfile: `dist/lib/${shared}`,
  logLevel: 'warning',
});
