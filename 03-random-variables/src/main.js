import {
  Scene, Dot, MathTex, Line, DashedLine, Circle, Polygon, Rectangle, FunctionGraph,
  Create, FadeIn, FadeOut, Indicate, Write, GrowFromEdge, ReplacementTransform,
} from 'manim-web';
import renderMathInElement from 'katex/contrib/auto-render';
import { installNav } from '../../shared/nav.js';

// ════════════════════════════ palette ════════════════════════════
const C = {
  white: '#FFFFFF', grey: '#888888', dim: '#3d3d3d', grid: '#29ABCA',
  blue: '#58C4DD', red: '#FC6255', yellow: '#FFFF00', green: '#83C167',
  gold: '#F0AC5F', purple: '#9A72AC', teal: '#5CD0B3', pink: '#D147BD',
};
const LAB = [C.red, C.blue]; // colour of class 0 / class 1

// ════════════════════════════ math ════════════════════════════
const sig = (z) => 1 / (1 + Math.exp(-z));
const nz = (x) => (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x);
const fsm = (v) => (v < 0.00005 ? '\\approx 0' : v > 0.99995 ? '\\approx 1' : v < 0.001 || v > 0.999 ? fx(v, 4) : fx(v, 3));
const fx = (x, k = 2) => { const v = nz(Number(x.toFixed(k))); return (v < 0 ? '-' : '') + Math.abs(v).toFixed(k); };
const f2 = (x) => fx(x, 2), f3 = (x) => fx(x, 3), f1 = (x) => fx(x, 1);
const par = (s) => (String(s).startsWith('-') ? `(${s})` : String(s));
const ce = (y, p) => -(y * Math.log(p) + (1 - y) * Math.log(1 - p));

// ════════════════════════════ scene ════════════════════════════
const host = document.getElementById('stage');
const scene = new Scene(host, { width: 1120, height: 640, backgroundColor: '#000000' });
const canvas = host.querySelector('canvas');

// ════════════════════════════ animation helpers ════════════════════════════
let FAST = false;
const SPEED = 0.75;
const T = (s) => (FAST ? 0.001 : s * SPEED);
async function play(...a) {
  a = a.flat(Infinity).filter(Boolean);
  if (!a.length) return;
  if (FAST || a.some((x) => x.__add || x.__remove)) {
    for (const an of a) {
      if (an.__add) scene.add(an.__add);
      else if (an.__remove) scene.remove(an.__remove);
    }
    a = a.filter((x) => !x.__add && !x.__remove);
    if (FAST || !a.length) return;
  }
  await scene.play(...a);
}
async function pause(s) { if (!FAST) await scene.wait(s * SPEED); }
// In FAST mode no Animation object is built (constructing one can already alter the mobject).
const fadeIn = (m, s = 0.5) => (FAST ? { __add: m } : new FadeIn(m, { duration: T(s) }));
const fadeOut = (m, s = 0.4) => (FAST ? { __remove: m } : new FadeOut(m, { duration: T(s) }));
const create = (m, s = 0.6) => (FAST ? { __add: m } : new Create(m, { duration: T(s) }));
const write = (m, s = 0.6) => (FAST ? { __add: m } : new Write(m, { duration: T(s) }));
const moveTo = (m, p, s = 0.8) => (FAST ? (m.moveTo(p), null) : m.animate.moveTo(p).withDuration(T(s)));
const recolor = (m, c, s = 0.4) => (FAST ? (m.setColor(c), null) : m.animate.setColor(c).withDuration(T(s)));
const grow = (m, edge = [-1, 0, 0], s = 0.6) => (FAST ? { __add: m } : new GrowFromEdge(m, { edge, duration: T(s) }));
const indicate = (m, c = C.yellow) => (FAST ? null : new Indicate(m, { duration: T(0.6), color: c }));
const morph = (a, b, s = 0.5) => (FAST ? [{ __remove: a }, { __add: b }] : new ReplacementTransform(a, b, { duration: T(s) }));

