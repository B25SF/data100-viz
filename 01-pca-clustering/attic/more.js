// ════════════════════════════ shared: live HTML overlay + generic dragging ════════════════════════════
const liveEl = document.getElementById('live');
function live(html, box = { left: '59%', top: '3%', width: '39%' }) {
  if (!liveEl) return;
  if (html == null) { liveEl.style.display = 'none'; liveEl.innerHTML = ''; return; }
  Object.assign(liveEl.style, { display: 'block', left: box.left, top: box.top, width: box.width, right: 'auto', bottom: 'auto' });
  liveEl.innerHTML = html;
  try { renderMathInElement(liveEl, KOPTS); } catch (e) { /* ignore */ }
}
const sqrtFmt = (d2v) => (Number.isInteger(Math.sqrt(d2v)) ? `${Math.sqrt(d2v)}` : Number.isInteger(Math.round(d2v * 1e6) / 1e6) ? `\\sqrt{${Math.round(d2v)}}` : fmt(Math.sqrt(d2v)));

// ════════════════════════════ Hierarchical playground ════════════════════════════
const HP_COLORS = [C.green, C.purple, C.gold, C.blue, C.red, C.teal];
function hacCompute(pts, linkage) {
  const names = Object.keys(pts);
  const dist = (a, b) => Math.sqrt(d2(pts[a], pts[b]));
  let clusters = names.map((n) => ({ id: n, members: [n], h: 0, kids: null }));
  const merges = [];
  const cd = (A, B) => {
    const ds = [];
    for (const a of A.members) for (const b of B.members) ds.push({ d: dist(a, b), a, b });
    ds.sort((x, y) => x.d - y.d);
    if (linkage === 'single') return { d: ds[0].d, via: ds[0] };
    if (linkage === 'complete') return { d: ds[ds.length - 1].d, via: ds[ds.length - 1] };
    return { d: ds.reduce((s, x) => s + x.d, 0) / ds.length, via: null };
  };
  while (clusters.length > 1) {
    let best = null;
    for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) {
      const r = cd(clusters[i], clusters[j]);
      if (!best || r.d < best.d - 1e-12) best = { i, j, ...r };
    }
    const A = clusters[best.i], B = clusters[best.j];
    const M = { id: A.id + B.id, members: [...A.members, ...B.members], h: best.d, kids: [A, B], via: best.via };
    merges.push(M);
    clusters = clusters.filter((c) => c !== A && c !== B);
    clusters.push(M);
  }
  const root = clusters[0];
  const order = [];
  const walk = (c) => { if (!c.kids) order.push(c.id); else c.kids.forEach(walk); };
  walk(root);
  return { merges, root, order };
}
function hpRedraw() {
  const st = S.hp;
  const { merges, root, order } = hacCompute(st.pts, st.linkage);
  // scatter
  for (const n of NAMES) { S.pts[n].dot.moveTo(W(st.pts[n])); S.pts[n].label.moveTo(labelPos2(n, st.pts[n])); }
  // dendrogram geometry
  if (st.lines) scene.remove(...st.lines);
  st.lines = [];
  const maxH = Math.max(...merges.map((m) => m.h), 1e-6);
  st.hs = Math.min(1.25, 5.3 / maxH);
  const H = (h) => -2.25 + h * st.hs;
  const xs = {};
  order.forEach((n, i) => { xs[n] = 3.45 + i * 0.64; S.leaves[n].moveTo([xs[n], -2.5, 0]); });
  // clusters at the cut
  const groupsAtCut = [];
  const collect = (c) => { if (c.h <= st.cut + 1e-9 || !c.kids) groupsAtCut.push(c); else c.kids.forEach(collect); };
  collect(root);
  const colOf = {};
  groupsAtCut.forEach((g, k) => g.members.forEach((n) => { colOf[n] = HP_COLORS[k % HP_COLORS.length]; }));
  const pos = {};
  const place = (c) => {
    if (!c.kids) { pos[c.id] = { x: xs[c.id], h: 0 }; return; }
    c.kids.forEach(place);
    const [a, b] = c.kids.map((k) => pos[k.id]);
    const inside = c.h <= st.cut + 1e-9;
    const col = inside ? colOf[c.members[0]] : C.grey;
    st.lines.push(line([a.x, H(a.h), 0], [a.x, H(c.h), 0], col, 3), line([b.x, H(b.h), 0], [b.x, H(c.h), 0], col, 3), line([a.x, H(c.h), 0], [b.x, H(c.h), 0], col, 3));
    pos[c.id] = { x: (a.x + b.x) / 2, h: c.h };
  };
  place(root);
  // linkage edges in the scatter for merges below the cut (single/complete have a realising pair)
  for (const m of merges) if (m.via && m.h <= st.cut + 1e-9) st.lines.push(line(W(st.pts[m.via.a]), W(st.pts[m.via.b]), colOf[m.members[0]], 2.5));
  // cut line
  const cy = H(st.cut);
  st.lines.push(dline([3.0, cy, 0], [7.0, cy, 0], C.yellow, 2));
  scene.add(...st.lines);
  for (const n of NAMES) { S.pts[n].dot.setColor(colOf[n]); S.pts[n].label.setColor(colOf[n]); S.leaves[n].setColor(colOf[n]); }
  front(...Object.values(S.leaves));
  scene.render();
  // merge table: where every merge height comes from
  const disp2 = (ms) => (ms.length === 1 ? ms[0] : `\\{${ms.slice().sort().join(',')}\\}`);
  const rule = { single: '\\min', complete: '\\max', average: '\\text{avg}' }[st.linkage];
  const rows = merges.map((m, i) => {
    const [A, B] = m.kids;
    const via = m.via ? `$d(${m.via.a},${m.via.b})$` : `avg of ${A.members.length * B.members.length} pairs`;
    const below = m.h <= st.cut + 1e-9;
    return `<tr class="${below ? '' : 'above'}"><td>${i + 1}</td><td>$${disp2(A.members)} + ${disp2(B.members)}$</td><td>${via}</td><td><b>${fmt(m.h)}</b></td><td>${NAMES.length - i - 1}</td></tr>`;
  }).join('');
  live(`<div class="lv-h">merge order · ${st.linkage} linkage: cluster distance $= ${rule}$ over all point pairs</div>
    <table class="lv-t"><tr><th>#</th><th>merge</th><th>from</th><th>height</th><th>K after</th></tr>${rows}</table>
    <div class="lv-h">cut at ${fmt(st.cut)} → <b style="color:${C.yellow}">K = ${groupsAtCut.length}</b></div>`, { left: '35%', top: '3%', width: '30%' });
  st.groups = groupsAtCut.length;
  setHover(NAMES.map((n) => ({ w: W(st.pts[n]), html: () => `<b>${n}</b> = (${st.pts[n]})<br><span class="tt-sub">drag me</span>` })));
}
function labelPos2(n, p) { const k = PT.s / 0.68; return [X(p[0]) + LOFF[n][0] * k, Y(p[1]) + LOFF[n][1] * k, 0]; }

