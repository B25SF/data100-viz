// Generates the directory page (site/index.html) from each app's viz.json.
//
//   node tools/make-landing.mjs site/index.html
//
// Every NN-*/viz.json becomes a card; every tab in it becomes a link straight to NN-*/index.html#<id>.
// Fails if a tab id in viz.json doesn't exist in that app's src/main.js, so the directory can't go stale silently.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'site', 'index.html');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const apps = readdirSync(root)
  .filter((d) => /^\d\d-/.test(d) && existsSync(join(root, d, 'viz.json')))
  .sort()
  .map((dir) => {
    const v = JSON.parse(readFileSync(join(root, dir, 'viz.json'), 'utf8'));
    const src = readFileSync(join(root, dir, 'src', 'main.js'), 'utf8');
    const missing = v.tabs.filter((t) => !new RegExp(`id:\\s*['"\`]${t.id.replace(/[-]/g, '\\-')}['"\`]`).test(src));
    if (missing.length) {
      console.error(`✗ ${dir}/viz.json lists tab id(s) not found in src/main.js: ${missing.map((t) => t.id).join(', ')}`);
      process.exit(1);
    }
    return { dir, num: dir.slice(0, 2), ...v };
  });

const card = (a) => {
  const groups = [];
  for (const t of a.tabs) {
    const g = groups[groups.length - 1];
    if (!g || g.name !== t.group) groups.push({ name: t.group, tabs: [t] }); else g.tabs.push(t);
  }
  const search = [a.title, a.blurb, a.course, ...a.tabs.map((t) => t.name)].filter(Boolean).join(' ').toLowerCase();
  return `
  <section class="card" data-app="${esc(a.dir)}" data-search="${esc(search)}">
    <a class="head" href="${esc(a.dir)}/index.html">
      <span class="n">${esc(a.num)}</span>
      <span class="t">${esc(a.title)}</span>${a.draft ? '<span class="tag">draft</span>' : ''}${a.course ? `<span class="course">${esc(a.course)}</span>` : ''}
    </a>
    <div class="d">${esc(a.blurb || '')}</div>
    ${groups.map((g) => `<div class="row">${g.name ? `<span class="grp">${esc(g.name)}</span>` : ''}${g.tabs
      .map((t) => `<a class="chip" href="${esc(a.dir)}/index.html#${esc(t.id)}" data-name="${esc(t.name.toLowerCase())}">${esc(t.name)}</a>`)
      .join('')}</div>`).join('\n    ')}
    <a class="resume" hidden></a>
  </section>`;
};

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- data-viz-directory : apps look for this marker to show their "← All topics" link -->
<title>Data 100 · step-by-step visualizations</title>
<link rel="stylesheet" href="${esc(apps[0]?.dir || '.')}/katex/katex.min.css">
<style>
  :root { --blue:#58C4DD; --yellow:#FFFF00; --mute:#8a8a8a; }
  * { box-sizing:border-box; }
  html, body { margin:0; background:#000; color:#eee; }
  body { font-family:KaTeX_Main, "Latin Modern Roman", "CMU Serif", Georgia, serif; }
  .wrap { max-width:820px; margin:0 auto; padding:48px 24px 64px; }
  h1 { font-weight:normal; font-size:30px; margin:0 0 6px; }
  h1 span { color:var(--blue); }
  .sub { color:#555; font-size:15px; margin-bottom:24px; }
  .search { display:flex; align-items:center; gap:10px; margin-bottom:22px; }
  .search input { flex:1; font-family:inherit; font-size:17px; color:#eee; background:#0b0b0b; border:1px solid #2a2a2a;
    border-radius:4px; padding:9px 12px; outline:none; }
  .search input:focus { border-color:var(--blue); }
  .search kbd { color:#555; font-size:12px; border:1px solid #333; border-radius:3px; padding:1px 6px; font-family:inherit; }
  .card { border:1px solid #1e1e1e; border-radius:4px; padding:16px 20px 14px; margin-bottom:14px; transition:border-color .15s; }
  .card:hover { border-color:#333; }
  .card[hidden] { display:none; }
  .head { display:flex; align-items:baseline; gap:10px; text-decoration:none; color:inherit; }
  .head:hover .t { color:var(--blue); }
  .n { color:var(--blue); font-size:14px; letter-spacing:1.5px; }
  .t { font-size:22px; }
  .tag, .course { font-size:12px; color:#666; border:1px solid #333; border-radius:3px; padding:1px 6px; }
  .course { border:none; color:#555; margin-left:auto; }
  .d { color:var(--mute); font-size:15px; margin:6px 0 10px; line-height:1.45; }
  .row { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; }
  .grp { color:#555; font-size:11px; letter-spacing:1.5px; text-transform:uppercase; min-width:96px; }
  .chip { color:#bbb; text-decoration:none; font-size:14.5px; border:1px solid #2a2a2a; border-radius:3px; padding:3px 9px; }
  .chip:hover, .chip:focus { color:var(--blue); border-color:var(--blue); outline:none; }
  .chip.hit { color:#fff; border-color:#6b6b00; background:#141400; }
  .resume { display:inline-block; margin-top:10px; font-size:14px; color:var(--yellow); text-decoration:none; }
  .resume:hover { text-decoration:underline; }
  .empty { color:#555; font-size:15px; display:none; }
  .foot { color:#444; font-size:13px; margin-top:28px; line-height:1.6; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Data 100, <span>step by step</span></h1>
  <div class="sub">Animated walkthroughs where every number shows where it came from.</div>
  <div class="search"><input id="q" type="search" placeholder="Search topics and tabs…" autocomplete="off"><kbd>/</kbd></div>
${apps.map(card).join('\n')}
  <div class="empty" id="empty">Nothing matches.</div>
  <div class="foot">
    Inside a topic: <b>→ / Space</b> next step · <b>←</b> back · <b>C</b> contents (jump to any step) ·
    the address bar always points at the current tab and step, so you can bookmark or share it.
  </div>
</div>
<script>
  const q = document.getElementById('q');
  const cards = [...document.querySelectorAll('.card')];
  function filter() {
    const words = q.value.toLowerCase().split(/\\s+/).filter(Boolean);
    let shown = 0;
    for (const c of cards) {
      const ok = words.every((w) => c.dataset.search.includes(w));
      c.hidden = !ok; if (ok) shown++;
      for (const chip of c.querySelectorAll('.chip'))
        chip.classList.toggle('hit', words.length > 0 && words.some((w) => chip.dataset.name.includes(w)));
    }
    document.getElementById('empty').style.display = shown ? 'none' : 'block';
  }
  q.addEventListener('input', filter);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const c = cards.find((c) => !c.hidden); if (!c) return;
      location.href = (c.querySelector('.chip.hit') || c.querySelector('.head')).href;
    }
    if (e.key === 'Escape') { q.value = ''; filter(); q.blur(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
  });
  // "Continue where you left off" (written by each app's shared/nav.js)
  const base = location.pathname.replace(/index\\.html$/, '');
  for (const c of cards) {
    let last = null;
    try { last = JSON.parse(localStorage.getItem('viz:last:' + base + c.dataset.app + '/')); } catch (e) {}
    if (!last || !last.hash) continue;
    const a = c.querySelector('.resume');
    a.href = c.dataset.app + '/index.html' + last.hash;
    a.textContent = 'Continue: ' + last.tab + (last.of > 1 ? ' · step ' + last.step + ' of ' + last.of : '') + ' →';
    a.hidden = false;
  }
</script>
</body>
</html>
`;

writeFileSync(out, html);
console.log(`directory: ${apps.length} topics, ${apps.reduce((n, a) => n + a.tabs.length, 0)} tabs → ${out}`);