// manim-web's italic p glyph is broken: draw it with \mathit{p}. Raw < and > also break TeX.
const safeTex = (l) => l.replace(/</g, '\\lt ').replace(/>/g, '\\gt ').replace(/(?<![\\a-zA-Z{])p(?![a-zA-Z])/g, '\\mathit{p}');
const tex = (latex, p, { size = 30, color = C.white } = {}) => { const t = new MathTex({ latex: safeTex(latex), fontSize: size, color }); t.moveTo(p); return t; };
const line = (a, b, color = C.grey, w = 2) => new Line({ start: a, end: b, color, strokeWidth: w });
const dline = (a, b, color = C.grey, w = 2, dash = 0.12) => new DashedLine({ start: a, end: b, color, strokeWidth: w, dashLength: dash });
const dot = (p, color = C.white, r = 0.1) => new Dot({ point: p, radius: r, color });
const ring = (p, color, r = 0.13) => new Circle({ center: p, radius: r, color, fillOpacity: 0, strokeWidth: 3 });
const rect = (cx, cy, w, h, color, op = 0.85, sw = 0) => { const r = new Rectangle({ width: Math.max(0.005, w), height: Math.max(0.005, h), color, fillOpacity: op, strokeWidth: sw }); r.moveTo([cx, cy, 0]); return r; };
const poly = (vs, color, op = 0.12) => new Polygon({ vertices: vs.map((v) => [v[0], v[1], 0]), color, fillOpacity: op, strokeWidth: 0 });
function graph(fn, a, b, P, color = C.blue, w = 3, n = 160) {
  return new FunctionGraph({ func: fn, xRange: [a, b], color, strokeWidth: w, numSamples: n, axes: { coordsToPoint: (x, y) => P(x, y), getXRange: () => [a, b, (b - a) / n] } });
}

// Lay out a row of separately-animatable TeX pieces, left-aligned at x.
// pieces: string | {t, c, k}. Keyed pieces are slots that values fly into.
async function row(pieces, x, y, { size = 24, color = C.white, gap = 0.07, maxW = 99, align = 'left' } = {}) {
  const ms = pieces.map((p) => {
    const o = typeof p === 'string' ? { t: p } : p;
    const m = new MathTex({ latex: safeTex(o.t), fontSize: size, color: o.c || color });
    m._key = o.k; return m;
  });
  await Promise.all(ms.map((m) => m.waitForRender()));
  let ws = ms.map((m) => { const w = m.getWidth(); return Number.isFinite(w) && w > 0 ? w : Math.max(0.15, m.getLatex().replace(/\\[a-z]+|[{}^_\s]/g, '').length * 0.15 * size / 28); });
  // spacing like TeX: tight against brackets and commas, wider around relations and operators
  const L = ms.map((m) => m.getLatex().trim());
  const OPS = new Set(['=', '+', '-', '\\cdot', '\\approx', '\\Rightarrow', '\\lt', '\\gt', '\\le', '\\ge', '\\times', '/']);
  const k = size / 28;
  const gapAt = (i) => {
    const A = L[i], B = L[i + 1];
    if (OPS.has(A) || OPS.has(B)) return (A === '\\cdot' || B === '\\cdot' || A === '/' || B === '/' ? 0.05 : 0.11) * k;
    if (/[([{\/\-^_]$/.test(A) || /^[)\]},/]/.test(B) || /^\\,?\]/.test(B)) return 0.015 * k;
    if (/^[0-9.]+$/.test(A) && /^[a-z]/.test(B)) return 0.02 * k;
    return gap;
  };
  const gaps = ms.slice(0, -1).map((_, i) => gapAt(i));
  let total = ws.reduce((s, w) => s + w, 0) + gaps.reduce((s, g) => s + g, 0);
  if (total > maxW) { const f = maxW / total; ms.forEach((m) => m.scale(f)); ws = ws.map((w) => w * f); for (let i = 0; i < gaps.length; i++) gaps[i] *= f; total = maxW; }
  let cx = align === 'center' ? x - total / 2 : x;
  ms.forEach((m, i) => { const comma = L[i] === ','; m.moveTo([cx + ws[i] / 2, y - (comma ? 0.1 * k : 0), 0]); cx += ws[i] + (gaps[i] || 0); });
  ms.byKey = (k) => ms.find((m) => m._key === k);
  ms.slots = () => ms.filter((m) => m._key);
  ms.rest = () => ms.filter((m) => !m._key);
  return ms;
}
async function texL(latex, x, y, o = {}) { return (await row([latex], x, y, o))[0]; }

// A copy of `src` flies to `dst`'s spot, then `dst` appears.
function flyAnims(pairs, s = 0.8) {
  if (window.__flyLog) for (const [src, dst] of pairs) window.__flyLog.push([(src.getLatex ? src.getLatex() : src.constructor.name), (dst.getLatex ? dst.getLatex() : dst.constructor.name), SECTIONS[sec].id + ':' + cur]);
  if (FAST) { pairs.forEach(([, d]) => scene.add(d)); return { anims: [], done: () => {} }; }
  const copies = pairs.map(([src, dst]) => { const c = src.copy(); scene.add(c); return [c, dst]; });
  return {
    anims: copies.map(([c, d]) => c.animate.moveTo(d.getCenter()).setColor(d._color || d.color || C.white).withDuration(T(s))),
    done: () => { copies.forEach(([c, d]) => { scene.remove(c); scene.add(d); }); },
  };
}
async function fly(pairs, s = 0.8, extra = []) {
  const f = flyAnims(pairs, s);
  await play(f.anims, extra);
  f.done();
}
// show a row: fixed pieces fade in, keyed slots are filled by flights from `src` (key -> source mobject)
async function fillRow(r, src = {}, { s = 0.8, last = [] } = {}) {
  const lastSet = new Set(last.map((k) => r.byKey(k)));
  const flown = Object.keys(src).filter((k) => r.byKey(k) && src[k]);
  const flownSet = new Set(flown.map((k) => r.byKey(k)));
  await play(r.filter((m) => !flownSet.has(m) && !lastSet.has(m)).map((m) => fadeIn(m, 0.35)));
  if (flown.length) await fly(flown.map((k) => [src[k], r.byKey(k)]), s);
  if (lastSet.size) await play([...lastSet].map((m) => write(m, 0.4)));
}

// ════════════════════════════ state ════════════════════════════
let S;
function resetState() {
  scene.clear();
  S = { work: [], draggables: null, redraw: null, dyn: [] };
  hud(null);
}
const keep = (...ms) => { S.work.push(...ms.flat(Infinity).filter(Boolean)); return ms.length === 1 ? ms[0] : ms; };
async function clearWork(s = 0.35) {
  if (S.work.length) await play(S.work.map((m) => fadeOut(m, s)));
  S.work.forEach((m) => scene.remove(m));
  S.work = [];
}
async function cleanSlate() {
  if (!FAST) { await freeze(); }
  resetState();
  if (!FAST) thaw(400);
}
// dynamic objects of a playground: removed and redrawn on every change
function dynSet(objs) { (S.dyn || []).forEach((m) => scene.remove(m)); S.dyn = objs.flat(Infinity).filter(Boolean); scene.add(...S.dyn); scene.render(); }

