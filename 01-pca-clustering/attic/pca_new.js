// ════════ PCA: projection animation, flattening, squares, HUD labels ════════
const ORIGIN_W = () => PW([0, 0]);
// Rotate a mobject about a world point (animated arc; applied directly in FAST mode)
const rotAbout = (m, ang, about, s = 1.2) => (FAST ? (m.rotate(ang, { aboutPoint: about }), null) : new Rotate(m, { angle: ang, aboutPoint: about, duration: T(s) }));

// HTML labels pinned to canvas coordinates (cheap to update every frame, unlike TeX)
const hudEl = document.getElementById('hud');
function hud(items) {
  if (!hudEl) return;
  hudEl.innerHTML = (items || []).map((it) => {
    const left = ((it.x + 7) / 14) * 100, top = ((4 - it.y) / 8) * 100;
    const tx = it.align === 'r' ? '-100%' : it.align === 'c' ? '-50%' : '0';
    return `<div class="hud-i" style="left:${left}%;top:${top}%;transform:translate(${tx},-50%);${it.color ? `color:${it.color};` : ''}${it.size ? `font-size:${it.size}px;` : ''}">${it.html}</div>`;
  }).join('');
  try { renderMathInElement(hudEl, KOPTS); } catch (e) { /* ignore */ }
}

