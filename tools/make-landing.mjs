// Writes the directory page from every NN-*/viz.json.
//   node tools/make-landing.mjs site/index.html
// Stops with an error if viz.json names a tab id that src/main.js doesn't have.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = process.argv[2] || 'site/index.html';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const apps = readdirSync('.')
  .filter((d) => /^\d\d-/.test(d))
  .sort()
  .map((dir) => {
    const app = JSON.parse(readFileSync(`${dir}/viz.json`, 'utf8'));
    const src = readFileSync(`${dir}/src/main.js`, 'utf8');
    for (const tab of app.tabs) {
      if (!src.includes(`id: '${tab.id}'`))
        throw new Error(`${dir}/viz.json: tab id '${tab.id}' not found in src/main.js`);
    }
    return { dir, ...app };
  });

function card({ dir, title, blurb, draft, tabs }) {
  const groups = [...new Set(tabs.map((t) => t.group))];
  const rows = groups.map((g) => {
    const links = tabs
      .filter((t) => t.group === g)
      .map((t) => `<a href="${dir}/index.html#${t.id}">${esc(t.name)}</a>`);
    return `<div class="row"><span class="grp">${esc(g)}</span>${links.join('')}</div>`;
  });
  return `
  <section>
    <h2><a href="${dir}/index.html"><span class="n">${dir.slice(0, 2)}</span>${esc(title)}</a>${draft ? '<span class="tag">draft</span>' : ''}</h2>
    <p>${esc(blurb)}</p>
    ${rows.join('\n    ')}
  </section>`;
}

writeFileSync(
  out,
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Data 100 · step-by-step visualizations</title>
<link rel="stylesheet" href="${apps[0].dir}/katex/katex.min.css">
<style>
  body { margin:0; background:#000; color:#eee; font-family:KaTeX_Main, Georgia, serif; }
  main { max-width:820px; margin:0 auto; padding:48px 24px; }
  h1 { font-weight:normal; font-size:30px; margin:0 0 6px; }
  h1 span, .n { color:#58C4DD; }
  .sub { color:#666; margin:0 0 28px; }
  section { border:1px solid #222; border-radius:4px; padding:16px 20px; margin-bottom:14px; }
  h2 { font-weight:normal; font-size:22px; margin:0; }
  h2 a { color:inherit; text-decoration:none; }
  h2 a:hover { color:#58C4DD; }
  .n { font-size:14px; letter-spacing:1.5px; margin-right:10px; }
  .tag { font-size:12px; color:#666; border:1px solid #333; border-radius:3px; padding:1px 6px; margin-left:10px; vertical-align:middle; }
  p { color:#8a8a8a; margin:6px 0 10px; line-height:1.45; }
  .row { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; }
  .grp { color:#555; font-size:11px; letter-spacing:1.5px; text-transform:uppercase; min-width:100px; }
  .row a { color:#bbb; text-decoration:none; font-size:14.5px; border:1px solid #2a2a2a; border-radius:3px; padding:3px 9px; }
  .row a:hover { color:#58C4DD; border-color:#58C4DD; }
  .keys { color:#444; font-size:13px; margin-top:24px; }
</style>
</head>
<body>
<main>
  <h1>Data 100, <span>step by step</span></h1>
  <p class="sub">Animated walkthroughs where every number shows where it came from.</p>
${apps.map(card).join('\n')}
  <p class="keys">Inside a topic: → next step · ← back · C contents · the address bar always links to the current step.</p>
</main>
</body>
</html>
`,
);
console.log(`directory: ${apps.length} topics → ${out}`);