// ════════════════════════════ HUD (HTML readouts in world coordinates) ════════════════════════════
const hudEl = document.getElementById('hud');
const KOPTS = { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false };
function hud(items) {
  if (!hudEl) return;
  hudEl.innerHTML = (items || []).map((it) => {
    const left = ((it.x + 7) / 14) * 100, top = ((4 - it.y) / 8) * 100;
    const tx = it.align === 'r' ? '-100%' : it.align === 'c' ? '-50%' : '0';
    return `<div class="hud-i" style="left:${left}%;top:${top}%;transform:translate(${tx},-50%);${it.color ? `color:${it.color};` : ''}${it.size ? `font-size:${it.size}px;` : ''}">${it.html}</div>`;
  }).join('');
  try { renderMathInElement(hudEl, KOPTS); } catch (e) { /* ignore */ }
}
const hc = (c, s) => `<span style="color:${c}">${s}</span>`;

// ════════════════════════════ plots ════════════════════════════
// short title above a plot, so it is always clear what is being plotted
const ptitle = (t, x, y) => tex(t, [x, y, 0], { size: 21, color: '#cfcfcf' });
// sigmoid plot: z in [-6, 6], p in [0, 1]
let SG = { ox: -3.75, oy: -3.0, sx: 0.47, sy: 5.0 };
const SP = (z, p) => [SG.ox + z * SG.sx, SG.oy + p * SG.sy, 0];
function sigmoidAxes() {
  const o = [line(SP(-6.2, 0), SP(6.2, 0), C.grey, 2), line(SP(0, 0), SP(0, 1.1), C.grey, 1.5), dline(SP(-6.2, 1), SP(6.2, 1), C.dim, 1.5)];
  for (const z of [-6, -4, -2, 2, 4, 6]) o.push(tex(String(z), [SP(z, 0)[0], SP(z, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  o.push(tex('0', [SP(0, 0)[0], SP(0, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  o.push(tex('1', [SP(0, 1)[0] - 0.22, SP(0, 1)[1] + 0.15, 0], { size: 16, color: C.grey }));
  o.push(tex('z', [SP(6.2, 0)[0] + 0.3, SP(6.2, 0)[1], 0], { size: 26 }), tex('p', [SP(0, 1.1)[0], SP(0, 1.1)[1] + 0.25, 0], { size: 26 }));
  return o;
}
const sigCurve = (col = C.blue) => graph(sig, -6.2, 6.2, (z, p) => SP(z, p), col, 3.5);

// cross-entropy plot: p in [0, 1], loss in [0, 4.6]
let LG = { ox: -6.3, oy: -3.0, sx: 5.3, sy: 1.2 };
const LP = (p, l) => [LG.ox + p * LG.sx, LG.oy + Math.min(l, 4.6) * LG.sy, 0];
function lossAxes() {
  const o = [line(LP(0, 0), LP(1.04, 0), C.grey, 2), line(LP(0, 0), LP(0, 4.7), C.grey, 2)];
  for (const p of [0, 0.5, 1]) o.push(tex(String(p), [LP(p, 0)[0], LP(p, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  for (const l of [1, 2, 3, 4]) o.push(tex(String(l), [LP(0, l)[0] - 0.22, LP(0, l)[1], 0], { size: 16, color: C.grey }), line([LP(0, l)[0] - 0.06, LP(0, l)[1], 0], [LP(0, l)[0] + 0.06, LP(0, l)[1], 0], C.grey, 2));
  o.push(tex('p', [LP(1.04, 0)[0] + 0.25, LP(1, 0)[1], 0], { size: 26 }), tex('\\text{loss}', [LP(0, 4.7)[0] + 0.1, LP(0, 4.7)[1] + 0.25, 0], { size: 22 }));
  return o;
}
const lossCurve = (y, col, w = 3.5) => (y ? graph((p) => -Math.log(p), 0.0101, 1, (p, l) => LP(p, l), col, w) : graph((p) => -Math.log(1 - p), 0, 0.9899, (p, l) => LP(p, l), col, w));

// feature plane: x0 horizontal, x1 vertical
let DG = { ox: -3.9, oy: -0.1, s: 0.9, x: [-2.6, 3.6], y: [-3.1, 3.1] };
const DP = (a, b) => [DG.ox + a * DG.s, DG.oy + b * DG.s, 0];
function plane() {
  const o = [];
  for (let a = Math.ceil(DG.x[0]); a <= DG.x[1]; a++) if (a) o.push(line(DP(a, DG.y[0]), DP(a, DG.y[1]), C.grid, 0.6));
  for (let b = Math.ceil(DG.y[0]); b <= DG.y[1]; b++) if (b) o.push(line(DP(DG.x[0], b), DP(DG.x[1], b), C.grid, 0.6));
  o.forEach((m) => m.setOpacity && m.setOpacity(0.35));
  o.push(line(DP(DG.x[0], 0), DP(DG.x[1], 0), C.grey, 2), line(DP(0, DG.y[0]), DP(0, DG.y[1]), C.grey, 2));
  for (const a of [-2, -1, 1, 2, 3]) o.push(tex(String(a), [DP(a, 0)[0], DP(a, 0)[1] - 0.25, 0], { size: 15, color: C.grey }));
  for (const b of [-3, -2, -1, 1, 2, 3]) o.push(tex(String(b), [DP(0, b)[0] - 0.22, DP(0, b)[1], 0], { size: 15, color: C.grey }));
  o.push(tex('x_0', [DP(DG.x[1], 0)[0] + 0.3, DP(0, 0)[1], 0], { size: 24 }), tex('x_1', [DP(0, 0)[0], DP(0, DG.y[1])[1] + 0.25, 0], { size: 24 }));
  return o;
}
// clip the line a*x0 + b*x1 = k to the plane's box; returns two plane points or null
function clipLine(a, b, k = 0) {
  const [x0, x1] = DG.x, [y0, y1] = DG.y, pts = [];
  if (Math.abs(b) > 1e-9) for (const x of [x0, x1]) { const y = (k - a * x) / b; if (y >= y0 - 1e-9 && y <= y1 + 1e-9) pts.push([x, y]); }
  if (Math.abs(a) > 1e-9) for (const y of [y0, y1]) { const x = (k - b * y) / a; if (x >= x0 - 1e-9 && x <= x1 + 1e-9) pts.push([x, y]); }
  const u = []; for (const p of pts) if (!u.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) u.push(p);
  return u.length >= 2 ? [u[0], u[1]] : null;
}
// the half of the box where a*x0 + b*x1 >= 0 (as a polygon in world coords)
function halfPlane(a, b, sign = 1) {
  const [x0, x1] = DG.x, [y0, y1] = DG.y;
  const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const f = (p) => sign * (a * p[0] + b * p[1]);
  const out = [];
  for (let i = 0; i < 4; i++) {
    const p = box[i], q = box[(i + 1) % 4], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
  }
  return out.length >= 3 ? out.map((p) => DP(p[0], p[1])) : null;
}
function boundaryObjs(th, col = C.yellow) {
  const seg = clipLine(th[0], th[1]);
  const o = [];
  const hp1 = halfPlane(th[0], th[1], 1), hp0 = halfPlane(th[0], th[1], -1);
  if (hp1) o.push(poly(hp1, C.blue, 0.1));
  if (hp0) o.push(poly(hp0, C.red, 0.1));
  if (seg) o.push(line(DP(...seg[0]), DP(...seg[1]), col, 3.5));
  return o;
}

// ROC axes: FPR, TPR in [0, 1]
let RG = { ox: 1.7, oy: -3.15, s: 4.75 };
const RP = (f, t) => [RG.ox + f * RG.s, RG.oy + t * RG.s, 0];
function rocAxes() {
  const o = [line(RP(0, 0), RP(1.03, 0), C.grey, 2), line(RP(0, 0), RP(0, 1.03), C.grey, 2)];
  for (const v of [0.25, 0.5, 0.75, 1]) o.push(line(RP(v, 0), RP(v, 1), C.dim, 1), line(RP(0, v), RP(1, v), C.dim, 1));
  for (const v of [0, 0.5, 1]) o.push(tex(String(v), [RP(v, 0)[0], RP(v, 0)[1] - 0.26, 0], { size: 15, color: C.grey }));
  for (const v of [0.5, 1]) o.push(tex(String(v), [RP(0, v)[0] - 0.24, RP(0, v)[1], 0], { size: 15, color: C.grey }));
  o.push(tex('\\text{FPR}', [RP(0.5, 0)[0], RP(0, 0)[1] - 0.55, 0], { size: 22 }), tex('\\text{TPR}', [RP(0, 0.5)[0] - 0.85, RP(0, 0.5)[1], 0], { size: 22 }));
  return o;
}

// threshold data: model probabilities and true labels
const SC = [0.12, 0.24, 0.38, 0.53, 0.64, 0.77, 0.88, 0.95];
const Y5 = [0, 1, 0, 0, 1, 0, 1, 1];
let NLG = { x0: -6.2, w: 5.4, y: 2.75 };
const NL = (p) => [NLG.x0 + p * NLG.w, NLG.y, 0];
function counts(sc, ys, t) {
  const c = { TP: 0, FP: 0, FN: 0, TN: 0 };
  sc.forEach((p, i) => { const yh = p >= t ? 1 : 0; c[(yh === ys[i] ? 'T' : 'F') + (yh ? 'P' : 'N')]++; });
  return c;
}
function numberLine() {
  const o = [line(NL(0), NL(1), C.grey, 2)];
  for (const v of [0, 0.5, 1]) o.push(line([NL(v)[0], NLG.y - 0.08, 0], [NL(v)[0], NLG.y + 0.08, 0], C.grey, 2), tex(String(v), [NL(v)[0], NLG.y - 0.32, 0], { size: 15, color: C.grey }));
  o.push(tex('p', [NL(1)[0] + 0.3, NLG.y, 0], { size: 22, color: C.grey }));
  return o;
}
// (FPR, TPR) after each threshold, from T above every score down to T = 0
function rocPath(sc, ys) {
  const P = ys.reduce((s, y) => s + y, 0), N = ys.length - P;
  const order = sc.map((p, i) => i).sort((a, b) => sc[b] - sc[a]);
  const pts = [[0, 0]]; let tp = 0, fp = 0;
  for (const i of order) { if (ys[i]) tp++; else fp++; pts.push([N ? fp / N : 0, P ? tp / P : 0, i]); }
  return pts;
}

// ════════════════════════════ shared layout constants ════════════════════════════
const RX = 0.55; // left edge of the right-hand panel
const SG0 = { ...SG }, LG0 = { ...LG }, DG0 = { ...DG }, NLG0 = { ...NLG };
const resetGeom = () => { SG = { ...SG0 }; LG = { ...LG0 }; DG = { ...DG0, x: [...DG0.x], y: [...DG0.y] }; NLG = { ...NLG0 }; };
// replace the pieces of a row whose text changed (same structure), morphing old into new
async function updRow(old, pieces, x, y, opt, s = 0.45) {
  const nw = await row(pieces, x, y, opt);
  const anims = [], out = [];
  nw.forEach((m, i) => {
    const o = old[i];
    if (o && o.getLatex && o.getLatex() === m.getLatex() && Math.abs(o.getCenter()[0] - m.getCenter()[0]) < 0.02) { out.push(o); return; }
    if (o) anims.push(morph(o, m, s)); else anims.push(fadeIn(m, s));
    out.push(m);
  });
  for (let i = nw.length; i < old.length; i++) anims.push(fadeOut(old[i], s));
  S.work = S.work.filter((m) => !old.includes(m)); S.work.push(...out);
  await play(anims);
  out.byKey = (k) => nw.byKey(k) && out[nw.indexOf(nw.byKey(k))];
  return out;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const slider = (id, label, min, max, step, val) => `<label>${label} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="val" id="${id}-v"></span></label>`;
const $ = (id) => document.getElementById(id);

// ════════════════════════════ Random variables ════════════════════════════
const STU = [['Ann', 1], ['Ben', 1], ['Cal', 0], ['Dee', 1], ['Eli', 0]]; // 1 = data science major
const GROUPS = [];
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) GROUPS.push([a, b, c]);
const YOF = (g) => g.reduce((s, i) => s + STU[i][1], 0);
const ZOF = (g) => (g.includes(0) ? 1 : 0);
const NAMECOL = (i) => (STU[i][1] ? C.blue : C.grey);
const GX = { name: -6.5, y: -2.75, p: -1.75, z: -0.75 }, GY = (i) => 2.95 - i * 0.6;

// a histogram with bars that grow from the axis; returns pieces for later use
function histAxes(vals, x0, y0, w, title) {
  const o = [line([x0, y0, 0], [x0 + w, y0, 0], C.grey, 2)];
  vals.forEach((v, k) => o.push(tex(String(v), [x0 + (k + 0.5) * (w / vals.length), y0 - 0.3, 0], { size: 22 })));
  if (title) o.push(ptitle(title, x0 + w / 2, y0 + 2.75));
  return o;
}
const BAR_H = 4.0; // world units per probability 1

const rv = [
  {
    fresh: true,
    cap: 'A random variable turns each outcome of a random event into a number. Let’s start with one coin toss and call the random variable $X$.',
    run: async () => {
      resetState();
      const ttl = keep([ptitle('\\text{Outcomes}', -5.2, 3.2), ptitle('\\text{Values of } X', -1.8, 3.2)]);
      const outs = [['\\text{heads}', 1.4], ['\\text{tails}', -0.6]].map(([t, y]) => ({ box: rect(-5.2, y, 1.9, 0.75, C.white, 0, 2), lab: tex(t, [-5.2, y, 0], { size: 26 }) }));
      const vals = [['1', 1.4], ['0', -0.6]].map(([t, y]) => ({ box: rect(-1.8, y, 0.9, 0.75, C.yellow, 0, 2), lab: tex(t, [-1.8, y, 0], { size: 28, color: C.yellow }) }));
      keep(ttl, outs.map((o) => [o.box, o.lab]), vals.map((o) => [o.box, o.lab]));
      await play(ttl.map((m) => fadeIn(m, 0.4)), outs.map((o) => [create(o.box, 0.5), fadeIn(o.lab, 0.5)]));
      S.coin = { outs, vals };
      const rows = [];
      for (let k = 0; k < 2; k++) {
        const arr = keep(line([-4.2, outs[k].box.getCenter()[1], 0], [-2.3, vals[k].box.getCenter()[1], 0], C.yellow, 2.5));
        const tip = keep(dot([-2.3, vals[k].box.getCenter()[1], 0], C.yellow, 0.06));
        await play(create(arr, 0.6), fadeIn(tip, 0.6), create(vals[k].box, 0.5), fadeIn(vals[k].lab, 0.5));
        const r = keep(await row(['X(', { t: k ? '\\text{tails}' : '\\text{heads}' }, ')', '=', { t: k ? '0' : '1', k: 'v', c: C.yellow }], RX, 2.3 - k * 0.75, { size: 30 }));
        await fillRow(r, { v: vals[k].lab });
        rows.push(r);
      }
      S.coin.rows = rows;
    },
  },
  {
    cap: 'The distribution of $X$ lists every value $X$ can take, together with its probability. Each side of a fair coin has probability 1/2, so each value of $X$ does too, and the probabilities add up to 1.',
    run: async () => {
      const { outs, vals } = S.coin;
      const pl = keep(outs.map((o) => tex('P = 1/2', [o.box.getCenter()[0], o.box.getCenter()[1] - 0.65, 0], { size: 20, color: C.teal })));
      await play(pl.map((m) => fadeIn(m, 0.5)));
      const TX = [RX + 0.6, RX + 2.6];
      const hdr = keep([tex('x', [TX[0], 0.55, 0], { size: 26, color: C.grey }), tex('P(X = x)', [TX[1], 0.55, 0], { size: 26, color: C.grey }), line([RX, 0.2, 0], [RX + 3.6, 0.2, 0], C.grey, 1.5)]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      const cells = [];
      for (const [k, v] of [[1, '0'], [0, '1']]) {
        const y = -0.25 - cells.length * 0.55;
        const xv = tex(v, [TX[0], y, 0], { size: 26, color: C.yellow }), pv = tex('1/2', [TX[1], y, 0], { size: 26, color: C.teal });
        keep(xv, pv); cells.push(pv);
        await fly([[vals[k].lab, xv], [pl[k], pv]], 0.8);
      }
      const sum = keep(await row([{ t: '1/2', k: 'a', c: C.teal }, '+', { t: '1/2', k: 'b', c: C.teal }, '=', { t: '1', k: 'v' }], RX + 0.4, -1.55, { size: 26 }));
      await fillRow(sum, { a: cells[0], b: cells[1] }, { last: ['v'] });
    },
  },
  {
    fresh: true,
    cap: 'Now a bigger example. There are 5 students, and the 3 in blue are data science majors. We pick a group of 3 students at random, so every group of 3 is equally likely.',
    sub: 'Let $Y$ be the number of data science majors in the group we pick.',
    run: async () => {
      await cleanSlate();
      const ttl = keep(ptitle('\\text{The 5 students}', RX + 3.04, 3.6));
      S.stu = STU.map(([n], i) => { const x = RX + 0.6 + i * 1.22; return { box: rect(x, 3.0, 1.0, 0.6, NAMECOL(i), 0, 2), lab: tex(`\\text{${n}}`, [x, 3.0, 0], { size: 24, color: NAMECOL(i) }) }; });
      keep(S.stu.map((o) => [o.box, o.lab]));
      await play(fadeIn(ttl, 0.4), S.stu.map((o) => [create(o.box, 0.6), fadeIn(o.lab, 0.6)]));
      const leg = keep(tex('\\text{blue: data science major}', [RX + 3.04, 2.35, 0], { size: 19, color: C.blue }));
      await play(fadeIn(leg, 0.4));
    },
  },
  {
    cap: 'There are 10 possible groups of 3. For each group, $Y$ counts its blue names. That rule, from group to number, is the random variable $Y$.',
    run: async () => {
      const hdr = keep([tex('\\text{group of 3}', [GX.name + 1.3, 3.55, 0], { size: 22, color: C.grey }), tex('Y', [GX.y, 3.55, 0], { size: 24, color: C.yellow })]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.grows = [];
      for (let i = 0; i < GROUPS.length; i++) {
        const g = GROUPS[i], slow = i < 3;
        const pieces = []; g.forEach((s, j) => { if (j) pieces.push(','); pieces.push({ t: `\\text{${STU[s][0]}}`, k: 's' + j, c: NAMECOL(s) }); });
        const r = keep(await row(pieces, GX.name, GY(i), { size: 22, gap: 0.12 }));
        const yv = keep(tex(String(YOF(g)), [GX.y, GY(i), 0], { size: 24, color: C.yellow }));
        if (slow && !FAST) {
          // the names come from the student list; the blue ones are counted
          await fly(g.map((s, j) => [S.stu[s].lab, r.byKey('s' + j)]), 0.7, r.filter((m) => !m._key).map((m) => fadeIn(m, 0.5)));
          await play(g.map((s, j) => (STU[s][1] ? indicate(r.byKey('s' + j), C.blue) : null)));
          await play(write(yv, 0.4));
        } else {
          await play(r.map((m) => fadeIn(m, 0.25)), fadeIn(yv, 0.25));
        }
        S.grows.push({ r, yv, g });
      }
    },
  },
  {
    cap: 'Every group is equally likely, so each one has probability 1/10. To get the distribution of $Y$, add up the probabilities of all groups with the same value of $Y$.',
    run: async () => {
      const ph = keep(tex('P(\\text{group})', [GX.p, 3.55, 0], { size: 20, color: C.teal }));
      await play(fadeIn(ph, 0.4));
      for (const o of S.grows) { o.pv = keep(tex('1/10', [GX.p, GY(S.grows.indexOf(o)), 0], { size: 22, color: C.teal })); }
      await play(S.grows.map((o) => fadeIn(o.pv, 0.5)));
      const hdr = keep([tex('\\text{Distribution of } Y', [RX + 2.9, 1.75, 0], { size: 22, color: '#cfcfcf' })]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.ydist = {};
      for (const [k, y] of [1, 2, 3].entries()) {
        const idx = S.grows.filter((o) => YOF(o.g) === y);
        const n = idx.length;
        await play(idx.map((o) => [indicate(o.yv, C.yellow), indicate(o.pv, C.teal)]));
        const r = keep(await row([`P(Y = ${y})`, '=', { t: String(n), k: 'n' }, '\\times', { t: '1/10', k: 'p', c: C.teal }, '=', { t: `${n}/10`, k: 'v', c: C.teal }], RX + 0.3, 1.1 - k * 0.6, { size: 26 }));
        await fillRow(r, { p: idx[0].pv }, { last: ['n', 'v'] });
        S.ydist[y] = r;
      }
      const sum = keep(await row([{ t: '3/10', k: 'a', c: C.teal }, '+', { t: '6/10', k: 'b', c: C.teal }, '+', { t: '1/10', k: 'c', c: C.teal }, '=', { t: '1', k: 'v' }], RX + 0.3, -0.75, { size: 26 }));
      await fillRow(sum, { a: S.ydist[1].byKey('v'), b: S.ydist[2].byKey('v'), c: S.ydist[3].byKey('v') }, { last: ['v'] });
      S.ysum = sum;
    },
  },
  {
    cap: 'We can draw the distribution as a histogram. Each bar’s area is a probability, so all the bars together have area 1.',
    run: async () => {
      // the per-group table on the left has done its job
      const x0 = RX + 0.6, y0 = -3.55, w = 5.2;
      await play(S.ysum.map((m) => fadeOut(m, 0.3))); S.ysum.forEach((m) => scene.remove(m)); S.work = S.work.filter((m) => !S.ysum.includes(m));
      const ax = keep(histAxes([1, 2, 3], x0, y0, w));
      ax.push(keep(tex('y', [x0 + w + 0.3, y0, 0], { size: 22, color: C.grey })));
      await play(ax.map((m) => fadeIn(m, 0.4)));
      for (const [k, y] of [1, 2, 3].entries()) {
        const p = [0.3, 0.6, 0.1][k], cx = x0 + (k + 0.5) * (w / 3), h = p * BAR_H;
        const b = keep(rect(cx, y0 + h / 2, 1.2, h, C.yellow, 0.75));
        const lb = keep(tex(`${Math.round(p * 10)}/10`, [cx, y0 + h + 0.3, 0], { size: 22, color: C.teal }));
        await play(grow(b, [0, -1, 0], 0.6));
        await fly([[S.ydist[y].byKey('v'), lb]], 0.7);
      }
    },
  },
  {
    cap: 'Same 10 groups, a different rule: let $Z = 1$ if Ann is in the group and $Z = 0$ otherwise. A different function of the same outcomes gives a different random variable, with its own distribution.',
    run: async () => {
      const zh = keep(tex('Z', [GX.z, 3.55, 0], { size: 24, color: C.pink }));
      await play(fadeIn(zh, 0.4));
      for (const o of S.grows) {
        o.zv = keep(tex(String(ZOF(o.g)), [GX.z, GY(S.grows.indexOf(o)), 0], { size: 24, color: C.pink }));
      }
      // Ann is the first name in a group whenever she is in it
      await play(S.grows.filter((o) => o.g.includes(0)).map((o) => indicate(o.r.byKey('s0'), C.pink)));
      await play(S.grows.map((o) => fadeIn(o.zv, 0.4)));
      // swap Y's distribution for Z's
      const right = S.work.filter((m) => m.getCenter && m.getCenter()[0] > RX - 0.1 && m.getCenter()[1] < 2.0);
      await play(right.map((m) => fadeOut(m, 0.4))); right.forEach((m) => scene.remove(m)); S.work = S.work.filter((m) => !right.includes(m));
      const hdr = keep(tex('\\text{Distribution of } Z', [RX + 2.9, 1.75, 0], { size: 22, color: '#cfcfcf' }));
      await play(fadeIn(hdr, 0.4));
      const zd = {};
      for (const [k, z] of [0, 1].entries()) {
        const idx = S.grows.filter((o) => ZOF(o.g) === z), n = idx.length;
        await play(idx.map((o) => [indicate(o.zv, C.pink), indicate(o.pv, C.teal)]));
        const r = keep(await row([`P(Z = ${z})`, '=', { t: String(n), k: 'n' }, '\\times', { t: '1/10', k: 'p', c: C.teal }, '=', { t: `${n}/10`, k: 'v', c: C.teal }], RX + 0.3, 1.1 - k * 0.6, { size: 26 }));
        await fillRow(r, { p: idx[0].pv }, { last: ['n', 'v'] });
        zd[z] = r;
      }
      const x0 = RX + 1.2, y0 = -3.55, w = 4.0;
      const ax = keep(histAxes([0, 1], x0, y0, w));
      ax.push(keep(tex('z', [x0 + w + 0.3, y0, 0], { size: 22, color: C.grey })));
      await play(ax.map((m) => fadeIn(m, 0.4)));
      for (const [k, z] of [0, 1].entries()) {
        const p = [0.4, 0.6][k], cx = x0 + (k + 0.5) * (w / 2), h = p * BAR_H;
        const b = keep(rect(cx, y0 + h / 2, 1.2, h, C.pink, 0.7));
        const lb = keep(tex(`${Math.round(p * 10)}/10`, [cx, y0 + h + 0.3, 0], { size: 22, color: C.teal }));
        await play(grow(b, [0, -1, 0], 0.6));
        await fly([[zd[z].byKey('v'), lb]], 0.7);
      }
    },
  },
];

const SECTIONS = [
  { id: 'rv', name: 'Random variables', group: 'Step by step', steps: rv },
];

// ════════════════════════════ pointer ════════════════════════════
const tip = document.getElementById('tip');
function worldFromEvent(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * 14 - 7, y: 4 - ((ev.clientY - r.top) / r.height) * 8, r };
}
let gdrag = null;
const nearDraggable = (p) => S && S.draggables && S.draggables.find((d) => { const w = d.w(); return Math.hypot(w[0] - p.x, w[1] - p.y) < 0.35; });
host.addEventListener('pointermove', (ev) => {
  const p = worldFromEvent(ev);
  if (gdrag) { gdrag.move(p.x, p.y); return; }
  host.style.cursor = nearDraggable(p) ? 'grab' : 'default';
});
host.addEventListener('pointerdown', (ev) => {
  if (busy) return;
  const g = nearDraggable(worldFromEvent(ev));
  if (g) { gdrag = g; host.setPointerCapture(ev.pointerId); host.style.cursor = 'grabbing'; ev.preventDefault(); }
});
host.addEventListener('pointerup', () => { gdrag = null; });

// ════════════════════════════ navigation ════════════════════════════
let sec = 0, cur = -1, busy = false, pending = null;
const snap = $('snap');
async function settle() {
  const all = Promise.all(Array.from(scene.mobjects || []).filter((m) => m instanceof MathTex).map((m) => m.waitForRender().catch(() => {})));
  await Promise.race([all, new Promise((r) => setTimeout(r, 800))]);
}
async function freeze() {
  try {
    scene.render();
    snap.src = canvas.toDataURL();
    await snap.decode();
    snap.style.transition = 'none'; snap.style.opacity = '1'; snap.style.visibility = 'visible';
  } catch (e) { /* ignore */ }
}
function thaw(ms = 320) {
  scene.render();
  requestAnimationFrame(() => {
    snap.style.transition = `opacity ${ms}ms ease`;
    snap.style.opacity = '0';
    setTimeout(() => { snap.style.visibility = 'hidden'; }, ms + 30);
  });
}
function renderChrome() {
  const steps = SECTIONS[sec].steps, s = steps[cur];
  document.querySelectorAll('#tabs button').forEach((b, k) => b.classList.toggle('on', k === sec));
  $('cap').innerHTML = s.cap;
  $('sub').innerHTML = s.sub || '';
  $('ans').innerHTML = s.ans || '';
  $('ans').style.display = s.ans ? '' : 'none';
  $('ctl').innerHTML = s.controls || '';
  for (const id of ['cap', 'sub', 'ans']) renderMathInElement($(id), KOPTS);
  $('prev').disabled = cur <= 0;
  $('next').disabled = cur >= steps.length - 1;
  $('prev').style.visibility = $('next').style.visibility = $('replay').style.visibility = steps.length > 1 ? '' : 'hidden';
  const dotB = (k) => `<button data-k="${k}" class="${k === cur ? 'on' : k < cur ? 'done' : ''}" title="step ${k + 1}"></button>`;
  if (steps[0].chapter) {
    const groups = [];
    steps.forEach((st, k) => { const g = groups[groups.length - 1]; if (!g || g.name !== st.chapter) groups.push({ name: st.chapter, ks: [k] }); else g.ks.push(k); });
    $('dots').innerHTML = groups.map((g) => `<span class="chap${g.ks.includes(cur) ? ' cur' : ''}"><span class="chap-dots">${g.ks.map(dotB).join('')}</span><span class="chap-name">${g.name}</span></span>`).join('');
    $('kick').textContent = `Chapter ${s.chapterNo} of ${s.chapters} · ${s.chapter}`;
  } else {
    $('dots').innerHTML = steps.length > 1 ? steps.map((_, k) => dotB(k)).join('') : '';
    $('kick').textContent = '';
  }
  document.querySelectorAll('#dots button').forEach((b) => { b.onclick = () => goTo(sec, +b.dataset.k, true); });
  $('count').textContent = steps.length > 1 ? `${cur + 1} / ${steps.length}` : '';
  nav.sync(sec, cur);
  const cb = $('capbox'); cb.classList.remove('in'); void cb.offsetWidth; cb.classList.add('in');
}
const STEP = (si, i) => SECTIONS[si].steps[i];
async function goTo(si, i, instant) {
  const steps = SECTIONS[si].steps;
  if (i < 0 || i >= steps.length) return;
  if (busy) { pending = [si, i, instant]; FAST = true; return; }
  busy = true;
  try {
    if (si === sec && i === cur + 1 && !instant) {
      cur = i; renderChrome();
      await STEP(si, i).run();
    } else {
      await freeze();
      sec = si; cur = i; renderChrome();
      FAST = true;
      scene._autoRender = false;
      let k0 = 0; for (let k = i; k >= 0; k--) if (STEP(si, k).fresh) { k0 = k; break; }
      try { resetState(); for (let k = k0; k <= i; k++) await STEP(si, k).run(); } finally { scene._autoRender = true; }
      FAST = false;
      await settle();
      thaw();
    }
  } catch (e) { console.error(e); window.__err = String((e && e.stack) || e); thaw(0); } finally {
    FAST = false; busy = false;
    if (S && S.redraw) S.redraw();
    const st = STEP(sec, cur); if (st && st.bind) try { st.bind(); } catch (e) { console.error(e); }
  }
  if (pending) { const [a, b, c] = pending; pending = null; if (a !== sec || b !== cur) goTo(a, b, c); }
}
async function openSection(si) {
  if (busy) return;
  busy = true;
  await freeze();
  sec = si; cur = 0; renderChrome();
  resetState();
  thaw(250);
  try { await STEP(si, 0).run(); } catch (e) { console.error(e); window.__err = String((e && e.stack) || e); }
  busy = false;
  if (S && S.redraw) S.redraw();
  const st = STEP(si, 0); if (st.bind) try { st.bind(); } catch (e) { console.error(e); }
}
$('tabs').innerHTML = SECTIONS.map((s, k) => `${k === 0 || SECTIONS[k - 1].group !== s.group ? `<span class="grp">${s.group}</span>` : ''}<button data-k="${k}">${s.name}</button>`).join('');
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => openSection(+b.dataset.k); });
$('next').onclick = () => (busy ? (FAST = true) : goTo(sec, cur + 1));
$('prev').onclick = () => goTo(sec, cur - 1, true);
$('replay').onclick = async () => {
  if (busy) return;
  if (cur === 0) return openSection(sec);
  const k = cur;
  await goTo(sec, k - 1, true);
  await goTo(sec, k);
};
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (e.target.tagName === 'BUTTON' && e.key === ' ') return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); $('next').click(); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); $('prev').click(); }
});
window.__goTo = goTo; window.__open = openSection; window.__cur = () => [sec, cur]; window.__busy = () => busy;
const nav = installNav({
  SECTIONS, goTo, openSection,
  where: () => [sec, cur], isBusy: () => busy,
  renderMath: (el) => renderMathInElement(el, KOPTS),
});
nav.start();