// Slide a yellow copy of every point along its perpendicular onto the line through `origin` with direction v.
// pts/cen are in plane (data) coordinates; returns { feet, perps }.
async function projectAnim(pts, cen, origin, v, s = 1.0) {
  const feet = [], perps = [];
  pts.forEach((p, i) => {
    const z = zOf(cen[i], v), foot = [origin[0] + z * v[0], origin[1] + z * v[1]];
    const d = new Dot({ point: PW(p), radius: 0.075, color: C.yellow });
    feet.push(d);
    perps.push(dline(PW(p), PW(foot), C.grey, 1.5));
  });
  scene.add(...feet);
  await play(perps.map((l) => create(l, s * 0.7)), feet.map((d, i) => {
    const z = zOf(cen[i], v);
    return moveTo(d, PW([origin[0] + z * v[0], origin[1] + z * v[1]]), s);
  }));
  return { feet, perps };
}
// Squares with one side on the (horizontal) axis from 0 to z: positive z above, negative below.
function zSquares(zs, col = C.teal) {
  return zs.map((z) => {
    const a = Math.abs(z) * 0.68;
    const r = new Rectangle({ width: Math.max(0.01, a), height: Math.max(0.01, a), color: col, fillOpacity: 0.1, strokeWidth: 1.5 });
    r.moveTo([PX(z / 2), PY(0) + (z >= 0 ? a / 2 : -a / 2), 0]);
    return r;
  });
}
// z labels under / over the flattened axis, staggered so neighbours never collide
function zLabels(zs) {
  const order = zs.map((z, i) => [z, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(zs.length);
  let lastX = { up: -99, dn: -99 }, lastD = { up: 0, dn: 0 };
  for (const [z, i] of order) {
    const side = z >= 0 ? 'dn' : 'up';
    const x = PX(z);
    const depth = x - lastX[side] < 0.55 ? (lastD[side] === 0 ? 1 : 0) : 0;
    lastX[side] = x; lastD[side] = depth;
    const y = PY(0) + (side === 'dn' ? -0.3 - depth * 0.3 : 0.3 + depth * 0.3);
    out[i] = tex(f2(z), [x, y, 0], { size: 20, color: C.yellow });
  }
  return out;
}
// horizontal stacked bar: [captured | remaining] = total
function stackBar(cap, total, y = -3.0, x0 = 1.45, w = 5.2) {
  const cw = Math.max(0.01, (cap / total) * w), rw = Math.max(0.01, w - cw);
  const a = new Rectangle({ width: cw, height: 0.32, color: C.teal, fillOpacity: 0.85, strokeWidth: 0 }); a.moveTo([x0 + cw / 2, y, 0]);
  const b = new Rectangle({ width: rw, height: 0.32, color: C.purple, fillOpacity: 0.85, strokeWidth: 0 }); b.moveTo([x0 + cw + rw / 2, y, 0]);
  return [a, b];
}
function dimPlane(on) {
  const ax = S.paxes || [];
  if (on) return [ax.map((m) => fadeOut(m, 0.5)), (S.pdots || []).flatMap((d) => [recolor(d.dot, C.dim, 0.5), fadeOut(d.lab, 0.4)])];
  return [ax.map((m) => fadeIn(m, 0.5)), (S.pdots || []).flatMap((d) => [recolor(d.dot, C.blue, 0.5), fadeIn(d.lab, 0.4)])];
}

// One full "project → flatten → squares → variance" beat for direction v (used by the guided steps)
async function varianceBeat(v, vTex, { flatten = true, worked = true } = {}) {
  S.v = v;
  const ang = Math.atan2(v[1], v[0]);
  const vr = keep(await row(['\\mathbf{v}=(', { t: vTex[0], k: 'a' }, ',', { t: vTex[1], k: 'b' }, ')'], 1.4, 0.15, { size: 28, color: C.teal, gap: 0.04 }));
  const ln = dirLine(v); keep(ln);
  await play(create(ln, 0.7), vr.map((m) => fadeIn(m, 0.4)));
  pfront();
  // worked example: point 1
  const p = P_CEN[0];
  let r1 = null;
  if (worked) {
    r1 = keep(await row([{ t: 'z_1', c: C.yellow }, '=', { t: sgn(p[0]), k: 'x' }, '\\cdot', { t: vTex[0], k: 'a' }, '+', { t: sgn(p[1]), k: 'y' }, '\\cdot', { t: vTex[1], k: 'b' }, '=', { t: f2(zOf(p, v)), k: 'v', c: C.yellow }], 1.4, -0.55, { size: 28, gap: 0.06 }));
    const slots = ['x', 'a', 'y', 'b'].map((k) => r1.byKey(k));
    await play(r1.filter((m) => !slots.includes(m) && m !== r1.byKey('v')).map((m) => fadeIn(m, 0.3)));
    await fly([[S.pcen[0].byKey('x'), slots[0]], [vr.byKey('a'), slots[1]], [S.pcen[0].byKey('y'), slots[2]], [vr.byKey('b'), slots[3]]], 0.8);
    await play(write(r1.byKey('v'), 0.4));
  }
  // every point slides onto the line
  const { feet, perps } = await projectAnim(P_CEN, P_CEN, [0, 0], v, 1.1);
  keep(feet, perps);
  pfront(); scene.remove(...feet); scene.add(...feet);
  // turn the line flat so v becomes a number line
  if (flatten && Math.abs(ang) > 1e-6) {
    await play(dimPlane(true), perps.map((l) => fadeOut(l, 0.4)));
    await play([ln, ...feet].map((m) => rotAbout(m, -ang, ORIGIN_W(), 1.4)));
    S.flat = true;
  } else if (Math.abs(ang) < 1e-6) {
    await play(perps.map((l) => fadeOut(l, 0.4)));
  }
  const zs = P_CEN.map((q) => zOf(q, v));
  const zl = zLabels(zs); keep(zl);
  await play(zl.map((m) => write(m, 0.5)));
  // z column fed from the number line
  const zh = tex('z', [PCOL.z, 3.68, 0], { size: 26, color: C.yellow });
  const zc = zColumn(v); keep(zh, zc); S.zc = zc;
  await play(fadeIn(zh, 0.3));
  await fly(zl.map((m, i) => [m, zc[i]]), 0.9);
  // squares: variance is their average area
  const sq = zSquares(zs); keep(sq);
  await play(sq.map((m) => fadeIn(m, 0.7)));
  const pieces = [{ t: '\\mathrm{Var}(z)', c: C.teal }, '=', '\\tfrac{1}{6}\\big('];
  P_CEN.forEach((q, i) => { if (i) pieces.push('+'); pieces.push({ t: `${sgn(zOf(q, v))}^2`, k: 'z' + i }); });
  pieces.push('\\big)', '=', { t: f3(capVar(v)), k: 'v', c: C.teal });
  const rv = keep(await row(pieces, 1.4, -1.35, { size: 26, gap: 0.05, maxW: 5.3 }));
  const zsl = P_CEN.map((_, i) => rv.byKey('z' + i));
  await play(rv.filter((m) => !zsl.includes(m) && m !== rv.byKey('v')).map((m) => fadeIn(m, 0.3)));
  await fly(zc.map((m, i) => [m, zsl[i]]), 0.8);
  await play(write(rv.byKey('v'), 0.4));
  const avg = keep(await texL('\\text{= average area of the squares}', 1.4, -1.95, { size: 22, color: C.teal }));
  await play(write(avg[0], 0.5));
  return { rv, ln, feet };
}

// ---- live direction view: used by the guided "rotate" step and by the playground
// st: { pts (plane coords), ang, drag (bool), sq, pcs, objs }
function liveStats(pts) {
  const n = pts.length;
  const m = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  const cen = pts.map((p) => [p[0] - m[0], p[1] - m[1]]);
  const v1 = varOf(cen.map((p) => p[0])), v2 = varOf(cen.map((p) => p[1]));
  const cov = cen.reduce((s, p) => s + p[0] * p[1], 0) / n;
  let a1 = 0.5 * Math.atan2(2 * cov, v1 - v2);
  if (a1 < 0) a1 += Math.PI;
  return { m, cen, v1, v2, a1, total: v1 + v2 };
}
const normAng = (a) => { a %= Math.PI; return a < 0 ? a + Math.PI : a; };
const angGap = (a, b) => { const d = Math.abs(normAng(a) - normAng(b)); return Math.min(d, Math.PI - d); };
function liveRedraw() {
  const st = S.lv; if (!st) return;
  const k = liveStats(st.pts);
  const v = unit(st.ang);
  const atPC1 = angGap(st.ang, k.a1) < 0.6 * Math.PI / 180;
  if (st.objs) scene.remove(...st.objs);
  const objs = [];
  if (st.sq) {
    // squares drawn along v from the mean (rotated rectangles)
    k.cen.forEach((c) => {
      const z = zOf(c, v), a = Math.abs(z) * 0.68, sideN = z >= 0 ? 1 : -1;
      const mid = [k.m[0] + v[0] * z / 2 - v[1] * sideN * Math.abs(z) / 2, k.m[1] + v[1] * z / 2 + v[0] * sideN * Math.abs(z) / 2];
      const r = new Rectangle({ width: Math.max(0.01, a), height: Math.max(0.01, a), color: C.teal, fillOpacity: 0.08, strokeWidth: 1.2 });
      r.rotate(st.ang); r.moveTo(PW(mid)); objs.push(r);
    });
  }
  if (st.pcs) {
    objs.push(dashedDir(unit(k.a1), k.m, C.yellow), dashedDir(unit(k.a1 + Math.PI / 2), k.m, C.pink));
  }
  objs.push(dirLine(v, atPC1 ? C.yellow : C.teal, atPC1 ? 4 : 3, k.m));
  k.cen.forEach((c, i) => {
    const z = zOf(c, v), foot = [k.m[0] + z * v[0], k.m[1] + z * v[1]];
    objs.push(dline(PW(st.pts[i]), PW(foot), C.grey, 1), new Dot({ point: PW(foot), radius: 0.06, color: C.yellow }));
  });
  objs.push(tex('\\times', PW(k.m), { size: 30, color: C.red }));
  // handle on the v line
  const R = 3.3, hp = [k.m[0] + v[0] * R, k.m[1] + v[1] * R];
  const handle = new Circle({ center: PW(hp), radius: 0.16, color: C.white, fillOpacity: 0.15, strokeWidth: 2.5 });
  objs.push(handle);
  st.handleAt = hp;
  // right side: number line of z values + stacked bar
  const nlY = 2.55, nx = (z) => 4.1 + z * 0.45;
  objs.push(line([nx(-5.5), nlY, 0], [nx(5.5), nlY, 0], C.white, 1.5));
  for (let t = -5; t <= 5; t++) objs.push(line([nx(t), nlY - 0.06, 0], [nx(t), nlY + 0.06, 0], C.white, 1.5));
  const zs = k.cen.map((c) => zOf(c, v));
  zs.forEach((z) => objs.push(new Dot({ point: [nx(z), nlY, 0], radius: 0.08, color: C.yellow })));
  if (st.sq) zs.forEach((z) => { const a = Math.abs(z) * 0.45; const r = new Rectangle({ width: Math.max(0.01, a), height: Math.max(0.01, a), color: C.teal, fillOpacity: 0.08, strokeWidth: 1 }); r.moveTo([nx(z / 2), nlY + (z >= 0 ? a / 2 : -a / 2), 0]); objs.push(r); });
  const cap = capVar(v, k.cen), c1 = capVar(unit(k.a1), k.cen);
  objs.push(...stackBar(cap, k.total, 0.15));
  objs.push(line([1.45 + (c1 / k.total) * 5.2, -0.1, 0], [1.45 + (c1 / k.total) * 5.2, 0.4, 0], C.yellow, 2.5));
  st.objs = objs;
  scene.add(...objs);
  pfront();
  scene.remove(handle); scene.add(handle);
  scene.render();
  const pct = (x) => `${Math.round(x * 100)}%`;
  hud([
    { x: 1.45, y: 3.45, html: 'projections $z_i = \\tilde{\\mathbf{x}}_i \\cdot \\mathbf{v}$ on a number line', color: '#9a9a9a', size: 14 },
    { x: nx(0), y: nlY - 0.32, html: '0', align: 'c', color: '#777', size: 12 },
    { x: 1.45, y: 0.62, html: `<b style="color:${C.teal}">captured $${f3(cap)}$</b> <span style="color:#777">(${pct(cap / k.total)})</span>`, size: 15 },
    { x: 6.65, y: 0.62, html: `<span style="color:${C.purple}">remaining $${f3(k.total - cap)}$</span>`, align: 'r', size: 15 },
    { x: 1.45 + (c1 / k.total) * 5.2, y: -0.32, html: `PC1: $${f3(c1)}$`, align: 'c', color: C.yellow, size: 13 },
    { x: 1.45, y: -0.85, html: `total $= \\mathrm{Var}(x_1) + \\mathrm{Var}(x_2) = ${f3(k.v1)} + ${f3(k.v2)} = ${f3(k.total)}$`, color: '#8a8a8a', size: 14 },
    { x: 1.45, y: -1.45, html: `$\\mathbf{v} = (${f2(v[0])},\\ ${f2(v[1])})$ <span style="color:#777">· drag the white handle</span>`, color: C.teal, size: 16 },
    { x: 1.45, y: -2.05, html: atPC1 ? `<b style="color:${C.yellow}">This is PC1: no direction captures more.</b>` : `<span style="color:#9a9a9a">${pct(cap / c1)} of what PC1 captures</span>`, size: 16 },
  ]);
}
function dashedDir(u, through, col) { const [a, b] = dirSeg(u, through); return dline(PW(a), PW(b), col, 2); }
function liveSetup({ pts, ang, dragPts, sq = true, pcs = false }) {
  S.lv = { pts: pts.map((p) => [...p]), ang, sq, pcs, objs: null };
  S.redraw = liveRedraw;
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; liveRedraw(); }); };
  const handle = {
    w: () => PW(S.lv.handleAt || [0, 0]),
    move: (wx, wy) => {
      const k = liveStats(S.lv.pts);
      const dx = (wx + 6.54) / 0.68 + PLO - k.m[0], dy = (wy + 3.64) / 0.68 + PLO - k.m[1];
      let a = Math.atan2(dy, dx);
      if (angGap(a, k.a1) < 1.5 * Math.PI / 180) a = k.a1 + (Math.abs(normAng(a) - k.a1) > Math.PI / 2 ? Math.PI : 0) * (a < 0 ? -1 : 1);
      S.lv.ang = a; schedule();
    },
  };
  S.draggables = [handle];
  if (dragPts) {
    S.lv.pts.forEach((_, i) => S.draggables.push({
      w: () => PW(S.lv.pts[i]),
      move: (wx, wy) => {
        const x = Math.round(Math.min(PHI, Math.max(PLO, (wx + 6.54) / 0.68 + PLO)));
        const y = Math.round(Math.min(PHI, Math.max(PLO, (wy + 3.64) / 0.68 + PLO)));
        S.lv.pts[i] = [x, y];
        const d = S.pdots[i]; d.dot.moveTo(PW([x, y])); d.lab.moveTo([PX(x) + 0.2, PY(y) + 0.2, 0]);
        schedule();
      },
    }));
  }
  liveRedraw();
}
function liveBind(prefix) {
  const sq = $(prefix + '-sq'), pcs = $(prefix + '-pcs'), snapB = $(prefix + '-snap'), reset = $(prefix + '-reset');
  if (sq) { sq.checked = S.lv.sq; sq.onchange = () => { S.lv.sq = sq.checked; liveRedraw(); }; }
  if (pcs) { pcs.checked = S.lv.pcs; pcs.onchange = () => { S.lv.pcs = pcs.checked; liveRedraw(); }; }
  if (snapB) snapB.onclick = () => { S.lv.ang = liveStats(S.lv.pts).a1; liveRedraw(); };
  if (reset) reset.onclick = () => { S.lv.pts = P_PTS.map((p) => [...p]); S.lv.pts.forEach((p, i) => { S.pdots[i].dot.moveTo(PW(p)); S.pdots[i].lab.moveTo([PX(p[0]) + 0.2, PY(p[1]) + 0.2, 0]); }); liveRedraw(); };
}
const liveControls = (prefix, withReset) => `<div class="ctl">
  <label><input type="checkbox" id="${prefix}-sq"> squares</label>
  <label><input type="checkbox" id="${prefix}-pcs"> show PC1 &amp; PC2</label>
  <button id="${prefix}-snap">Snap v to PC1</button>${withReset ? `<button id="${prefix}-reset">Reset points</button>` : ''}</div>`;