const HIER_PLAY = {
  id: 'hier-playground', name: 'Hierarchical playground', group: 'Clustering',
  steps: [{
    cap: 'Drag the points, switch the linkage, move the cut.',
    sub: 'The table shows every merge in order, which point pair it came from, and its height in the dendrogram.',
    controls: `<div class="ctl">
      <label>linkage <select id="hp-link"><option value="single">single</option><option value="complete">complete</option><option value="average">average</option></select></label>
      <label>cut height <input id="hp-cut" type="range" min="0" max="12" step="0.01" value="2.5"><span id="hp-cutv">2.5</span></label>
      <button id="hp-reset">Reset points</button></div>`,
    run: async () => {
      resetState(LAYOUT_SMALL);
      await showPlot(!FAST);
      const x0 = 3.0, dax = [line([x0, -2.25, 0], [x0, 3.4, 0], C.white, 2), tex('\\text{dendrogram}', [3.0, 3.7, 0], { size: 22, color: C.grey })];
      scene.add(...dax);
      S.leaves = {};
      NAMES.forEach((n) => { S.leaves[n] = tex(n, [0, 0, 0], { size: 22 }); scene.add(S.leaves[n]); });
      S.hp = { pts: JSON.parse(JSON.stringify(PTS)), linkage: 'single', cut: 2.5, lines: null };
      S.redraw = hpRedraw;
      S.draggables = NAMES.map((n) => ({
        w: () => W(S.hp.pts[n]),
        move: (wx, wy) => { S.hp.pts[n] = [Math.min(HI, Math.max(LO, (wx - PT.ox) / PT.s + LO)), Math.min(HI, Math.max(LO, (wy - PT.oy) / PT.s + LO))].map((v) => Math.round(v * 2) / 2); hpRedraw(); },
      }));
      setHover(NAMES.map((n) => ({ w: W(PTS[n]), html: () => `<b>${n}</b> = (${S.hp.pts[n]})<br><span class="tt-sub">drag me</span>` })));
      hpRedraw();
    },
    bind: () => {
      const link = $('hp-link'), cut = $('hp-cut'), cv = $('hp-cutv');
      link.value = S.hp.linkage; cut.value = S.hp.cut;
      link.onchange = () => { S.hp.linkage = link.value; hpRedraw(); };
      cut.oninput = () => { S.hp.cut = +cut.value; cv.textContent = fmt(S.hp.cut); hpRedraw(); };
      $('hp-reset').onclick = () => { S.hp.pts = JSON.parse(JSON.stringify(PTS)); hpRedraw(); };
    },
  }],
};

// ════════════════════════════ PCA ════════════════════════════
const P_PTS = [[1, 2], [2, 3], [3, 3], [4, 5], [5, 6], [6, 5]];
const P_N = P_PTS.length;
const P_MEAN = [P_PTS.reduce((s, p) => s + p[0], 0) / P_N, P_PTS.reduce((s, p) => s + p[1], 0) / P_N];
const P_CEN = P_PTS.map((p) => [p[0] - P_MEAN[0], p[1] - P_MEAN[1]]);
const varOf = (vals) => vals.reduce((s, v) => s + v * v, 0) / vals.length; // centered data, 1/n
const VAR1 = varOf(P_CEN.map((p) => p[0])), VAR2 = varOf(P_CEN.map((p) => p[1]));
const TOTAL = VAR1 + VAR2;
const COV = P_CEN.reduce((s, p) => s + p[0] * p[1], 0) / P_N;
const PC1_ANG = 0.5 * Math.atan2(2 * COV, VAR1 - VAR2);
const unit = (a) => [Math.cos(a), Math.sin(a)];
const zOf = (p, v) => p[0] * v[0] + p[1] * v[1];
const capVar = (v, pts = P_CEN) => varOf(pts.map((p) => zOf(p, v)));
const f3 = (x) => (Math.abs(x) < 5e-4 ? '0' : x.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));
const f2 = (x) => { const s = (Math.round(x * 100) / 100).toString(); return s === '-0' ? '0' : s; };
const sgn = (x) => (x < 0 ? `(${f2(x)})` : f2(x)); // wrap negatives in parentheses inside products

