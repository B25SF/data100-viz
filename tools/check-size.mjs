// Size check for the built site.
//
//   bash build-all.sh && node tools/check-size.mjs site
//
// Fails when
//   • a topic folder carries its own MathJax again instead of the shared site/lib/ copy (tools/bundle.mjs),
//   • site/lib/ doesn't hold exactly one MathJax,
//   • a topic's main.js grows past MAIN_BUDGET gzipped (it is loaded before anything shows on screen).
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const SITE = process.argv[2] || 'site';
const MAIN_BUDGET = 600 * 1024; // gzipped; about 350 KB today
const kb = (n) => `${Math.round(n / 1024).toLocaleString('en')} KB`;
const gz = (file) => gzipSync(readFileSync(file)).length;

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const problems = [];
const lib = join(SITE, 'lib');
const shared = readdirSync(lib).filter((f) => /^mathjax-[0-9a-f]+\.js$/.test(f));
if (shared.length !== 1) problems.push(`site/lib/ has ${shared.length} MathJax files, expected 1`);

const rows = readdirSync(SITE)
  .filter((d) => /^\d\d-/.test(d))
  .sort()
  .map((topic) => {
    const files = walk(join(SITE, topic));
    for (const f of files) if (/mathjax/i.test(f)) problems.push(`${f} should not exist: every topic uses site/lib/`);
    const main = gz(join(SITE, topic, 'main.js'));
    if (main > MAIN_BUDGET)
      problems.push(`${topic}/main.js is ${kb(main)} gzipped, over the ${kb(MAIN_BUDGET)} budget`);
    const total = files.reduce((s, f) => s + statSync(f).size, 0);
    return { topic, main, total };
  });

const mathjax = shared.length ? gz(join(lib, shared[0])) : 0;
for (const r of rows)
  console.log(`${r.topic.padEnd(26)} main.js ${kb(r.main).padStart(7)} gzipped   folder ${kb(r.total).padStart(9)}`);
console.log(`${'lib/ (shared MathJax)'.padEnd(26)}         ${kb(mathjax).padStart(7)} gzipped, downloaded once`);
for (const p of problems) console.log(`✗ ${p}`);

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      '### Size',
      '',
      '| | main.js (gzipped) | Folder |',
      '|---|--:|--:|',
      ...rows.map((r) => `| ${r.topic} | ${kb(r.main)} | ${kb(r.total)} |`),
      `| lib/ shared MathJax | ${kb(mathjax)} | |`,
      '',
      ...problems.map((p) => `- ❌ ${p}`),
      '',
    ].join('\n'),
  );
}
process.exit(problems.length ? 1 : 0);
