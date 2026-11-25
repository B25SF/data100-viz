// Shared navigation, bundled into every app.
//   • The URL hash is the current position: #<tab-id>/<step>, step counted from 1 ("#roc" = step 1).
//   • "☰ Contents" (key C) lists every tab and step; click one to jump there. Esc closes.
//   • "← All topics" links back to the directory page.
//
// In main.js:  const nav = installNav({ SECTIONS, goTo, openSection, where: () => [sec, cur], renderMath });
//              call nav.sync(sec, cur) at the end of renderChrome(), and nav.start() once on load.

const CSS = `
#nav-home { color:#666; font-size:14px; text-decoration:none; }
#nav-home:hover { color:#58C4DD; }
#nav-toc { position:fixed; inset:0; z-index:50; background:rgba(0,0,0,.55); }
#nav-toc[hidden] { display:none; }
#nav-toc .panel { position:absolute; top:0; bottom:0; left:0; width:min(440px, 92vw); overflow-y:auto;
  background:#0b0b0b; border-right:1px solid #222; padding:16px 18px 40px; }
#nav-toc .grp { color:#555; font-size:12px; letter-spacing:1.5px; text-transform:uppercase; margin:18px 0 4px; }
#nav-toc .chap { color:#8a8a8a; font-size:13px; margin:8px 0 2px 14px; }
#nav-toc .tab, #nav-toc .step { cursor:pointer; border-radius:3px; }
#nav-toc .tab { color:#ddd; font-size:17px; margin:10px 0 2px; }
#nav-toc .step { display:flex; gap:8px; padding:3px 6px 3px 14px; color:#999; font-size:14.5px; line-height:1.4; }
#nav-toc .step b { color:#555; font-weight:normal; min-width:20px; text-align:right; }
#nav-toc .tab:hover, #nav-toc .step:hover { color:#58C4DD; }
#nav-toc .cur { background:#1a1a00; color:#fff; }
`;

// First sentence of a caption, for the contents list. Punctuation inside $…$ math doesn't count.
function firstSentence(cap) {
  let inMath = false;
  for (let i = 0; i < cap.length; i++) {
    if (cap[i] === '$') inMath = !inMath;
    else if (!inMath && '.?!:'.includes(cap[i]) && (i === cap.length - 1 || cap[i + 1] === ' '))
      return cap.slice(0, i + 1);
  }
  return cap;
}

export function installNav({ SECTIONS, goTo, openSection, where, renderMath }) {
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`);

  // ── URL hash ⇄ position ──
  function readHash() {
    const [id, step] = decodeURIComponent(location.hash.slice(1)).split('/');
    const si = SECTIONS.findIndex((s) => s.id === id);
    if (si < 0) return [0, 0];
    const k = Math.min(Math.max(1, parseInt(step, 10) || 1), SECTIONS[si].steps.length) - 1;
    return [si, k];
  }
  function sync(si, k) {
    const hash = '#' + SECTIONS[si].id + (k > 0 ? '/' + (k + 1) : '');
    history.replaceState(null, '', hash); // replaceState doesn't fire 'hashchange'
    highlight();
  }
  window.addEventListener('hashchange', () => goTo(...readHash(), true)); // hash edited by hand

  // ── "← All topics" ──
  document.querySelector('header')?.insertAdjacentHTML('afterbegin', '<a id="nav-home" href="../">← All topics</a>');

  // ── contents panel ──
  const toc = document.createElement('div');
  toc.id = 'nav-toc';
  toc.hidden = true;
  let html = '<div class="panel">';
  SECTIONS.forEach((s, si) => {
    if (s.group && s.group !== SECTIONS[si - 1]?.group) html += `<div class="grp">${s.group}</div>`;
    html += `<div class="tab" data-s="${si}" data-k="0">${s.name}</div>`;
    if (s.steps.length < 2) return;
    s.steps.forEach((st, k) => {
      if (st.chapter && st.chapter !== s.steps[k - 1]?.chapter) html += `<div class="chap">${st.chapter}</div>`;
      html += `<div class="step" data-s="${si}" data-k="${k}"><b>${k + 1}</b><span>${firstSentence(st.cap)}</span></div>`;
    });
  });
  toc.innerHTML = html + '</div>';
  renderMath(toc);
  document.body.appendChild(toc);

  toc.onclick = (e) => {
    const item = e.target.closest('[data-s]');
    if (item) goTo(+item.dataset.s, +item.dataset.k, true);
    if (item || e.target === toc) toc.hidden = true; // click an item, or the dark backdrop, to close
  };
  function highlight() {
    const [si, k] = where();
    toc.querySelectorAll('.cur').forEach((el) => el.classList.remove('cur'));
    const steps = SECTIONS[si].steps.length;
    toc
      .querySelector(steps > 1 ? `.step[data-s="${si}"][data-k="${k}"]` : `.tab[data-s="${si}"]`)
      ?.classList.add('cur');
  }
  function toggle() {
    toc.hidden = !toc.hidden;
    if (!toc.hidden) toc.querySelector('.cur')?.scrollIntoView({ block: 'center' });
  }

  const btn = document.createElement('button');
  btn.textContent = '☰ Contents';
  btn.title = 'Contents (C)';
  btn.onclick = toggle;
  document.querySelector('.bar')?.insertBefore(btn, document.getElementById('count'));

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey) return;
    if (e.key === 'c' || e.key === 'C') toggle();
    if (e.key === 'Escape') toc.hidden = true;
  });

  async function start() {
    const [si, k] = readHash();
    await openSection(si); // animate step 1 of the tab…
    if (k > 0) await goTo(si, k, true); // …then jump if the link pointed further in
  }

  return { sync, start };
}