// PCA plane: data range [-4, 7] on both axes, axes through the origin
const PLO = -4, PHI = 7;
const PX = (x) => -6.54 + (x - PLO) * 0.68;
const PY = (y) => -3.64 + (y - PLO) * 0.68;
const PW = (p) => [PX(p[0]), PY(p[1]), 0];
function pcaAxes() {
  const items = [];
  for (let i = PLO; i <= PHI; i++) {
    const g1 = line([PX(i), PY(PLO), 0], [PX(i), PY(PHI), 0], C.grid, 1); g1.setStrokeOpacity(0.25);
    const g2 = line([PX(PLO), PY(i), 0], [PX(PHI), PY(i), 0], C.grid, 1); g2.setStrokeOpacity(0.25);
    items.push(g1, g2);
    if (i % 2 === 0 && i !== 0) {
      items.push(tex(String(i), [PX(i), PY(0) - 0.22, 0], { size: 16, color: C.grey }));
      items.push(tex(String(i), [PX(0) - 0.24, PY(i), 0], { size: 16, color: C.grey }));
    }
  }
  items.push(line([PX(PLO), PY(0), 0], [PX(PHI), PY(0), 0], C.white, 2), line([PX(0), PY(PLO), 0], [PX(0), PY(PHI), 0], C.white, 2));
  items.push(tex('x_1', [PX(PHI) + 0.25, PY(0), 0], { size: 22 }), tex('x_2', [PX(0), PY(PHI) + 0.22, 0], { size: 22 }));
  return items;
}
// full line through the origin with direction v, clipped to the plane box
function dirSeg(v, through = [0, 0]) {
  let t0 = -1e9, t1 = 1e9;
  for (const k of [0, 1]) {
    if (Math.abs(v[k]) < 1e-12) continue;
    const a = (PLO - through[k]) / v[k], b = (PHI - through[k]) / v[k];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return [[through[0] + v[0] * t0, through[1] + v[1] * t0], [through[0] + v[0] * t1, through[1] + v[1] * t1]];
}
const dirLine = (v, col = C.teal, w = 3, through) => { const [a, b] = dirSeg(v, through); return line(PW(a), PW(b), col, w); };

// right-hand table: row i: "i  (x1, x2)"  and later the centered column "(x̃1, x̃2)" and z
const PT_Y = (i) => 3.15 - i * 0.48;
const PCOL = { idx: 1.4, raw: 1.75, cen: 3.85, z: 6.15 };
async function pcaTable(withRaw = true) {
  S.ptab = [];
  const hdr = [tex('\\mathbf{x}', [PCOL.raw + 0.75, 3.68, 0], { size: 24, color: C.grey })];
  for (let i = 0; i < P_N; i++) {
    const r = await row([{ t: String(i + 1), c: C.grey }, '(', { t: String(P_PTS[i][0]), k: 'x' }, ',', { t: String(P_PTS[i][1]), k: 'y' }, ')'], PCOL.idx, PT_Y(i), { size: 26, gap: 0.06 });
    // index sits left, the pair a bit further right
    r[0].moveTo([PCOL.idx, PT_Y(i), 0]);
    S.ptab.push(r);
  }
  const all = [...hdr, ...S.ptab.flat()];
  if (withRaw) await play(all.map((m) => fadeIn(m, 0.5)));
  return all;
}
async function pcaCenteredCol(animate = true) {
  S.pcen = [];
  const hdr = tex('\\tilde{\\mathbf{x}} = \\mathbf{x} - \\bar{\\mathbf{x}}', [PCOL.cen + 0.8, 3.68, 0], { size: 24, color: C.yellow });
  for (let i = 0; i < P_N; i++) {
    const r = await row(['(', { t: f2(P_CEN[i][0]), k: 'x' }, ',', { t: f2(P_CEN[i][1]), k: 'y' }, ')'], PCOL.cen, PT_Y(i), { size: 26, gap: 0.06, color: C.yellow });
    S.pcen.push(r);
  }
  S.pcenHdr = hdr;
  const all = [hdr, ...S.pcen.flat()];
  if (animate) await play(all.map((m) => fadeIn(m, 0.4))); else scene.add(...all);
  return all;
}
async function pcaPlot(centered) {
  const ax = pcaAxes();
  if (!FAST) await play(ax.map((m) => create(m, 0.6))); else scene.add(...ax);
  S.pdots = P_PTS.map((p, i) => {
    const q = centered ? P_CEN[i] : p;
    const dot = new Dot({ point: PW(q), radius: 0.09, color: C.blue });
    const lab = tex(String(i + 1), [PX(q[0]) + 0.2, PY(q[1]) + 0.2, 0], { size: 18, color: C.blue });
    return { dot, lab };
  });
  await play(S.pdots.flatMap((d) => [fadeIn(d.dot, 0.4), fadeIn(d.lab, 0.4)]));
  setHover(P_PTS.map((p, i) => ({
    w: PW(S.centered ? P_CEN[i] : p),
    html: () => `<b>point ${i + 1}</b><br>x = (${p})${S.centered ? `<br>x̃ = (${P_CEN[i].map(f2)})` : ''}${S.v ? `<br>z = x̃·v = ${f2(zOf(P_CEN[i], S.v))}` : ''}`,
  })));
}
function pfront() { for (const d of S.pdots || []) { scene.remove(d.dot, d.lab); scene.add(d.dot, d.lab); } }
async function pcaCenteredBase() {
  resetState();
  S.centered = true;
  await pcaPlot(true);
  await pcaTable();
  await pcaCenteredCol(false);
  const cross = tex('\\times', PW([0, 0]), { size: 30, color: C.red });
  scene.add(cross);
}
// projections of all points onto v: feet + dashed perpendiculars
function projObjs(v) {
  const objs = [];
  P_CEN.forEach((p) => {
    const z = zOf(p, v), foot = [z * v[0], z * v[1]];
    objs.push(dline(PW(p), PW(foot), C.grey, 1.5));
    objs.push(new Dot({ point: PW(foot), radius: 0.07, color: C.yellow }));
  });
  return objs;
}
// variance budget bars (captured vs remaining), drawn at the bottom-right
function budgetBars(cap) {
  const x0 = 1.55, y0 = -3.55, sc = 0.55, w = 0.6;
  const rem = TOTAL - cap;
  const b1 = new Rectangle({ width: w, height: Math.max(0.01, cap * sc), color: C.teal, fillOpacity: 0.85, strokeWidth: 0 });
  b1.moveTo([x0, y0 + cap * sc / 2, 0]);
  const b2 = new Rectangle({ width: w, height: Math.max(0.01, rem * sc), color: C.purple, fillOpacity: 0.85, strokeWidth: 0 });
  b2.moveTo([x0 + 0.85, y0 + rem * sc / 2, 0]);
  const tot = dline([x0 - 0.45, y0 + TOTAL * sc, 0], [x0 + 1.3, y0 + TOTAL * sc, 0], C.grey, 1.5);
  return [b1, b2, tot];
}
function zColumn(v) {
  return P_CEN.map((p, i) => tex(f2(zOf(p, v)), [PCOL.z, PT_Y(i), 0], { size: 26, color: C.yellow }));
}

// ---- interactive state for the "rotate v" step and the PCA playground
function rotRedraw() {
  const st = S.rot;
  const v = unit(st.ang);
  S.v = v;
  if (st.objs) scene.remove(...st.objs);
  const cap = capVar(v);
  st.objs = [dirLine(v, C.teal, 3), ...projObjs(v), ...budgetBars(cap)];
  scene.add(...st.objs);
  pfront();
  scene.render();
  const deg = ((st.ang * 180) / Math.PI);
  live(`<div class="lv-big">$\\mathbf{v} = (${f2(v[0])},\\ ${f2(v[1])})$ <span class="lv-dim">(${deg.toFixed(1)}°)</span></div>
    <div>variance captured $= \\tfrac{1}{6}\\sum z_i^2 =$ <b style="color:${C.teal}">${f3(cap)}</b></div>
    <div>remaining $=$ total $-$ captured $=$ <b style="color:${C.purple}">${f3(TOTAL - cap)}</b></div>
    <div class="lv-dim">total $= \\mathrm{Var}(x_1) + \\mathrm{Var}(x_2) = ${f3(VAR1)} + ${f3(VAR2)} = ${f3(TOTAL)}$ (never changes)</div>`,
  { left: '59%', top: '52%', width: '40%' });
}

const PCA_SECTIONS = [
  {
    id: 'pca-center', name: 'Centering', group: 'PCA',
    steps: [
      {
        cap: 'Six observations, two features $x_1, x_2$.',
        sub: 'PCA looks for new directions in this feature space. Hover a point to see its row.',
        run: async () => { resetState(); S.centered = false; await pcaPlot(false); await pcaTable(); },
      },
      {
        cap: 'Step 1 of PCA: compute the mean of each feature.',
        sub: 'Each value flies in from the $x_1$ or $x_2$ column of the table.',
        run: async () => {
          let y = 0.2;
          S.meanRes = [];
          for (const ax of ['x', 'y']) {
            const k = ax === 'x' ? 0 : 1;
            const pieces = [{ t: `\\bar{x}_${k + 1}`, c: C.red }, '=', '\\tfrac{1}{6}\\big('];
            P_PTS.forEach((p, i) => { if (i) pieces.push('+'); pieces.push({ t: String(p[k]), k: 'n' + i }); });
            pieces.push('\\big)', '=', { t: f2(P_MEAN[k]), k: 'v', c: C.red });
            const r = keep(await row(pieces, 1.4, y, { size: 28, gap: 0.06 }));
            const slots = P_PTS.map((_, i) => r.byKey('n' + i));
            await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
            await fly(P_PTS.map((_, i) => [S.ptab[i].byKey(ax), slots[i]]), 0.8);
            await play(write(r.byKey('v'), 0.4));
            S.meanRes.push(r.byKey('v'));
            y -= 0.7;
          }
          // the mean becomes a point on the plot
          const cross = tex('\\times', PW(P_MEAN), { size: 34, color: C.red });
          const lab = await row(['\\bar{\\mathbf{x}}=(', { t: f2(P_MEAN[0]), k: 'a' }, ',', { t: f2(P_MEAN[1]), k: 'b' }, ')'], PX(P_MEAN[0]) + 0.25, PY(P_MEAN[1]) - 0.35, { size: 22, color: C.red, gap: 0.04 });
          keep(lab);
          await play(fadeIn(cross, 0.4), lab.filter((m) => !['a', 'b'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
          await fly([[S.meanRes[0], lab.byKey('a')], [S.meanRes[1], lab.byKey('b')]], 0.8);
          S.cross = cross; S.crossLab = lab;
        },
      },
      {
        cap: 'Step 2: <b>center</b> the data: subtract the mean from every row.',
        sub: 'Worked example for point 1, then every row. The cloud slides so its mean sits at the origin.',
        ans: 'Centered data: every feature now has mean 0',
        run: async () => {
          await clearWork();
          const r = keep(await row(['(', { t: '1', k: 'a' }, '-', { t: f2(P_MEAN[0]), k: 'm1' }, ',\\;', { t: '2', k: 'b' }, '-', { t: f2(P_MEAN[1]), k: 'm2' }, ')', '=', { t: `(${f2(P_CEN[0][0])},\\ ${f2(P_CEN[0][1])})`, k: 'v', c: C.yellow }], 1.4, 0.2, { size: 28, gap: 0.06 }));
          const tag = keep(await texL('\\text{point 1:}', 1.4, 0.8, { size: 24, color: C.grey }));
          const slots = ['a', 'm1', 'b', 'm2'].map((k) => r.byKey(k));
          await play(fadeIn(tag[0], 0.3), r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly([[S.ptab[0].byKey('x'), slots[0]], [S.ptab[0].byKey('y'), slots[2]], [S.crossLab.byKey('a'), slots[1]], [S.crossLab.byKey('b'), slots[3]]], 0.8);
          await play(write(r.byKey('v'), 0.4));
          await pcaCenteredCol(false);
          scene.remove(S.pcenHdr, ...S.pcen.flat());
          await fly([[r.byKey('v'), S.pcen[0][1]]], 0.6, [fadeIn(S.pcenHdr, 0.4)]);
          scene.add(...S.pcen[0]);
          for (let i = 1; i < P_N; i++) await play(S.pcen[i].map((m) => fadeIn(m, 0.25)));
          // slide the cloud and the mean to the origin
          S.centered = true;
          await play(S.pdots.flatMap((d, i) => [moveTo(d.dot, PW(P_CEN[i]), 1.1), moveTo(d.lab, [PX(P_CEN[i][0]) + 0.2, PY(P_CEN[i][1]) + 0.2, 0], 1.1)]),
            moveTo(S.cross, PW([0, 0]), 1.1), S.crossLab.map((m) => fadeOut(m, 0.5)));
          setHover(P_PTS.map((p, i) => ({ w: PW(P_CEN[i]), html: () => `<b>point ${i + 1}</b><br>x = (${p})<br>x̃ = (${P_CEN[i].map(f2)})` })));
        },
      },
    ],
  },
  {
    id: 'pca-variance', name: 'Variance & PC1', group: 'PCA',
    steps: [
      {
        cap: 'Pick a unit direction $\\mathbf{v}$ and project every point onto it.',
        sub: 'The projection $z = \\tilde{\\mathbf{x}} \\cdot \\mathbf{v}$ is the point’s coordinate along $\\mathbf{v}$. Start with $\\mathbf{v} = (1, 0)$, the $x_1$ axis.',
        run: async () => {
          await pcaCenteredBase();
          const v = [1, 0];
          S.v = v;
          const vr = keep(await row(['\\mathbf{v}=(', { t: '1', k: 'a' }, ',', { t: '0', k: 'b' }, ')'], 1.4, 0.15, { size: 28, color: C.teal, gap: 0.04 }));
          const ln = dirLine(v); keep(ln);
          await play(create(ln, 0.7), vr.map((m) => fadeIn(m, 0.4)));
          pfront();
          // worked example: point 1
          const p = P_CEN[0];
          const r = keep(await row([{ t: 'z_1', c: C.yellow }, '=', { t: sgn(p[0]), k: 'x' }, '\\cdot', { t: '1', k: 'a' }, '+', { t: sgn(p[1]), k: 'y' }, '\\cdot', { t: '0', k: 'b' }, '=', { t: f2(zOf(p, v)), k: 'v', c: C.yellow }], 1.4, -0.55, { size: 28, gap: 0.06 }));
          const slots = ['x', 'a', 'y', 'b'].map((k) => r.byKey(k));
          await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly([[S.pcen[0].byKey('x'), slots[0]], [vr.byKey('a'), slots[1]], [S.pcen[0].byKey('y'), slots[2]], [vr.byKey('b'), slots[3]]], 0.8);
          await play(write(r.byKey('v'), 0.4));
          // all projections + z column
          const pj = projObjs(v); keep(pj);
          const zh = tex('z', [PCOL.z, 3.68, 0], { size: 26, color: C.yellow });
          const zc = zColumn(v); keep(zh, zc); S.zc = zc;
          await play(pj.map((m) => create(m, 0.6)), fadeIn(zh, 0.4));
          pfront();
          await fly([[r.byKey('v'), zc[0]]], 0.5);
          await play(zc.slice(1).map((m) => fadeIn(m, 0.5)));
          // variance of z
          const pieces = [{ t: '\\mathrm{Var}(z)', c: C.teal }, '=', '\\tfrac{1}{6}\\big('];
          P_CEN.forEach((q, i) => { if (i) pieces.push('+'); pieces.push({ t: `${sgn(zOf(q, v))}^2`, k: 'z' + i }); });
          pieces.push('\\big)', '=', { t: f3(capVar(v)), k: 'v', c: C.teal });
          const rv = keep(await row(pieces, 1.4, -1.35, { size: 26, gap: 0.05, maxW: 5.5 }));
          const zs = P_CEN.map((_, i) => rv.byKey('z' + i));
          await play(rv.filter((m) => !zs.includes(m) && m !== rv.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly(zc.map((m, i) => [m, zs[i]]), 0.8);
          await play(write(rv.byKey('v'), 0.4));
          const note = keep(await texL('= \\mathrm{Var}(x_1):\\ \\text{along } x_1 \\text{ we keep only feature 1}', 1.4, -2.05, { size: 24, color: C.grey, maxW: 5.5 }));
          await play(write(note[0], 0.6));
        },
      },
      {
        cap: 'Try another direction: $\\mathbf{v} = (0.8, 0.6)$.',
        sub: 'Same recipe. The total variance (dashed line) is fixed; the direction only decides how much of it is <span style="color:#5CD0B3">captured</span> and how much is <span style="color:#9A72AC">left over</span>.',
        run: async () => {
          await clearWork();
          const v = [0.8, 0.6];
          S.v = v;
          const vr = keep(await row(['\\mathbf{v}=(', { t: '0.8', k: 'a' }, ',', { t: '0.6', k: 'b' }, ')'], 1.4, 0.15, { size: 28, color: C.teal, gap: 0.04 }));
          const ln = dirLine(v); keep(ln);
          await play(create(ln, 0.7), vr.map((m) => fadeIn(m, 0.4)));
          pfront();
          const p = P_CEN[0];
          const r = keep(await row([{ t: 'z_1', c: C.yellow }, '=', { t: sgn(p[0]), k: 'x' }, '\\cdot', { t: '0.8', k: 'a' }, '+', { t: sgn(p[1]), k: 'y' }, '\\cdot', { t: '0.6', k: 'b' }, '=', { t: f2(zOf(p, v)), k: 'v', c: C.yellow }], 1.4, -0.55, { size: 28, gap: 0.06 }));
          const slots = ['x', 'a', 'y', 'b'].map((k) => r.byKey(k));
          await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly([[S.pcen[0].byKey('x'), slots[0]], [vr.byKey('a'), slots[1]], [S.pcen[0].byKey('y'), slots[2]], [vr.byKey('b'), slots[3]]], 0.8);
          await play(write(r.byKey('v'), 0.4));
          const pj = projObjs(v); keep(pj);
          const zh = tex('z', [PCOL.z, 3.68, 0], { size: 26, color: C.yellow });
          const zc = zColumn(v); keep(zh, zc);
          await play(pj.map((m) => create(m, 0.6)), fadeIn(zh, 0.4));
          pfront();
          await fly([[r.byKey('v'), zc[0]]], 0.5);
          await play(zc.slice(1).map((m) => fadeIn(m, 0.5)));
          const pieces = [{ t: '\\mathrm{Var}(z)', c: C.teal }, '=', '\\tfrac{1}{6}\\big('];
          P_CEN.forEach((q, i) => { if (i) pieces.push('+'); pieces.push({ t: `${sgn(zOf(q, v))}^2`, k: 'z' + i }); });
          pieces.push('\\big)', '=', { t: f3(capVar(v)), k: 'v', c: C.teal });
          const rv = keep(await row(pieces, 1.4, -1.35, { size: 26, gap: 0.05, maxW: 5.5 }));
          const zs = P_CEN.map((_, i) => rv.byKey('z' + i));
          await play(rv.filter((m) => !zs.includes(m) && m !== rv.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly(zc.map((m, i) => [m, zs[i]]), 0.8);
          await play(write(rv.byKey('v'), 0.4));
          // budget
          const tot = keep(await row(['\\text{total} = \\mathrm{Var}(x_1)+\\mathrm{Var}(x_2) =', { t: f3(VAR1) }, '+', { t: f3(VAR2) }, '=', { t: f3(TOTAL), c: C.white }], 1.4, -2.05, { size: 22, color: C.grey, gap: 0.05, maxW: 5.5 }));
          await play(tot.map((m) => fadeIn(m, 0.4)));
          const bars = budgetBars(capVar(v)); keep(bars);
          const bl = keep([tex('\\text{captured } ' + f3(capVar(v)), [3.7, -2.75, 0], { size: 22, color: C.teal }), tex('\\text{remaining } ' + f3(TOTAL - capVar(v)), [3.75, -3.3, 0], { size: 22, color: C.purple })]);
          await play(bars.map((b) => fadeIn(b, 0.6)), bl.map((m) => fadeIn(m, 0.6)));
        },
      },
      {
        cap: '<b>Rotate</b> $\\mathbf{v}$ yourself. PC1 is the direction that captures the most variance.',
        sub: 'Drag the slider. Every number on the right is recomputed live from the same recipe.',
        controls: `<div class="ctl"><label>angle of v <input id="rot-ang" type="range" min="0" max="180" step="0.5" value="36.9"><span id="rot-v"></span></label>
          <button id="rot-pc1">Snap to PC1</button></div>`,
        run: async () => {
          await clearWork();
          S.rot = { ang: Math.atan2(0.6, 0.8), objs: null };
          S.redraw = rotRedraw;
          rotRedraw();
        },
        bind: () => {
          const r = $('rot-ang'), out = $('rot-v');
          const sync = () => { out.textContent = `${(+r.value).toFixed(1)}°`; };
          r.value = ((S.rot.ang * 180) / Math.PI).toFixed(1); sync();
          r.oninput = () => { S.rot.ang = (+r.value * Math.PI) / 180; sync(); rotRedraw(); };
          $('rot-pc1').onclick = () => { S.rot.ang = PC1_ANG; r.value = ((PC1_ANG * 180) / Math.PI).toFixed(1); sync(); rotRedraw(); };
        },
      },
      {
        cap: 'PC1 = $\\mathbf{v}_1$; PC2 = $\\mathbf{v}_2$ must be <b>orthogonal</b> to it.',
        sub: 'With 2 features there are at most 2 PCs. Their captured variances add back up to the total.',
        ans: 'Q2(d): if every feature has variance 1, PC1 + PC2 capture $1 \\times 2 = 2$ in total',
        run: async () => {
          if (S.rot && S.rot.objs) scene.remove(...S.rot.objs);
          S.rot = null; S.redraw = null; live(null);
          await clearWork();
          const v1 = unit(PC1_ANG), v2 = [-v1[1], v1[0]];
          S.v = v1;
          const l1 = dirLine(v1, C.teal, 3), l2 = dirLine(v2, C.pink, 3);
          keep(l1, l2);
          const r1 = keep(await row([{ t: '\\mathbf{v}_1', c: C.teal }, '=(', { t: f2(v1[0]), k: 'a', c: C.teal }, ',', { t: f2(v1[1]), k: 'b', c: C.teal }, ')'], 1.4, 0.15, { size: 28, gap: 0.04 }));
          const r2 = keep(await row([{ t: '\\mathbf{v}_2', c: C.pink }, '=(', { t: f2(v2[0]), k: 'a', c: C.pink }, ',', { t: f2(v2[1]), k: 'b', c: C.pink }, ')'], 4.2, 0.15, { size: 28, gap: 0.04 }));
          await play(create(l1, 0.6), r1.map((m) => fadeIn(m, 0.4)));
          await play(create(l2, 0.6), r2.map((m) => fadeIn(m, 0.4)));
          pfront();
          const dp = keep(await row(['\\mathbf{v}_1\\cdot\\mathbf{v}_2 =', { t: f2(v1[0]), k: 'a' }, '\\cdot', { t: sgn(v2[0]), k: 'c' }, '+', { t: f2(v1[1]), k: 'b' }, '\\cdot', { t: f2(v2[1]), k: 'd' }, '=', { t: '0', k: 'v', c: C.yellow }], 1.4, -0.55, { size: 28, gap: 0.06 }));
          const slots = ['a', 'c', 'b', 'd'].map((k) => dp.byKey(k));
          await play(dp.filter((m) => !slots.includes(m) && m !== dp.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly([[r1.byKey('a'), slots[0]], [r2.byKey('a'), slots[1]], [r1.byKey('b'), slots[2]], [r2.byKey('b'), slots[3]]], 0.8);
          await play(write(dp.byKey('v'), 0.4));
          const c1 = capVar(v1), c2 = capVar(v2);
          const vv = keep(await row([{ t: f3(c1), k: 'a', c: C.teal }, '+', { t: f3(c2), k: 'b', c: C.pink }, '=', { t: f3(c1 + c2), k: 's' }, '=', { t: '\\text{total variance}', c: C.grey }], 1.4, -1.35, { size: 28, gap: 0.08 }));
          const lab = keep([tex('\\text{captured by PC1}', [2.0, -1.85, 0], { size: 18, color: C.teal }), tex('\\text{captured by PC2}', [3.6, -1.85, 0], { size: 18, color: C.pink })]);
          await play(vv.map((m) => write(m, 0.5)), lab.map((m) => fadeIn(m, 0.5)));
          const b1 = new Rectangle({ width: 0.6, height: c1 * 0.55, color: C.teal, fillOpacity: 0.85, strokeWidth: 0 }); b1.moveTo([1.55, -3.55 + (c1 * 0.55) / 2, 0]);
          const b2 = new Rectangle({ width: 0.6, height: Math.max(0.02, c2 * 0.55), color: C.pink, fillOpacity: 0.85, strokeWidth: 0 }); b2.moveTo([2.4, -3.55 + (c2 * 0.55) / 2, 0]);
          keep(b1, b2);
          await play(fadeIn(b1, 0.5), fadeIn(b2, 0.5));
        },
      },
    ],
  },
  {
    id: 'pca-scree', name: 'Scree plot', group: 'PCA',
    steps: [
      {
        cap: '<b>Variance ratio</b> = variance captured by a PC ÷ total variance.',
        sub: 'For our 2-feature example, the two captured variances become the two bars of a scree plot.',
        run: async () => {
          resetState();
          const c1 = capVar(unit(PC1_ANG)), c2 = TOTAL - c1;
          const fr = [];
          for (const [k, c, col] of [[1, c1, C.teal], [2, c2, C.pink]]) {
            fr.push(await row([{ t: `\\text{PC${k}:}` }, { t: `\\dfrac{${f3(c)}}{${f3(TOTAL)}}`, c: col }, '=', { t: f3(c / TOTAL), k: 'v', c: col }], -6.2, 2.4 - (k - 1) * 1.4, { size: 34, gap: 0.12 }));
          }
          keep(fr.flat());
          await play(fr.flat().filter((m) => m._key !== 'v').map((m) => write(m, 0.6)));
          await play(fr.map((r) => write(r.byKey('v'), 0.4)));
          // scree axes on the right
          const ox = 1.3, oy = -2.6, sx = 1.6, sy = 5.2;
          const ax = keep([line([ox, oy, 0], [ox + 3.8, oy, 0], C.white, 2), line([ox, oy, 0], [ox, oy + 5.6, 0], C.white, 2),
            tex('\\text{variance ratio}', [ox, oy + 5.9, 0], { size: 20, color: C.grey }),
            tex('1', [ox - 0.2, oy + sy, 0], { size: 18 }), tex('0', [ox - 0.2, oy, 0], { size: 18 })]);
          await play(ax.map((m) => create(m, 0.5)));
          const bars = [], pcl = [];
          [[c1, C.teal], [c2, C.pink]].forEach(([c, col], i) => {
            const h = Math.max(0.03, (c / TOTAL) * sy);
            const b = new Rectangle({ width: 0.9, height: h, color: col, fillOpacity: 0.85, strokeWidth: 0 });
            b.moveTo([ox + 0.9 + i * sx, oy + h / 2, 0]);
            bars.push(b);
            pcl.push(tex(`\\text{PC${i + 1}}`, [ox + 0.9 + i * sx, oy - 0.3, 0], { size: 20 }));
          });
          keep(bars, pcl);
          await play(bars.map((b) => fadeIn(b, 0.6)), pcl.map((m) => fadeIn(m, 0.4)));
          const lbl = [0, 1].map((i) => tex(f3([c1, c2][i] / TOTAL), [ox + 0.9 + i * sx, oy + Math.max(0.03, ([c1, c2][i] / TOTAL) * sy) + 0.3, 0], { size: 24, color: [C.teal, C.pink][i] }));
          keep(lbl);
          await fly(fr.map((r, i) => [r.byKey('v'), lbl[i]]), 0.8);
        },
      },
      {
        cap: 'James’ 7-feature dataset (Q1b): find the <b>elbow</b>.',
        sub: 'Values read off the handout’s scree plot (approx.). After PC3 each extra PC adds little, so keep 3.',
        ans: '(b) 3 PCs · (c) True, False, False',
        run: async () => {
          await clearWork();
          const vals = [0.465, 0.308, 0.083, 0.065, 0.034, 0.024, 0.021];
          const ox = -5.6, oy = -2.9, sx = 1.05, sy = 11;
          const ax = keep([line([ox, oy, 0], [ox + 7.6, oy, 0], C.white, 2), line([ox, oy, 0], [ox, oy + 5.7, 0], C.white, 2),
            tex('\\text{variance ratio}', [ox + 0.4, oy + 6.0, 0], { size: 20, color: C.grey }), tex('\\text{PC } i', [ox + 7.9, oy, 0], { size: 20, color: C.grey })]);
          for (const t of [0.1, 0.2, 0.3, 0.4, 0.5]) ax.push(keep(tex(String(t), [ox - 0.3, oy + t * sy, 0], { size: 16, color: C.grey }))[0], keep(line([ox - 0.06, oy + t * sy, 0], [ox + 0.06, oy + t * sy, 0], C.white, 2))[0]);
          await play(ax.map((m) => create(m, 0.5)));
          const P = vals.map((v, i) => [ox + 0.7 + i * sx, oy + v * sy, 0]);
          const dots = P.map((p) => new Dot({ point: p, radius: 0.09, color: C.blue }));
          const segs = P.slice(1).map((p, i) => line(P[i], p, C.blue, 3));
          const xl = P.map((p, i) => tex(String(i + 1), [p[0], oy - 0.3, 0], { size: 18 }));
          const vl = P.map((p, i) => tex(vals[i].toFixed(3).replace(/^0/, ''), [p[0] + (i < 2 ? 0.45 : 0), p[1] + 0.3, 0], { size: 16, color: C.grey }));
          keep(dots, segs, xl, vl);
          await play(dots.map((d) => fadeIn(d, 0.4)), xl.map((m) => fadeIn(m, 0.4)));
          await play(segs.map((s) => create(s, 0.8)), vl.map((m) => fadeIn(m, 0.6)));
          const ring = new Circle({ center: P[2], radius: 0.3, color: C.yellow, fillOpacity: 0, strokeWidth: 3 });
          const lab = tex('\\text{elbow} \\Rightarrow k = 3', [P[2][0] + 1.6, P[2][1] + 0.9, 0], { size: 28, color: C.yellow });
          keep(ring, lab);
          await play(create(ring, 0.6), write(lab, 0.6));
          const notes = keep([
            await texL('\\text{rank} \\ge \\#\\text{PCs with nonzero variance ratio} = 7 \\;\\Rightarrow\\; \\text{“rank} < 3\\text{” is false}', -1.2, 2.55, { size: 20, color: C.grey, maxW: 8 }),
            await texL('\\#\\text{PCs} \\le \\#\\text{features} = 7 \\;\\Rightarrow\\; \\text{“8 PCs” is false}', -1.2, 2.0, { size: 20, color: C.grey, maxW: 8 }),
          ]);
          await play(notes.map((m) => write(m, 0.7)));
        },
      },
    ],
  },
  {
    id: 'pca-q1', name: 'Q1: latent feature', group: 'PCA',
    steps: [
      {
        cap: 'Q1: James’ $4 \\times 3$ data matrix $X$ and the matrix of principal components.',
        sub: 'Each <b>column</b> of the PC matrix is one principal component (a unit vector of feature weights).',
        run: async () => {
          resetState();
          const X1 = [[7.39, -3.59, -0.78], [-5.32, -8.37, 0.9], [-0.61, 1.75, -0.62], [-1.46, 10.21, 0.5]];
          const V = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
          S.q1 = { X1, V, cells: [], vcells: [] };
          const cx = [-5.4, -4.0, -2.6], ry = (i) => 1.9 - i * 0.75;
          const hdr = keep([tex('X', [-6.5, 2.75, 0], { size: 36 }), ...['f_1', 'f_2', 'f_3'].map((t, j) => tex(t, [cx[j], 2.75, 0], { size: 24, color: C.grey }))]);
          await play(hdr.map((m) => fadeIn(m, 0.4)));
          for (let i = 0; i < 4; i++) {
            const rr = X1[i].map((v, j) => tex(f2(v), [cx[j], ry(i), 0], { size: 28 }));
            S.q1.cells.push(rr); keep(rr);
          }
          await play(S.q1.cells.flat().map((m) => fadeIn(m, 0.4)));
          const vx = [1.6, 2.6, 3.6], vy = (i) => 1.9 - i * 0.75;
          const vh = keep([tex('V', [0.7, 1.15, 0], { size: 36 }), ...['\\mathbf{v}_1', '\\mathbf{v}_2', '\\mathbf{v}_3'].map((t, j) => tex(t, [vx[j], 2.75, 0], { size: 26, color: j === 0 ? C.teal : C.grey }))]);
          for (let i = 0; i < 3; i++) { const rr = V[i].map((v, j) => tex(String(v), [vx[j], vy(i), 0], { size: 28, color: j === 0 ? C.teal : C.white })); S.q1.vcells.push(rr); keep(rr); }
          const box = new Rectangle({ width: 0.75, height: 2.3, color: C.teal, fillOpacity: 0, strokeWidth: 2 }); box.moveTo([vx[0], vy(1), 0]); keep(box);
          await play(vh.map((m) => fadeIn(m, 0.4)), S.q1.vcells.flat().map((m) => fadeIn(m, 0.4)));
          await play(create(box, 0.6));
          const note = keep(await texL('\\mathbf{v}_1 = (0, 1, 0):\\ \\text{PC1 puts all its weight on feature 2}', -6.7, -1.4, { size: 26, color: C.teal }));
          await play(write(note[0], 0.7));
        },
      },
      {
        cap: 'The first latent feature: $z = X\\mathbf{v}_1$, one dot product per row.',
        sub: 'Row values come from $X$, weights from $\\mathbf{v}_1$. Latent features are projections of the data onto the PCs.',
        ans: '(a) $X\\mathbf{v}_1 = [-3.59,\\ -8.37,\\ 1.75,\\ 10.21]^T$',
        run: async () => {
          await play(S.work.filter((m) => m.getLatex && /PC1 puts/.test(m.getLatex())).map((m) => fadeOut(m, 0.3)));
          const { X1, V } = S.q1;
          const zx = 5.4;
          const zh = keep(tex('X\\mathbf{v}_1', [zx, 2.75, 0], { size: 26, color: C.yellow }));
          await play(fadeIn(zh[0], 0.4));
          const zcells = [];
          for (let i = 0; i < 4; i++) {
            const pieces = [];
            for (let j = 0; j < 3; j++) { if (j) pieces.push('+'); pieces.push({ t: sgn(X1[i][j]), k: 'x' + j }, '\\cdot', { t: String(V[j][0]), k: 'v' + j, c: C.teal }); }
            const z = X1[i].reduce((s, v, j) => s + v * V[j][0], 0);
            pieces.push('=', { t: f2(z), k: 'z', c: C.yellow });
            const r = keep(await row(pieces, -6.7, -1.0 - i * 0.62, { size: 26, gap: 0.05 }));
            const slots = [0, 1, 2].flatMap((j) => [r.byKey('x' + j), r.byKey('v' + j)]);
            await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('z')).map((m) => fadeIn(m, i ? 0.2 : 0.3)));
            await fly([0, 1, 2].flatMap((j) => [[S.q1.cells[i][j], r.byKey('x' + j)], [S.q1.vcells[j][0], r.byKey('v' + j)]]), i ? 0.5 : 0.8);
            await play(write(r.byKey('z'), 0.3));
            const zc = tex(f2(z), [zx, 1.9 - i * 0.75, 0], { size: 28, color: C.yellow });
            keep(zc); zcells.push(zc);
            await fly([[r.byKey('z'), zc]], 0.5);
          }
        },
      },
    ],
  },
  {
    id: 'pca-playground', name: 'PCA playground', group: 'PCA',
    steps: [{
      cap: 'Drag the points. PC1 and PC2 update live; rotate $\\mathbf{v}$ to compare any direction with PC1.',
      sub: 'Everything is computed from the centered data with $\\tfrac1n$ variance, as in the course notes.',
      controls: `<div class="ctl"><label>angle of v <input id="pp-ang" type="range" min="0" max="180" step="0.5" value="20"><span id="pp-v"></span></label>
        <button id="pp-pc1">Snap v to PC1</button><button id="pp-reset">Reset points</button></div>`,
      run: async () => {
        resetState();
        const ax = pcaAxes(); scene.add(...ax);
        S.pp = { pts: P_PTS.map((p) => [...p]), ang: (20 * Math.PI) / 180, objs: null };
        S.pdots = S.pp.pts.map((p, i) => ({ dot: new Dot({ point: PW(p), radius: 0.11, color: C.blue }), lab: tex(String(i + 1), [PX(p[0]) + 0.2, PY(p[1]) + 0.2, 0], { size: 18, color: C.blue }) }));
        scene.add(...S.pdots.flatMap((d) => [d.dot, d.lab]));
        S.redraw = ppRedraw;
        S.draggables = S.pp.pts.map((_, i) => ({
          w: () => PW(S.pp.pts[i]),
          move: (wx, wy) => { S.pp.pts[i] = [Math.min(PHI, Math.max(PLO, (wx + 6.54) / 0.68 + PLO)), Math.min(PHI, Math.max(PLO, (wy + 3.64) / 0.68 + PLO))].map((v) => Math.round(v * 4) / 4); ppRedraw(); },
        }));
        ppRedraw();
      },
      bind: () => {
        const r = $('pp-ang'), out = $('pp-v');
        const sync = () => { out.textContent = `${(+r.value).toFixed(1)}°`; };
        r.value = ((S.pp.ang * 180) / Math.PI).toFixed(1); sync();
        r.oninput = () => { S.pp.ang = (+r.value * Math.PI) / 180; sync(); ppRedraw(); };
        $('pp-pc1').onclick = () => { S.pp.ang = ppStats().a1; if (S.pp.ang < 0) S.pp.ang += Math.PI; r.value = ((S.pp.ang * 180) / Math.PI).toFixed(1); sync(); ppRedraw(); };
        $('pp-reset').onclick = () => { S.pp.pts = P_PTS.map((p) => [...p]); ppRedraw(); };
      },
    }],
  },
];
function ppStats() {
  const pts = S.pp.pts, n = pts.length;
  const m = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  const cen = pts.map((p) => [p[0] - m[0], p[1] - m[1]]);
  const v1 = varOf(cen.map((p) => p[0])), v2 = varOf(cen.map((p) => p[1]));
  const cov = cen.reduce((s, p) => s + p[0] * p[1], 0) / n;
  const a1 = 0.5 * Math.atan2(2 * cov, v1 - v2);
  return { m, cen, v1, v2, cov, a1, total: v1 + v2 };
}
function ppRedraw() {
  const st = S.pp, k = ppStats();
  S.pdots.forEach((d, i) => { d.dot.moveTo(PW(st.pts[i])); d.lab.moveTo([PX(st.pts[i][0]) + 0.2, PY(st.pts[i][1]) + 0.2, 0]); });
  if (st.objs) scene.remove(...st.objs);
  const u1 = unit(k.a1), u2 = [-u1[1], u1[0]], v = unit(st.ang);
  const c1 = capVar(u1, k.cen), c2 = capVar(u2, k.cen), cv = capVar(v, k.cen);
  const arrow = (u, col, len) => line(PW(k.m), PW([k.m[0] + u[0] * len, k.m[1] + u[1] * len]), col, 5);
  const len = (c) => 2.6 * Math.sqrt(c / Math.max(k.total, 1e-6)) + 0.25;
  st.objs = [dirLine(v, C.yellow, 2, k.m), arrow(u1, C.teal, len(c1)), arrow(u2, C.pink, len(c2))];
  k.cen.forEach((p, i) => { const z = zOf(p, v); const foot = [k.m[0] + z * v[0], k.m[1] + z * v[1]]; st.objs.push(dline(PW(st.pts[i]), PW(foot), C.grey, 1.2), new Dot({ point: PW(foot), radius: 0.06, color: C.yellow })); });
  st.objs.push(tex('\\times', PW(k.m), { size: 30, color: C.red }));
  // bars: captured by v vs PC1 vs PC2
  const x0 = 1.6, y0 = -3.5, sc = Math.min(0.55, 5 / Math.max(k.total, 1e-6));
  [[cv, C.yellow], [c1, C.teal], [c2, C.pink]].forEach(([c, col], i) => {
    const b = new Rectangle({ width: 0.55, height: Math.max(0.02, c * sc), color: col, fillOpacity: 0.85, strokeWidth: 0 });
    b.moveTo([x0 + i * 0.8, y0 + (c * sc) / 2, 0]); st.objs.push(b);
  });
  st.objs.push(dline([x0 - 0.4, y0 + k.total * sc, 0], [x0 + 2.0, y0 + k.total * sc, 0], C.grey, 1.5));
  scene.add(...st.objs);
  pfront();
  scene.render();
  live(`<div class="lv-h">from the data</div>
    <div>$\\bar{\\mathbf{x}} = (${f2(k.m[0])},\\ ${f2(k.m[1])})$ <span class="lv-dim">red ×</span></div>
    <div>$\\mathrm{Var}(x_1) = ${f3(k.v1)}$, $\\mathrm{Var}(x_2) = ${f3(k.v2)}$</div>
    <div>total $= ${f3(k.total)}$ <span class="lv-dim">(dashed line)</span></div>
    <div class="lv-h">variance captured</div>
    <div><b style="color:${C.yellow}">by v</b> $(${f2(v[0])}, ${f2(v[1])})$: ${f3(cv)} <span class="lv-dim">· ratio ${f3(cv / k.total)}</span></div>
    <div><b style="color:${C.teal}">by PC1</b> $(${f2(u1[0])}, ${f2(u1[1])})$: ${f3(c1)} <span class="lv-dim">· ratio ${f3(c1 / k.total)}</span></div>
    <div><b style="color:${C.pink}">by PC2</b> $(${f2(u2[0])}, ${f2(u2[1])})$: ${f3(c2)} <span class="lv-dim">· ratio ${f3(c2 / k.total)}</span></div>
    <div class="lv-dim">bars below: v · PC1 · PC2</div>`, { left: '59%', top: '3%', width: '40%' });
}
SECTIONS.splice(SECTIONS.findIndex((s) => s.id === 'playground') + 1, 0, HIER_PLAY);
SECTIONS.forEach((s) => { if (!s.group) s.group = 'Clustering'; });
const kp = SECTIONS.find((s) => s.id === 'playground'); if (kp) kp.name = 'K-Means playground';
SECTIONS.push(...PCA_SECTIONS);
