// ════════════════════════════ shared navigation ════════════════════════════
// Used by every app (bundled in by esbuild). Adds, on top of each app's own tabs + Next/Back:
//   • deep links      #<tab-id>/<step>  (1-based step; "#roc" = step 1). Bookmarkable, refresh-safe.
//   • history         switching tab = new history entry, so the browser Back button goes to the previous tab.
//   • contents panel  every tab → chapter → step with its caption; click to jump. Key: C, Esc closes.
//   • "All topics"    link back to the directory page (only shown when the directory exists).
//   • resume          remembers the last place per app; the directory offers "Continue".
//
// The app keeps its own goTo/openSection; it only has to call
//   const nav = installNav({ SECTIONS, goTo, openSection, where: () => [sec, cur], isBusy: () => busy, renderMath });
//   nav.sync(sec, cur)   at the end of renderChrome()
//   nav.start()          instead of openSection(start)

const css = `
#nav-home { color:#666; font-size:14px; text-decoration:none; margin-right:4px; white-space:nowrap; }
#nav-home:hover { color:var(--blue,#58C4DD); }
#nav-toc-btn { margin-left:6px; }
#nav-toc { position:fixed; inset:0; z-index:50; display:none; }
#nav-toc.open { display:block; }
#nav-toc .scrim { position:absolute; inset:0; background:rgba(0,0,0,.55); }
#nav-toc .panel { position:absolute; top:0; bottom:0; left:0; width:min(440px, 92vw); overflow-y:auto;
  background:#0b0b0b; border-right:1px solid #222; padding:18px 18px 40px; animation:navslide .18s ease-out; }
@keyframes navslide { from { transform:translateX(-24px); opacity:0 } to { transform:none; opacity:1 } }
#nav-toc .top { display:flex; align-items:baseline; gap:10px; margin-bottom:12px; }
#nav-toc .top b { font-weight:normal; font-size:20px; color:#fff; flex:1; }
#nav-toc .top a { color:#777; font-size:14px; text-decoration:none; }
#nav-toc .top a:hover { color:var(--blue,#58C4DD); }
#nav-toc .grp { color:#555; font-size:12px; letter-spacing:1.5px; text-transform:uppercase; margin:18px 0 4px; }
#nav-toc .tab { color:#ddd; font-size:17px; margin:10px 0 2px; cursor:pointer; }
#nav-toc .tab:hover { color:var(--blue,#58C4DD); }
#nav-toc .tab.cur { color:var(--blue,#58C4DD); }
#nav-toc .chap { color:#8a8a8a; font-size:13px; margin:8px 0 2px 14px; }
#nav-toc ol { list-style:none; margin:0; padding:0; }
#nav-toc li { display:flex; gap:8px; padding:3px 6px 3px 14px; border-radius:3px; cursor:pointer;
  color:#999; font-size:14.5px; line-height:1.4; }
#nav-toc li:hover { background:#161616; color:#eee; }
#nav-toc li.cur { background:#1a1a00; color:#fff; }
#nav-toc li .k { color:#555; min-width:20px; text-align:right; font-variant-numeric:tabular-nums; }
#nav-toc li.cur .k { color:var(--yellow,#FFFF00); }
#nav-toc .hint { color:#444; font-size:12px; margin-top:22px; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// First sentence of a caption (HTML stripped), never cutting inside $…$ math.
function snippet(cap, max = 110) {
  const text = String(cap || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  let inMath = false, lastSpace = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '$' && text[i - 1] !== '\\') inMath = !inMath;
    if (inMath) continue;
    if (/[.?!:]/.test(text[i]) && (i === text.length - 1 || text[i + 1] === ' ')) return text.slice(0, i + 1);
    if (text[i] === ' ') lastSpace = i;  // only spaces outside $…$ are safe places to cut
    if (i >= max && lastSpace > 0) return text.slice(0, lastSpace) + ' …';
  }
  return text;
}

export function installNav({ SECTIONS, goTo, openSection, where, isBusy, renderMath }) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const appKey = 'viz:last:' + location.pathname.replace(/index\.html$/, '');
  const title = (document.querySelector('header h1') || {}).textContent || document.title;

  // ── URL ↔ (section, step) ──
  const parse = () => {
    const [id, n] = decodeURIComponent(location.hash.slice(1)).split('/');
    const si = SECTIONS.findIndex((s) => s.id === id);
    if (si < 0) return null;
    const k = Math.min(Math.max(1, parseInt(n, 10) || 1), SECTIONS[si].steps.length) - 1;
    return [si, k];
  };
  const hashOf = (si, k) => '#' + SECTIONS[si].id + (k > 0 ? '/' + (k + 1) : '');
  let lastSec = -1;
  function sync(si, k) {
    const h = hashOf(si, k);
    if (location.hash !== h) {
      try {
        if (si !== lastSec && lastSec !== -1) history.pushState(null, '', h);
        else history.replaceState(null, '', h);
      } catch (e) { /* file:// or sandboxed */ }
    }
    lastSec = si;
    try { localStorage.setItem(appKey, JSON.stringify({ hash: h, tab: SECTIONS[si].name, step: k + 1, of: SECTIONS[si].steps.length, t: Date.now() })); } catch (e) { /* private mode */ }
    if (toc.classList.contains('open')) markCurrent();
  }
  async function go(si, k) {
    const [s0, k0] = where();
    if (si === s0 && k === k0) return;
    if (k === 0) {
      if (isBusy()) { goTo(si, 0, true); return; }  // goTo queues while busy; openSection would drop it
      await openSection(si);
    } else if (si === s0 && k === k0 + 1) await goTo(si, k);  // next step: animate
    else await goTo(si, k, true);                             // anything else: jump
  }
  const onUrl = () => { const t = parse(); if (t) go(t[0], t[1]); };
  window.addEventListener('popstate', onUrl);
  window.addEventListener('hashchange', onUrl);

  // ── "All topics" link (only if this app sits inside the combined site) ──
  const home = document.createElement('a');
  home.id = 'nav-home'; home.href = '../'; home.textContent = '← All topics'; home.style.display = 'none';
  const header = document.querySelector('header');
  if (header) header.prepend(home);
  fetch('../index.html', { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((t) => { if (t.includes('data-viz-directory')) home.style.display = ''; })
    .catch(() => {});

  // ── contents panel ──
  const toc = document.createElement('div');
  toc.id = 'nav-toc';
  let built = false;
  function build() {
    let h = `<div class="scrim"></div><div class="panel"><div class="top"><b>${esc(title)}</b>`
      + `<a href="../" class="nav-home2" style="display:${home.style.display}">All topics</a></div>`;
    SECTIONS.forEach((s, si) => {
      if (si === 0 || SECTIONS[si - 1].group !== s.group) h += s.group ? `<div class="grp">${esc(s.group)}</div>` : '';
      h += `<div class="tab" data-s="${si}">${esc(s.name)}</div>`;
      if (s.steps.length < 2) return;
      let chap = null;
      h += '<ol>';
      s.steps.forEach((st, k) => {
        if (st.chapter && st.chapter !== chap) { chap = st.chapter; h += `</ol><div class="chap">${esc(chap)}</div><ol>`; }
        h += `<li data-s="${si}" data-k="${k}"><span class="k">${k + 1}</span><span>${snippet(st.cap)}</span></li>`;
      });
      h += '</ol>';
    });
    h += `<div class="hint">C toggles this panel · ← → step · links are shareable: ${esc(location.pathname.split('/').slice(-2, -1)[0] || '')}#tab/step</div></div>`;
    toc.innerHTML = h;
    try { renderMath(toc); } catch (e) { /* captions still readable as plain text */ }
    toc.querySelector('.scrim').onclick = close;
    toc.querySelectorAll('[data-s]').forEach((el) => {
      el.onclick = () => { close(); go(+el.dataset.s, +(el.dataset.k || 0)); };
    });
    built = true;
  }
  function markCurrent() {
    const [si, k] = where();
    toc.querySelectorAll('.cur').forEach((el) => el.classList.remove('cur'));
    const tab = toc.querySelector(`.tab[data-s="${si}"]`);
    if (tab) tab.classList.add('cur');
    const li = toc.querySelector(`li[data-s="${si}"][data-k="${k}"]`);
    (li || tab)?.classList.add('cur');
    (li || tab)?.scrollIntoView({ block: 'center' });
  }
  function open() {
    if (!built) build();
    toc.classList.add('open');
    const h2 = toc.querySelector('.nav-home2'); if (h2) h2.style.display = home.style.display;
    markCurrent();
  }
  function close() { toc.classList.remove('open'); }
  document.body.appendChild(toc);

  const btn = document.createElement('button');
  btn.id = 'nav-toc-btn'; btn.title = 'Contents (C)'; btn.textContent = '☰ Contents';
  btn.onclick = () => (toc.classList.contains('open') ? close() : open());
  const bar = document.querySelector('.bar');
  if (bar) bar.insertBefore(btn, document.getElementById('count'));

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'Escape' && toc.classList.contains('open')) { close(); e.stopPropagation(); }
    else if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.altKey) btn.click();
  }, true);

  async function start() {
    const t = parse() || [0, 0];
    lastSec = t[0];
    await openSection(t[0]);
    if (t[1] > 0) await goTo(t[0], t[1], true);
  }

  return { sync, start, open, close };
}
