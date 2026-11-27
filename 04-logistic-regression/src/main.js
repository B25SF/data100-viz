import {
  Scene,
  Dot,
  MathTex,
  Line,
  DashedLine,
  Circle,
  Polygon,
  Rectangle,
  FunctionGraph,
  Create,
  FadeIn,
  FadeOut,
  Indicate,
  Write,
  GrowFromEdge,
  ReplacementTransform,
} from 'manim-web';
import renderMathInElement from 'katex/contrib/auto-render';
import { installNav } from '../../shared/nav.js';
import '../../shared/stage-fit.js';

// ════════════════════════════ palette ════════════════════════════
const C = {
  white: '#FFFFFF',
  grey: '#888888',
  dim: '#3d3d3d',
  grid: '#29ABCA',
  blue: '#58C4DD',
  red: '#FC6255',
  yellow: '#FFFF00',
  green: '#83C167',
  gold: '#F0AC5F',
  purple: '#9A72AC',
  teal: '#5CD0B3',
  pink: '#D147BD',
};
const LAB = [C.red, C.blue]; // colour of class 0 / class 1

// ════════════════════════════ math ════════════════════════════
const sig = (z) => 1 / (1 + Math.exp(-z));
const nz = (x) => (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x);
const fsm = (v) =>
  v < 0.00005 ? '\\approx 0' : v > 0.99995 ? '\\approx 1' : v < 0.001 || v > 0.999 ? fx(v, 4) : fx(v, 3);
const fx = (x, k = 2) => {
  const v = nz(Number(x.toFixed(k)));
  return (v < 0 ? '-' : '') + Math.abs(v).toFixed(k);
};
const f2 = (x) => fx(x, 2),
  f3 = (x) => fx(x, 3),
  f1 = (x) => fx(x, 1);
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
async function pause(s) {
  if (!FAST) await scene.wait(s * SPEED);
}
// In FAST mode no Animation object is built (constructing one can already alter the mobject).
const fadeIn = (m, s = 0.5) => (FAST ? { __add: m } : new FadeIn(m, { duration: T(s) }));
const fadeOut = (m, s = 0.4) => (FAST ? { __remove: m } : new FadeOut(m, { duration: T(s) }));
const create = (m, s = 0.6) => (FAST ? { __add: m } : new Create(m, { duration: T(s) }));
const write = (m, s = 0.6) => (FAST ? { __add: m } : new Write(m, { duration: T(s) }));
const moveTo = (m, p, s = 0.8) => (FAST ? (m.moveTo(p), null) : m.animate.moveTo(p).withDuration(T(s)));
const recolor = (m, c, s = 0.4) => (FAST ? (m.setColor(c), null) : m.animate.setColor(c).withDuration(T(s)));
const grow = (m, edge = [-1, 0, 0], s = 0.6) => (FAST ? { __add: m } : new GrowFromEdge(m, { edge, duration: T(s) }));
const indicate = (m, c = C.yellow) => (FAST ? null : new Indicate(m, { duration: T(0.6), color: c }));
const morph = (a, b, s = 0.5) =>
  FAST ? [{ __remove: a }, { __add: b }] : new ReplacementTransform(a, b, { duration: T(s) });

// manim-web's italic p glyph is broken: draw it with \mathit{p}. Raw < and > also break TeX.
const safeTex = (l) =>
  l
    .replace(/</g, '\\lt ')
    .replace(/>/g, '\\gt ')
    .replace(/(?<![\\a-zA-Z{])p(?![a-zA-Z])/g, '\\mathit{p}');
const tex = (latex, p, { size = 30, color = C.white } = {}) => {
  const t = new MathTex({ latex: safeTex(latex), fontSize: size, color });
  t.moveTo(p);
  return t;
};
const line = (a, b, color = C.grey, w = 2) => new Line({ start: a, end: b, color, strokeWidth: w });
const dline = (a, b, color = C.grey, w = 2, dash = 0.12) =>
  new DashedLine({ start: a, end: b, color, strokeWidth: w, dashLength: dash });
const dot = (p, color = C.white, r = 0.1) => new Dot({ point: p, radius: r, color });
const ring = (p, color, r = 0.13) => new Circle({ center: p, radius: r, color, fillOpacity: 0, strokeWidth: 3 });
const rect = (cx, cy, w, h, color, op = 0.85, sw = 0) => {
  const r = new Rectangle({
    width: Math.max(0.005, w),
    height: Math.max(0.005, h),
    color,
    fillOpacity: op,
    strokeWidth: sw,
  });
  r.moveTo([cx, cy, 0]);
  return r;
};
const poly = (vs, color, op = 0.12) =>
  new Polygon({ vertices: vs.map((v) => [v[0], v[1], 0]), color, fillOpacity: op, strokeWidth: 0 });
function graph(fn, a, b, P, color = C.blue, w = 3, n = 160) {
  return new FunctionGraph({
    func: fn,
    xRange: [a, b],
    color,
    strokeWidth: w,
    numSamples: n,
    axes: { coordsToPoint: (x, y) => P(x, y), getXRange: () => [a, b, (b - a) / n] },
  });
}

// Lay out a row of separately-animatable TeX pieces, left-aligned at x.
// pieces: string | {t, c, k}. Keyed pieces are slots that values fly into.
async function row(pieces, x, y, { size = 24, color = C.white, gap = 0.07, maxW = 99, align = 'left' } = {}) {
  const ms = pieces.map((p) => {
    const o = typeof p === 'string' ? { t: p } : p;
    const m = new MathTex({ latex: safeTex(o.t), fontSize: size, color: o.c || color });
    m._key = o.k;
    return m;
  });
  await Promise.all(ms.map((m) => m.waitForRender()));
  let ws = ms.map((m) => {
    const w = m.getWidth();
    return Number.isFinite(w) && w > 0
      ? w
      : Math.max(0.15, (m.getLatex().replace(/\\[a-z]+|[{}^_\s]/g, '').length * 0.15 * size) / 28);
  });
  // spacing like TeX: tight against brackets and commas, wider around relations and operators
  const L = ms.map((m) => m.getLatex().trim());
  const OPS = new Set([
    '=',
    '+',
    '-',
    '\\cdot',
    '\\approx',
    '\\Rightarrow',
    '\\lt',
    '\\gt',
    '\\le',
    '\\ge',
    '\\times',
    '/',
  ]);
  const k = size / 28;
  const gapAt = (i) => {
    const A = L[i],
      B = L[i + 1];
    if (OPS.has(A) || OPS.has(B)) return (A === '\\cdot' || B === '\\cdot' || A === '/' || B === '/' ? 0.05 : 0.11) * k;
    if (/[([{\/\-^_]$/.test(A) || /^[)\]},/]/.test(B) || /^\\,?\]/.test(B)) return 0.015 * k;
    if (/^[0-9.]+$/.test(A) && /^[a-z]/.test(B)) return 0.02 * k;
    return gap;
  };
  const gaps = ms.slice(0, -1).map((_, i) => gapAt(i));
  let total = ws.reduce((s, w) => s + w, 0) + gaps.reduce((s, g) => s + g, 0);
  if (total > maxW) {
    const f = maxW / total;
    ms.forEach((m) => m.scale(f));
    ws = ws.map((w) => w * f);
    for (let i = 0; i < gaps.length; i++) gaps[i] *= f;
    total = maxW;
  }
  let cx = align === 'center' ? x - total / 2 : x;
  ms.forEach((m, i) => {
    const comma = L[i] === ',';
    m.moveTo([cx + ws[i] / 2, y - (comma ? 0.1 * k : 0), 0]);
    cx += ws[i] + (gaps[i] || 0);
  });
  ms.byKey = (k) => ms.find((m) => m._key === k);
  ms.slots = () => ms.filter((m) => m._key);
  ms.rest = () => ms.filter((m) => !m._key);
  return ms;
}
async function texL(latex, x, y, o = {}) {
  return (await row([latex], x, y, o))[0];
}

// A copy of `src` flies to `dst`'s spot, then `dst` appears.
function flyAnims(pairs, s = 0.8) {
  if (window.__flyLog)
    for (const [src, dst] of pairs)
      window.__flyLog.push([
        src.getLatex ? src.getLatex() : src.constructor.name,
        dst.getLatex ? dst.getLatex() : dst.constructor.name,
        SECTIONS[sec].id + ':' + cur,
      ]);
  if (FAST) {
    pairs.forEach(([, d]) => scene.add(d));
    return { anims: [], done: () => {} };
  }
  const copies = pairs.map(([src, dst]) => {
    const c = src.copy();
    scene.add(c);
    return [c, dst];
  });
  return {
    anims: copies.map(([c, d]) =>
      c.animate
        .moveTo(d.getCenter())
        .setColor(d._color || d.color || C.white)
        .withDuration(T(s)),
    ),
    done: () => {
      copies.forEach(([c, d]) => {
        scene.remove(c);
        scene.add(d);
      });
    },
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
  if (flown.length)
    await fly(
      flown.map((k) => [src[k], r.byKey(k)]),
      s,
    );
  if (lastSet.size) await play([...lastSet].map((m) => write(m, 0.4)));
}

// ════════════════════════════ state ════════════════════════════
let S;
function resetState() {
  scene.clear();
  S = { work: [], draggables: null, redraw: null, dyn: [] };
  hud(null);
}
const keep = (...ms) => {
  S.work.push(...ms.flat(Infinity).filter(Boolean));
  return ms.length === 1 ? ms[0] : ms;
};
async function cleanSlate() {
  if (!FAST) {
    await freeze();
  }
  resetState();
  if (!FAST) thaw(400);
}
// dynamic objects of a playground: removed and redrawn on every change
function dynSet(objs) {
  (S.dyn || []).forEach((m) => scene.remove(m));
  S.dyn = objs.flat(Infinity).filter(Boolean);
  scene.add(...S.dyn);
  scene.render();
}

// ════════════════════════════ HUD (HTML readouts in world coordinates) ════════════════════════════
const hudEl = document.getElementById('hud');
const KOPTS = { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false };
function hud(items) {
  if (!hudEl) return;
  hudEl.innerHTML = (items || [])
    .map((it) => {
      const left = ((it.x + 7) / 14) * 100,
        top = ((4 - it.y) / 8) * 100;
      const tx = it.align === 'r' ? '-100%' : it.align === 'c' ? '-50%' : '0';
      return `<div class="hud-i" style="left:${left}%;top:${top}%;transform:translate(${tx},-50%);${it.color ? `color:${it.color};` : ''}${it.size ? `font-size:${it.size}px;` : ''}">${it.html}</div>`;
    })
    .join('');
  try {
    renderMathInElement(hudEl, KOPTS);
  } catch (e) {
    /* ignore */
  }
}
const hc = (c, s) => `<span style="color:${c}">${s}</span>`;

// ════════════════════════════ plots ════════════════════════════
// short title above a plot, so it is always clear what is being plotted
const ptitle = (t, x, y) => tex(t, [x, y, 0], { size: 21, color: '#cfcfcf' });
// sigmoid plot: z in [-6, 6], p in [0, 1]
let SG = { ox: -3.75, oy: -3.0, sx: 0.47, sy: 5.0 };
const SP = (z, p) => [SG.ox + z * SG.sx, SG.oy + p * SG.sy, 0];
function sigmoidAxes() {
  const o = [
    line(SP(-6.2, 0), SP(6.2, 0), C.grey, 2),
    line(SP(0, 0), SP(0, 1.1), C.grey, 1.5),
    dline(SP(-6.2, 1), SP(6.2, 1), C.dim, 1.5),
  ];
  for (const z of [-6, -4, -2, 2, 4, 6])
    o.push(tex(String(z), [SP(z, 0)[0], SP(z, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  o.push(tex('0', [SP(0, 0)[0], SP(0, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  o.push(tex('1', [SP(0, 1)[0] - 0.22, SP(0, 1)[1] + 0.15, 0], { size: 16, color: C.grey }));
  o.push(
    tex('z', [SP(6.2, 0)[0] + 0.3, SP(6.2, 0)[1], 0], { size: 26 }),
    tex('p', [SP(0, 1.1)[0], SP(0, 1.1)[1] + 0.25, 0], { size: 26 }),
  );
  return o;
}
const sigCurve = (col = C.blue) => graph(sig, -6.2, 6.2, (z, p) => SP(z, p), col, 3.5);

// cross-entropy plot: p in [0, 1], loss in [0, 4.6]
let LG = { ox: -6.3, oy: -3.0, sx: 5.3, sy: 1.2 };
const LP = (p, l) => [LG.ox + p * LG.sx, LG.oy + Math.min(l, 4.6) * LG.sy, 0];
function lossAxes() {
  const o = [line(LP(0, 0), LP(1.04, 0), C.grey, 2), line(LP(0, 0), LP(0, 4.7), C.grey, 2)];
  for (const p of [0, 0.5, 1])
    o.push(tex(String(p), [LP(p, 0)[0], LP(p, 0)[1] - 0.28, 0], { size: 16, color: C.grey }));
  for (const l of [1, 2, 3, 4])
    o.push(
      tex(String(l), [LP(0, l)[0] - 0.22, LP(0, l)[1], 0], { size: 16, color: C.grey }),
      line([LP(0, l)[0] - 0.06, LP(0, l)[1], 0], [LP(0, l)[0] + 0.06, LP(0, l)[1], 0], C.grey, 2),
    );
  o.push(
    tex('p', [LP(1.04, 0)[0] + 0.25, LP(1, 0)[1], 0], { size: 26 }),
    tex('\\text{loss}', [LP(0, 4.7)[0] + 0.1, LP(0, 4.7)[1] + 0.25, 0], { size: 22 }),
  );
  return o;
}
const lossCurve = (y, col, w = 3.5) =>
  y
    ? graph(
        (p) => -Math.log(p),
        0.0101,
        1,
        (p, l) => LP(p, l),
        col,
        w,
      )
    : graph(
        (p) => -Math.log(1 - p),
        0,
        0.9899,
        (p, l) => LP(p, l),
        col,
        w,
      );

// feature plane: x0 horizontal, x1 vertical
let DG = { ox: -3.9, oy: -0.1, s: 0.9, x: [-2.6, 3.6], y: [-3.1, 3.1] };
const DP = (a, b) => [DG.ox + a * DG.s, DG.oy + b * DG.s, 0];
function plane() {
  const o = [];
  for (let a = Math.ceil(DG.x[0]); a <= DG.x[1]; a++) if (a) o.push(line(DP(a, DG.y[0]), DP(a, DG.y[1]), C.grid, 0.6));
  for (let b = Math.ceil(DG.y[0]); b <= DG.y[1]; b++) if (b) o.push(line(DP(DG.x[0], b), DP(DG.x[1], b), C.grid, 0.6));
  o.forEach((m) => m.setOpacity && m.setOpacity(0.35));
  o.push(line(DP(DG.x[0], 0), DP(DG.x[1], 0), C.grey, 2), line(DP(0, DG.y[0]), DP(0, DG.y[1]), C.grey, 2));
  for (const a of [-2, -1, 1, 2, 3])
    o.push(tex(String(a), [DP(a, 0)[0], DP(a, 0)[1] - 0.25, 0], { size: 15, color: C.grey }));
  for (const b of [-3, -2, -1, 1, 2, 3])
    o.push(tex(String(b), [DP(0, b)[0] - 0.22, DP(0, b)[1], 0], { size: 15, color: C.grey }));
  o.push(
    tex('x_0', [DP(DG.x[1], 0)[0] + 0.3, DP(0, 0)[1], 0], { size: 24 }),
    tex('x_1', [DP(0, 0)[0], DP(0, DG.y[1])[1] + 0.25, 0], { size: 24 }),
  );
  return o;
}
// clip the line a*x0 + b*x1 = k to the plane's box; returns two plane points or null
function clipLine(a, b, k = 0) {
  const [x0, x1] = DG.x,
    [y0, y1] = DG.y,
    pts = [];
  if (Math.abs(b) > 1e-9)
    for (const x of [x0, x1]) {
      const y = (k - a * x) / b;
      if (y >= y0 - 1e-9 && y <= y1 + 1e-9) pts.push([x, y]);
    }
  if (Math.abs(a) > 1e-9)
    for (const y of [y0, y1]) {
      const x = (k - b * y) / a;
      if (x >= x0 - 1e-9 && x <= x1 + 1e-9) pts.push([x, y]);
    }
  const u = [];
  for (const p of pts) if (!u.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) u.push(p);
  return u.length >= 2 ? [u[0], u[1]] : null;
}
// the half of the box where a*x0 + b*x1 >= 0 (as a polygon in world coords)
function halfPlane(a, b, sign = 1) {
  const [x0, x1] = DG.x,
    [y0, y1] = DG.y;
  const box = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const f = (p) => sign * (a * p[0] + b * p[1]);
  const out = [];
  for (let i = 0; i < 4; i++) {
    const p = box[i],
      q = box[(i + 1) % 4],
      fp = f(p),
      fq = f(q);
    if (fp >= 0) out.push(p);
    if (fp >= 0 !== fq >= 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out.length >= 3 ? out.map((p) => DP(p[0], p[1])) : null;
}
function boundaryObjs(th, col = C.yellow) {
  const seg = clipLine(th[0], th[1]);
  const o = [];
  const hp1 = halfPlane(th[0], th[1], 1),
    hp0 = halfPlane(th[0], th[1], -1);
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
  for (const v of [0, 0.5, 1])
    o.push(tex(String(v), [RP(v, 0)[0], RP(v, 0)[1] - 0.26, 0], { size: 15, color: C.grey }));
  for (const v of [0.5, 1]) o.push(tex(String(v), [RP(0, v)[0] - 0.24, RP(0, v)[1], 0], { size: 15, color: C.grey }));
  o.push(
    tex('\\text{FPR}', [RP(0.5, 0)[0], RP(0, 0)[1] - 0.55, 0], { size: 22 }),
    tex('\\text{TPR}', [RP(0, 0.5)[0] - 0.85, RP(0, 0.5)[1], 0], { size: 22 }),
  );
  return o;
}

// threshold data: model probabilities and true labels
const SC = [0.12, 0.24, 0.38, 0.53, 0.64, 0.77, 0.88, 0.95];
const Y5 = [0, 1, 0, 0, 1, 0, 1, 1];
let NLG = { x0: -6.2, w: 5.4, y: 2.75 };
const NL = (p) => [NLG.x0 + p * NLG.w, NLG.y, 0];
function counts(sc, ys, t) {
  const c = { TP: 0, FP: 0, FN: 0, TN: 0 };
  sc.forEach((p, i) => {
    const yh = p >= t ? 1 : 0;
    c[(yh === ys[i] ? 'T' : 'F') + (yh ? 'P' : 'N')]++;
  });
  return c;
}
function numberLine() {
  const o = [line(NL(0), NL(1), C.grey, 2)];
  for (const v of [0, 0.5, 1])
    o.push(
      line([NL(v)[0], NLG.y - 0.08, 0], [NL(v)[0], NLG.y + 0.08, 0], C.grey, 2),
      tex(String(v), [NL(v)[0], NLG.y - 0.32, 0], { size: 15, color: C.grey }),
    );
  o.push(tex('p', [NL(1)[0] + 0.3, NLG.y, 0], { size: 22, color: C.grey }));
  return o;
}
// (FPR, TPR) after each threshold, from T above every score down to T = 0
function rocPath(sc, ys) {
  const P = ys.reduce((s, y) => s + y, 0),
    N = ys.length - P;
  const order = sc.map((p, i) => i).sort((a, b) => sc[b] - sc[a]);
  const pts = [[0, 0]];
  let tp = 0,
    fp = 0;
  for (const i of order) {
    if (ys[i]) tp++;
    else fp++;
    pts.push([N ? fp / N : 0, P ? tp / P : 0, i]);
  }
  return pts;
}

// ════════════════════════════ shared layout constants ════════════════════════════
const RX = 0.55; // left edge of the right-hand panel
const SG0 = { ...SG },
  LG0 = { ...LG },
  DG0 = { ...DG },
  NLG0 = { ...NLG };
const resetGeom = () => {
  SG = { ...SG0 };
  LG = { ...LG0 };
  DG = { ...DG0, x: [...DG0.x], y: [...DG0.y] };
  NLG = { ...NLG0 };
};
// replace the pieces of a row whose text changed (same structure), morphing old into new
async function updRow(old, pieces, x, y, opt, s = 0.45) {
  const nw = await row(pieces, x, y, opt);
  const anims = [],
    out = [];
  nw.forEach((m, i) => {
    const o = old[i];
    if (o && o.getLatex && o.getLatex() === m.getLatex() && Math.abs(o.getCenter()[0] - m.getCenter()[0]) < 0.02) {
      out.push(o);
      return;
    }
    if (o) anims.push(morph(o, m, s));
    else anims.push(fadeIn(m, s));
    out.push(m);
  });
  for (let i = nw.length; i < old.length; i++) anims.push(fadeOut(old[i], s));
  S.work = S.work.filter((m) => !old.includes(m));
  S.work.push(...out);
  await play(anims);
  out.byKey = (k) => nw.byKey(k) && out[nw.indexOf(nw.byKey(k))];
  return out;
}

// ════════════════════════════ Chapter 1: predictions ════════════════════════════
const ch1 = [
  {
    fresh: true,
    cap: 'Logistic regression predicts the probability that $Y = 1$ for an input $\\mathbf{x}$. We write it as $p$.',
    run: async () => {
      resetState();
      resetGeom();
      const f1 = keep(
        await row(
          ['p', '=', '\\hat P_{\\theta}(Y = 1 \\mid \\mathbf{x})', '=', '\\sigma(\\mathbf{x}^T\\theta)'],
          RX,
          3.25,
          { size: 30 },
        ),
      );
      await play(f1.map((m) => fadeIn(m, 0.5)));
    },
  },
  {
    cap: 'The sigmoid $\\sigma$ turns any number $z$ into a probability between 0 and 1.',
    run: async () => {
      const ttl = keep(ptitle('\\text{Sigmoid: } p = \\sigma(z)', SG.ox, 3.55));
      const ax = keep(sigmoidAxes());
      S.curve = keep(sigCurve());
      await play(
        fadeIn(ttl, 0.4),
        ax.map((m) => create(m, 0.5)),
      );
      const f2r = keep(await row(['\\sigma(z)', '=', '1/(1+\\exp(-z))'], RX, 2.45, { size: 30 }));
      await play(
        f2r.map((m) => fadeIn(m, 0.5)),
        create(S.curve, 1.2),
      );
    },
  },
  {
    cap: 'Let’s try an example with fitted parameters $\\hat\\theta = [-0.5,\\ -0.5]$ and the input $\\mathbf{x} = [1,\\ 0]$. First, we compute $z = \\mathbf{x}^T\\hat\\theta$.',
    run: async () => {
      const xr = keep(
        await row(['\\mathbf{x}', '=', '[', { t: '1', k: 'a' }, ',', { t: '0', k: 'b' }, ']'], RX, 1.5, { size: 28 }),
      );
      const tr = keep(
        await row(
          ['\\hat\\theta', '=', '[', { t: '-0.5', k: 'a', c: C.gold }, ',', { t: '-0.5', k: 'b', c: C.gold }, ']'],
          RX + 2.7,
          1.5,
          { size: 28 },
        ),
      );
      await play([...xr, ...tr].map((m) => fadeIn(m, 0.5)));
      const zr = keep(
        await row(
          [
            'z',
            '=',
            { t: '1', k: 'x0' },
            '\\cdot',
            { t: '(-0.5)', k: 't0', c: C.gold },
            '+',
            { t: '0', k: 'x1' },
            '\\cdot',
            { t: '(-0.5)', k: 't1', c: C.gold },
            '=',
            { t: '-0.5', k: 'z', c: C.yellow },
          ],
          RX,
          0.65,
          { size: 28 },
        ),
      );
      await fillRow(
        zr,
        { x0: xr.byKey('a'), t0: tr.byKey('a'), x1: xr.byKey('b'), t1: tr.byKey('b') },
        { last: ['z'] },
      );
      const zd = keep(dot(SP(-0.5, 0), C.yellow, 0.09));
      const zl = keep(tex('-0.5', [SP(-0.5, 0)[0] - 0.1, SP(0, 0)[1] - 0.6, 0], { size: 20, color: C.yellow }));
      await fly([[zr.byKey('z'), zl]], 0.8, [fadeIn(zd, 0.5)]);
      S.zr = zr;
    },
  },
  {
    cap: 'Next, we plug $z$ into the sigmoid to get $p$.',
    run: async () => {
      const pv = sig(-0.5);
      const pr0 = keep(
        await row(
          [
            'p',
            '=',
            '\\sigma(',
            { t: '-0.5', k: 'z' },
            ')',
            '=',
            '1/(1+\\exp(-',
            { t: '(-0.5)', k: 'z2' },
            '))',
            '=',
            '1/(1+\\exp(0.5))',
          ],
          RX,
          -0.2,
          { size: 28, maxW: 6.3 },
        ),
      );
      await fillRow(pr0, { z: S.zr.byKey('z'), z2: S.zr.byKey('z') });
      const pr = keep(
        await row(
          ['=', '1/(1+', { t: '1.65', k: 'e' }, ')', '=', '1/2.65', '\\approx', { t: '0.38', k: 'p', c: C.teal }],
          RX + 0.4,
          -0.85,
          { size: 28 },
        ),
      );
      await fillRow(pr, {}, { last: ['p'] });
      const up = keep(dline(SP(-0.5, 0), SP(-0.5, pv), C.white, 2));
      const cd = keep(dot(SP(-0.5, pv), C.teal, 0.11));
      const across = keep(dline(SP(-0.5, pv), SP(0, pv), C.white, 2));
      await play(create(up, 0.6));
      await play(fadeIn(cd, 0.3), create(across, 0.4));
      const pl = keep(tex('0.38', [SP(0, pv)[0] + 0.45, SP(0, pv)[1], 0], { size: 20, color: C.teal }));
      await fly([[pr.byKey('p'), pl]], 0.8);
      S.pr = pr;
      S.cd = cd;
    },
  },
  {
    cap: 'To turn $p$ into a prediction, we pick a threshold $T = 0.5$ and predict $\\hat y = 1$ when $p \\ge T$, and $\\hat y = 0$ otherwise.',
    sub: 'With $T = 0.5$, $p \\ge T$ exactly when $z \\ge 0$.',
    run: async () => {
      const tl = keep(dline(SP(-6.2, 0.5), SP(6.2, 0.5), C.yellow, 2));
      const tlab = keep(
        await row(['T =', { t: '0.5', k: 'v' }], SP(4.4, 0.5)[0], SP(0, 0.5)[1] + 0.25, { size: 20, color: C.yellow }),
      );
      await play(
        create(tl, 0.6),
        tlab.map((m) => fadeIn(m, 0.4)),
      );
      const y1 = keep(tex('\\hat y = 1', [SP(3.2, 0.72)[0], SP(0, 0.72)[1], 0], { size: 22, color: C.blue }));
      const y0 = keep(tex('\\hat y = 0', [SP(-3.6, 0.28)[0], SP(0, 0.28)[1], 0], { size: 22, color: C.red }));
      await play(fadeIn(y1, 0.4), fadeIn(y0, 0.4));
      const dr = keep(
        await row(
          [
            { t: '0.38', k: 'p', c: C.teal },
            '\\lt',
            { t: '0.5', k: 'T', c: C.yellow },
            '\\Rightarrow',
            { t: '\\hat y = 0', k: 'y', c: C.red },
          ],
          RX,
          -1.75,
          { size: 28 },
        ),
      );
      await fillRow(dr, { p: S.pr.byKey('p'), T: tlab.byKey('v') }, { last: ['y'] });
      await play(recolor(S.cd, C.red, 0.5));
    },
  },
];

// ════════════════════════════ Chapter 2: cross-entropy loss ════════════════════════════
const ch2 = [
  {
    cap: 'Now let’s measure how good a prediction is. The cross-entropy loss of one point compares the predicted probability $p$ with the true label $y$.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      const ax = keep(lossAxes());
      const ttl = keep(ptitle('\\text{Cross-entropy loss of one point, as } p \\text{ changes}', -3.6, 3.55));
      await play(
        fadeIn(ttl, 0.4),
        ax.map((m) => create(m, 0.5)),
      );
      ax.push(ttl);
      const f = keep(
        await row(['\\text{cross-entropy loss}', '=', '-[\\,y\\log p', '+', '(1-y)\\log(1-p)\\,]'], RX, 3.25, {
          size: 26,
          maxW: 6.4,
        }),
      );
      await play(f.map((m) => fadeIn(m, 0.5)));
      S.ce1 = keep(lossCurve(1, C.blue));
      S.ce0 = keep(lossCurve(0, C.red));
      const l1 = keep(tex('y = 1', [LP(0.16, 3.6)[0], LP(0, 3.6)[1], 0], { size: 22, color: C.blue }));
      const l0 = keep(tex('y = 0', [LP(0.84, 3.6)[0], LP(0, 3.6)[1], 0], { size: 22, color: C.red }));
      await play(create(S.ce1, 1.0), create(S.ce0, 1.0));
      await play(fadeIn(l1, 0.4), fadeIn(l0, 0.4));
      S.cef = f;
      S.keepSet = new Set([...ax, ...f, S.ce1, S.ce0, l1, l0]);
    },
  },
  {
    cap: 'Notice that the label $y$ works like a switch: it keeps only one of the two terms.',
    run: async () => {
      const r1 = keep(
        await row(
          [
            'y = 1:',
            '-[\\,1\\cdot\\log p',
            '+',
            { t: '0\\cdot\\log(1-p)', k: 'off' },
            '\\,]',
            '=',
            { t: '-\\log p', k: 'res', c: C.blue },
          ],
          RX,
          2.3,
          { size: 26 },
        ),
      );
      await fillRow(r1, {}, { last: ['res'] });
      await play(recolor(r1.byKey('off'), C.dim, 0.5), indicate(S.ce1, C.blue));
      const r0 = keep(
        await row(
          [
            'y = 0:',
            '-[\\,',
            { t: '0\\cdot\\log p', k: 'off' },
            '+',
            '1\\cdot\\log(1-p)\\,]',
            '=',
            { t: '-\\log(1-p)', k: 'res', c: C.red },
          ],
          RX,
          1.55,
          { size: 26 },
        ),
      );
      await fillRow(r0, {}, { last: ['res'] });
      await play(recolor(r0.byKey('off'), C.dim, 0.5), indicate(S.ce0, C.red));
    },
  },
  {
    cap: 'Why the minus sign? $\\log p$ is negative, so the minus sign turns it into a penalty: the less probability the model gives the true class, the larger the loss.',
    run: async () => {
      const cases = [
        [0.8, 0.75],
        [0.09, 0.0],
      ];
      for (const [p, y] of cases) {
        const l = -Math.log(p);
        const r = keep(
          await row(
            [
              'y = 1,\\ p = ' + p + ':',
              '-\\log(',
              { t: String(p), k: 'p' },
              ')',
              '\\approx',
              { t: f2(l), k: 'l', c: C.blue },
            ],
            RX,
            y,
            { size: 26 },
          ),
        );
        await fillRow(r, {}, { last: ['l'] });
        const d = keep(dot(LP(p, l), C.blue, 0.11));
        const g = keep(dline(LP(p, 0), LP(p, l), C.grey, 1.5));
        const lab = keep(tex(f2(l), [LP(p, l)[0] + 0.45, LP(p, l)[1] + 0.15, 0], { size: 20, color: C.blue }));
        await play(create(g, 0.5), fadeIn(d, 0.4));
        await fly([[r.byKey('l'), lab]], 0.7);
      }
    },
  },
  {
    cap: 'To score the model on a whole dataset, we average the loss over all $n$ points. This average is the empirical risk $R(\\theta)$. Let’s compute it for two points with $\\hat\\theta = [0,\\ 0]$.',
    run: async () => {
      // keep the plot and the loss formula, clear the worked rows
      const go = S.work.filter((m) => !S.keepSet.has(m));
      await play(go.map((m) => fadeOut(m, 0.35)));
      go.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !go.includes(m));
      const R = keep(
        await row(
          ['R(\\theta)', '=', '-\\tfrac{1}{n}\\sum_{i=1}^{n}[\\,y_i\\log p_i + (1-y_i)\\log(1-p_i)\\,]'],
          RX,
          2.5,
          { size: 24 },
        ),
      );
      await play(R.map((m) => fadeIn(m, 0.5)));
      const TXc = [RX + 0.25, RX + 1.15, RX + 2.05, RX + 2.95];
      const hdr = keep(['i', 'x_0', 'x_1', 'y'].map((t, j) => tex(t, [TXc[j], 1.75, 0], { size: 22, color: C.grey })));
      const data = [
        [2, 2, 0],
        [1, -1, 1],
      ];
      S.tab2 = data.map((d, i) =>
        keep([
          tex(String(i + 1), [TXc[0], 1.2 - i * 0.5, 0], { size: 24, color: C.grey }),
          ...d.map((v, j) =>
            tex(String(v), [TXc[j + 1], 1.2 - i * 0.5, 0], { size: 24, color: j === 2 ? LAB[v] : C.white }),
          ),
        ]),
      );
      const th = keep(
        await row(
          ['\\hat\\theta', '=', '[', { t: '0', k: 'a', c: C.gold }, ',', { t: '0', k: 'b', c: C.gold }, ']'],
          RX + 3.9,
          1.2,
          { size: 26 },
        ),
      );
      await play(
        hdr.map((m) => fadeIn(m, 0.4)),
        S.tab2.flat().map((m) => fadeIn(m, 0.4)),
        th.map((m) => fadeIn(m, 0.4)),
      );
      S.pz = [];
      for (let i = 0; i < 2; i++) {
        const [a, b] = data[i];
        const r = keep(
          await row(
            [
              `z_${i + 1}`,
              '=',
              { t: String(a), k: 'a' },
              '\\cdot',
              { t: '0', k: 't0', c: C.gold },
              '+',
              { t: par(b), k: 'b' },
              '\\cdot',
              { t: '0', k: 't1', c: C.gold },
              '=',
              { t: '0', k: 'z' },
              '\\Rightarrow',
              `p_${i + 1} = \\sigma(0) =`,
              { t: '0.5', k: 'p', c: C.teal },
            ],
            RX,
            0.25 - i * 0.6,
            { size: 24, maxW: 6.3 },
          ),
        );
        await fillRow(
          r,
          { a: S.tab2[i][1], b: S.tab2[i][2], t0: th.byKey('a'), t1: th.byKey('b') },
          { last: ['z', 'p'] },
        );
        S.pz.push(r);
      }
    },
  },
  {
    cap: 'Each point uses the term that matches its label, and the risk is the average of the two losses.',
    run: async () => {
      const l = -Math.log(0.5);
      const a = keep(
        await row(
          [
            '\\text{point 1},\\ y = 0:',
            '-\\log(1-',
            { t: '0.5', k: 'p' },
            ')',
            '=',
            '-\\log(0.5)',
            '\\approx',
            { t: f3(l), k: 'l', c: C.red },
          ],
          RX,
          -1.15,
          { size: 24 },
        ),
      );
      await fillRow(a, { p: S.pz[0].byKey('p') }, { last: ['l'] });
      const b = keep(
        await row(
          [
            '\\text{point 2},\\ y = 1:',
            '-\\log(',
            { t: '0.5', k: 'p' },
            ')',
            '\\approx',
            { t: f3(l), k: 'l', c: C.blue },
          ],
          RX,
          -1.75,
          { size: 24 },
        ),
      );
      await fillRow(b, { p: S.pz[1].byKey('p') }, { last: ['l'] });
      // both points have p = 0.5; read each loss off its own curve and over to the loss axis
      const g = keep([dline(LP(0.5, 0), LP(0.5, l), C.white, 1.5), dline(LP(0, l), LP(0.5, l), C.white, 1.5)]);
      const gl = keep([
        tex('p_1 = p_2 = 0.5', [LP(0.5, 0)[0], LP(0, 0)[1] - 0.6, 0], { size: 18, color: C.teal }),
        tex(f3(l), [LP(0, l)[0] - 0.42, LP(0, l)[1], 0], { size: 18, color: C.gold }),
      ]);
      await play(
        g.map((m) => create(m, 0.5)),
        gl.map((m) => fadeIn(m, 0.4)),
      );
      const r = keep(
        await row(
          [
            'R(\\hat\\theta)',
            '=',
            '\\tfrac12(',
            { t: f3(l), k: 'a', c: C.red },
            '+',
            { t: f3(l), k: 'b', c: C.blue },
            ')',
            '\\approx',
            { t: f3(l), k: 'v', c: C.gold },
            '=',
            '\\log 2',
          ],
          RX,
          -2.6,
          { size: 26 },
        ),
      );
      await fillRow(r, { a: a.byKey('l'), b: b.byKey('l') }, { last: ['v'] });
    },
  },
];

// ════════════════════════════ Chapter 3: decision boundary, separability ════════════════════════════
const D2 = [
  [2, 2, 0],
  [1, -1, 1],
];
async function pointObjsA(data) {
  const out = [];
  for (const [a, b, y] of data) {
    const d = dot(DP(a, b), LAB[y], 0.12);
    const lab = await row(
      ['(', { t: String(a), k: 'a' }, ',', { t: String(b), k: 'b' }, ')'],
      DP(a, b)[0] + (b < 0 && a <= 1 ? -0.6 : 0.55),
      DP(a, b)[1] + (b < 0 ? -0.3 : 0.28),
      { size: 18, color: LAB[y], align: 'center' },
    );
    out.push({ d, lab });
  }
  return out;
}
// the point appears and its coordinates fly in from its row of the table
async function showPoint(o, trow) {
  await play(
    fadeIn(o.d, 0.5),
    o.lab.rest().map((m) => fadeIn(m, 0.5)),
  );
  await fly(
    [
      [trow[1], o.lab.byKey('a')],
      [trow[2], o.lab.byKey('b')],
    ],
    0.7,
  );
}
async function dataTable(data, y0 = 3.6) {
  const TXc = [RX + 0.25, RX + 1.15, RX + 2.05, RX + 2.95];
  const hdr = keep(['i', 'x_0', 'x_1', 'y'].map((t, j) => tex(t, [TXc[j], y0, 0], { size: 22, color: C.grey })));
  const rows = data.map((d, i) =>
    keep([
      tex(String(i + 1), [TXc[0], y0 - 0.55 - i * 0.5, 0], { size: 24, color: C.grey }),
      ...d.map((v, j) =>
        tex(String(v), [TXc[j + 1], y0 - 0.55 - i * 0.5, 0], { size: 24, color: j === 2 ? LAB[v] : C.white }),
      ),
    ]),
  );
  await play(
    hdr.map((m) => fadeIn(m, 0.4)),
    rows.flat().map((m) => fadeIn(m, 0.4)),
  );
  return rows;
}
// z_i = th0*a + th1*b, written out with the feature values flying in from the table
async function zRow(i, th, trow, y, { thTex, extra = [] } = {}) {
  const [a, b] = [Number(trow[1].getLatex()), Number(trow[2].getLatex())];
  const z = th[0] * a + th[1] * b;
  const r = keep(
    await row(
      [
        `z_${i + 1}`,
        '=',
        { t: thTex ? thTex[0] : String(th[0]), c: C.gold },
        '\\cdot',
        { t: par(a), k: 'a' },
        { t: th[1] < 0 ? '-' : '+' },
        { t: thTex ? thTex[1] : String(Math.abs(th[1])), c: C.gold },
        '\\cdot',
        { t: par(b), k: 'b' },
        '=',
        { t: fx(z, Number.isInteger(z) ? 0 : 2), k: 'z', c: C.yellow },
        ...extra,
      ],
      RX,
      y,
      { size: 24, maxW: 6.4 },
    ),
  );
  await fillRow(r, { a: trow[1], b: trow[2] }, { last: ['z', ...extra.filter((e) => e.k).map((e) => e.k)] });
  return r;
}
const ch3 = [
  {
    cap: 'Let’s plot the same two points, colored by label: blue for $y = 1$ and red for $y = 0$.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      S.plane = keep([...plane(), ptitle('\\text{The data}', DG.ox + 0.2, 3.55)]);
      await play(S.plane.map((m) => fadeIn(m, 0.5)));
      S.tab3 = await dataTable(D2);
      S.pts3 = await pointObjsA(D2);
      keep(S.pts3.map((o) => [o.d, o.lab]));
      for (let i = 0; i < S.pts3.length; i++) await showPoint(S.pts3[i], S.tab3[i]);
    },
  },
  {
    cap: 'The decision boundary is where $p$ equals $T$. With $T = 0.5$ this happens where $z = 0$, so for $\\hat\\theta = [-0.5,\\ -0.5]$ the boundary is the line $-0.5x_0 - 0.5x_1 = 0$.',
    run: async () => {
      const th = [-0.5, -0.5];
      const thr = keep(
        await row(['\\hat\\theta', '=', '[', { t: '-0.5', c: C.gold }, ',', { t: '-0.5', c: C.gold }, ']'], RX, 1.75, {
          size: 26,
        }),
      );
      await play(thr.map((m) => fadeIn(m, 0.4)));
      const bo = keep(boundaryObjs(th));
      await play(bo.map((m) => (m instanceof Line ? create(m, 0.8) : fadeIn(m, 0.6))));
      front3();
      const r1 = await zRow(0, th, S.tab3[0], 0.95, {
        extra: ['\\Rightarrow', { t: '\\hat y = 0', k: 'y', c: C.red }],
      });
      const r2 = await zRow(1, th, S.tab3[1], 0.3, {
        extra: ['\\Rightarrow', { t: '\\text{on the boundary } (p = 0.5)', k: 'y', c: C.yellow }],
      });
      S.b1 = [...thr, ...bo, ...r1, ...r2];
    },
  },
  {
    cap: 'These two classes are linearly separable: a single line can put every blue point on one side and every red point on the other. With no intercept and $T = 0.5$, our boundary always passes through the origin. The line $x_1 = 0$ works, and so do the dashed ones.',
    sub: 'We leave out the intercept only to keep the example simple. With an intercept term, the boundary could be any line, not just one through the origin.',
    run: async () => {
      await play(S.b1.map((m) => fadeOut(m, 0.4)));
      S.b1.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !S.b1.includes(m));
      S.sep = keep(boundaryObjs([0, -1]));
      await play(S.sep.map((m) => (m instanceof Line ? create(m, 0.8) : fadeIn(m, 0.6))));
      // other boundaries this model can draw: with no intercept, every boundary passes through the origin
      const alt = keep(
        [
          [-0.5, 1, 0],
          [0.5, 1, 0],
        ].map(([a, b, k]) => {
          const sg = clipLine(a, b, k);
          return dline(DP(...sg[0]), DP(...sg[1]), C.yellow, 1.5);
        }),
      );
      alt.forEach((m) => m.setOpacity && m.setOpacity(0.5));
      await play(alt.map((m) => create(m, 0.7)));
      front3();
      const lb = keep(tex('x_1 = 0', [DP(3.0, 0)[0], DP(0, 0.35)[1], 0], { size: 22, color: C.yellow }));
      await play(fadeIn(lb, 0.4));
      S.alt = alt;
    },
  },
  {
    cap: 'Now let’s take $\\theta = c\\cdot[0,\\ -1]$. Its boundary is $x_1 = 0$ for every $c \\gt 0$, but a larger $c$ multiplies every $z$, which pushes $p_1$ toward 0 and $p_2$ toward 1.',
    run: async () => {
      await play(S.alt.map((m) => fadeOut(m, 0.3)));
      const thr = keep(await row(['\\theta', '=', { t: 'c', c: C.gold }, '\\cdot[0, -1]'], RX, 1.75, { size: 26 }));
      await play(thr.map((m) => fadeIn(m, 0.4)));
      // z_i = x_i^T theta, written out: the features come from the table
      const zs = [];
      for (let i = 0; i < 2; i++) {
        const [a, bb] = D2[i],
          zc = 0 * a + -1 * bb;
        const r = keep(
          await row(
            [
              `z_${i + 1}`,
              '=',
              { t: 'c', c: C.gold },
              '\\cdot(',
              { t: '0', c: C.gold },
              '\\cdot',
              { t: par(a), k: 'a' },
              '+',
              { t: '(-1)', c: C.gold },
              '\\cdot',
              { t: par(bb), k: 'b' },
              ')',
              '=',
              { t: (zc < 0 ? '-' : '') + (Math.abs(zc) === 1 ? '' : Math.abs(zc)) + 'c', k: 'z', c: C.yellow },
              '\\Rightarrow',
              `p_${i + 1}`,
              '=',
              {
                t: `\\sigma(${(zc < 0 ? '-' : '') + (Math.abs(zc) === 1 ? '' : Math.abs(zc))}c)`,
                k: 'p',
                c: i ? C.blue : C.red,
              },
            ],
            RX,
            1.05 - i * 0.6,
            { size: 24, maxW: 6.4 },
          ),
        );
        await fillRow(r, { a: S.tab3[i][1], b: S.tab3[i][2] }, { last: ['z', 'p'] });
        zs.push(r);
      }
      const rr = keep(await row(['R(\\theta)', '=', '\\tfrac12[-\\log(1-p_1) - \\log p_2]'], RX, -0.15, { size: 24 }));
      await play(rr.map((m) => fadeIn(m, 0.4)));
      const CX = [RX + 0.25, RX + 1.75, RX + 3.85, RX + 5.6];
      const hdr = keep(
        ['c', 'p_1 = \\sigma(-2c)', 'p_2 = \\sigma(c)', 'R(\\theta)'].map((t, j) =>
          tex(t, [CX[j], -0.75, 0], { size: 20, color: j === 0 ? C.gold : C.grey }),
        ),
      );
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.cRows = [];
      let labs = null;
      for (const [k, c] of [1, 2, 4, 8].entries()) {
        const p1 = sig(-2 * c),
          p2 = sig(c),
          R = (-Math.log(1 - p1) - Math.log(p2)) / 2;
        const yy = -1.3 - k * 0.52;
        const v1 = fsm(p1),
          v2 = fsm(p2);
        const c1 = await row(
          [`\\sigma(${-2 * c})`, ...(v1.startsWith('\\approx') ? [] : ['=']), { t: v1, k: 'v' }],
          CX[1],
          yy,
          { size: 20, color: C.red, align: 'center' },
        );
        const c2 = await row([`\\sigma(${c})`, '=', { t: v2, k: 'v' }], CX[2], yy, {
          size: 20,
          color: C.blue,
          align: 'center',
        });
        const cells = [
          tex(String(c), [CX[0], yy, 0], { size: 24, color: C.gold }),
          c1,
          c2,
          tex(fsm(R), [CX[3], yy, 0], { size: 22, color: C.white }),
        ];
        keep(cells);
        S.cRows.push({ c, R, cell: cells[3] });
        await play(cells.flat().map((m) => fadeIn(m, 0.4)));
        if (c === 1) {
          // where the R column comes from, worked once
          const l1 = -Math.log(1 - p1),
            l2 = -Math.log(p2);
          const w = keep(
            await row(
              [
                'c = 1:\\ R(\\theta)',
                '=',
                '\\tfrac12[-\\log(1-',
                { t: f3(p1), k: 'a', c: C.red },
                ')',
                '-',
                '\\log(',
                { t: f3(p2), k: 'b', c: C.blue },
                ')]',
                '=',
                '\\tfrac12(',
                f3(l1),
                '+',
                f3(l2),
                ')',
                '=',
                { t: f3(R), k: 'v' },
              ],
              RX,
              -3.45,
              { size: 20, maxW: 6.4 },
            ),
          );
          await fillRow(w, { a: cells[1].byKey('v'), b: cells[2].byKey('v') }, { last: ['v'] });
          await play(indicate(cells[3], C.white));
        }
        // the probabilities next to the points follow c
        const nl = [
          tex(`p_1 ${p1 < 0.00005 ? '' : '='} ${fsm(p1)}`, [DP(2, 2)[0] + 0.6, DP(2, 2)[1] - 0.3, 0], {
            size: 18,
            color: C.red,
          }),
          tex(`p_2 ${p2 > 0.99995 ? '' : '='} ${fsm(p2)}`, [DP(1, -1)[0] + 0.85, DP(1, -1)[1] - 0.65, 0], {
            size: 18,
            color: C.blue,
          }),
        ];
        if (labs) {
          await play(morph(labs[0], nl[0]), morph(labs[1], nl[1]));
          S.work = S.work.filter((m) => !labs.includes(m));
        } else await play(nl.map((m) => fadeIn(m, 0.4)));
        keep(nl);
        labs = nl;
      }
    },
  },
  {
    cap: 'As $c$ grows, the risk keeps getting smaller but never reaches 0, because $\\sigma$ never outputs exactly 0 or 1. This means gradient descent keeps growing $\\theta$ and never converges.',
    run: async () => {
      // swap the feature plane for a plot of R against c; the table stays
      const left = S.work.filter((m) => {
        const x = m.getCenter ? m.getCenter()[0] : 0;
        return x < RX - 0.2;
      });
      await play(left.map((m) => fadeOut(m, 0.4)));
      left.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !left.includes(m));
      const CP = (c, r) => [-6.2 + c * 0.6, -3.0 + r * 6.0, 0];
      S.CP = CP;
      const ax = keep([
        line(CP(0, 0), CP(10.2, 0), C.grey, 2),
        line(CP(0, 0), CP(0, 0.78), C.grey, 2),
        tex('c', [CP(10.2, 0)[0] + 0.25, CP(0, 0)[1], 0], { size: 24, color: C.gold }),
        tex('R(\\theta)', [CP(0, 0.78)[0] + 0.1, CP(0, 0.78)[1] + 0.25, 0], { size: 22 }),
        ptitle('\\text{Average loss } R(\\theta) \\text{ for } \\theta = c\\cdot[0,\\ -1]', -3.2, 3.55),
      ]);
      for (const c of [0, 2, 4, 6, 8, 10])
        ax.push(...keep([tex(String(c), [CP(c, 0)[0], CP(c, 0)[1] - 0.27, 0], { size: 15, color: C.grey })]));
      for (const r of [0.2, 0.4, 0.6])
        ax.push(...keep([tex(String(r), [CP(0, r)[0] - 0.3, CP(0, r)[1], 0], { size: 15, color: C.grey })]));
      await play(ax.map((m) => create(m, 0.5)));
      const Rc = (c) => (-Math.log(1 - sig(-2 * c)) - Math.log(sig(c))) / 2;
      const g = keep(graph(Rc, 0, 10, (c, r) => CP(c, r), C.blue, 3.5));
      await play(create(g, 1.2));
      const dots = S.cRows.map((o) => dot(CP(o.c, o.R), C.white, 0.08));
      keep(dots);
      const rl = S.cRows.map((o) =>
        tex(fsm(o.R), [CP(o.c, o.R)[0] + 0.35, CP(o.c, o.R)[1] + 0.3, 0], { size: 16, color: C.white }),
      );
      keep(rl);
      await fly(
        S.cRows.map((o, i) => [o.cell, rl[i]]),
        0.8,
        dots.map((d) => fadeIn(d, 0.6)),
      );
      const z0 = keep(dline(CP(0, 0), CP(10, 0), C.yellow, 1.5));
      const zl = keep(
        tex('\\text{never reaches } 0', [CP(6.2, 0.13)[0], CP(0, 0.13)[1], 0], { size: 20, color: C.yellow }),
      );
      await play(create(z0, 0.6), fadeIn(zl, 0.5));
      S.Rc = Rc;
    },
  },
  {
    cap: 'Regularization fixes this by adding a penalty $\\lambda\\sum_j \\theta_j^2$ for large weights. Now the objective has its minimum at a finite $c$, so gradient descent converges.',
    run: async () => {
      const lam = 0.05,
        CP = S.CP;
      const obj = (c) => S.Rc(c) + lam * c * c;
      const r = keep(
        await row(
          ['R(\\theta) + \\lambda\\sum_j\\theta_j^2', '=', 'R(\\theta) +', { t: '0.05', c: C.gold }, 'c^2'],
          -6.4,
          2.95,
          { size: 24 },
        ),
      );
      await play(r.map((m) => fadeIn(m, 0.4)));
      const sub = keep(
        tex('(\\lambda = 0.05,\\ \\textstyle\\sum_j\\theta_j^2 = 0^2 + (-c)^2 = c^2)', [-3.6, 2.45, 0], {
          size: 18,
          color: C.grey,
        }),
      );
      await play(fadeIn(sub, 0.4));
      const g = keep(graph(obj, 0, 3.6, (c, v) => CP(c, v), C.gold, 3.5));
      await play(create(g, 1.0));
      let best = 0,
        bv = 9;
      for (let c = 0; c <= 6; c += 0.001) {
        const v = obj(c);
        if (v < bv) {
          bv = v;
          best = c;
        }
      }
      const m = keep(dot(CP(best, bv), C.gold, 0.11));
      const ml = keep(
        tex(`\\text{minimum at } c \\approx ${f2(best)}`, [CP(best, bv)[0] + 1.4, CP(best, bv)[1] + 0.35, 0], {
          size: 20,
          color: C.gold,
        }),
      );
      await play(fadeIn(m, 0.4), fadeIn(ml, 0.4));
    },
  },
  {
    cap: 'What if we add a third point $(3, -2)$ with $y = 0$? The data is still linearly separable, for example by the boundary of $\\theta = [-3,\\ -4]$.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      const D3 = [...D2, [3, -2, 0]];
      S.plane = keep([...plane(), ptitle('\\text{The data}', DG.ox + 0.2, 3.55)]);
      scene.add(...S.plane);
      S.tab3 = await dataTable(D3);
      S.pts3 = await pointObjsA(D3);
      keep(S.pts3.map((o) => [o.d, o.lab]));
      scene.add(S.pts3[0].d, ...S.pts3[0].lab, S.pts3[1].d, ...S.pts3[1].lab);
      await showPoint(S.pts3[2], S.tab3[2]);
      const th = [-3, -4];
      const thr = keep(
        await row(['\\theta', '=', '[', { t: '-3', c: C.gold }, ',', { t: '-4', c: C.gold }, ']'], RX, 1.2, {
          size: 26,
        }),
      );
      await play(thr.map((m) => fadeIn(m, 0.4)));
      const bo = keep(boundaryObjs(th));
      await play(bo.map((m) => (m instanceof Line ? create(m, 0.8) : fadeIn(m, 0.6))));
      front3();
      const rs = [];
      for (let i = 0; i < 3; i++) {
        const z = th[0] * D3[i][0] + th[1] * D3[i][1],
          yh = z >= 0 ? 1 : 0;
        rs.push(
          await zRow(i, th, S.tab3[i], 0.45 - i * 0.6, {
            extra: ['\\Rightarrow', { t: `\\hat y = ${yh}`, k: 'y', c: LAB[yh] }],
          }),
        );
      }
      const acc = keep(await row(['\\text{accuracy}', '=', '3/3'], RX, -1.6, { size: 26, color: C.green }));
      await play(acc.map((m) => write(m, 0.5)));
    },
  },
];
function front3() {
  for (const o of S.pts3 || []) {
    const l = [].concat(o.lab);
    scene.remove(o.d, ...l);
    scene.add(o.d, ...l);
  }
}

// ════════════════════════════ Chapter 4: confusion matrix and metrics ════════════════════════════
const Y4 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
const YH4 = [0, 1, 1, 1, 1, 1, 1, 0, 0, 0];
const KIND = (y, yh) => (yh === y ? 'T' : 'F') + (yh ? 'P' : 'N');
const KCOL = { TP: C.green, TN: C.teal, FP: C.gold, FN: C.pink };
const CX4 = (i) => -4.5 + i * 1.08;
const CELL = { TN: [-4.0, -0.75], FP: [-1.9, -0.75], FN: [-4.0, -2.0], TP: [-1.9, -2.0] };
const ch4 = [
  {
    cap: 'Here are ten points, each with its true label $y$ and the model’s predicted label $\\hat y$.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      const lab = keep([
        tex('y', [-5.9, 3.15, 0], { size: 28, color: C.grey }),
        tex('\\hat y', [-5.9, 2.5, 0], { size: 28, color: C.grey }),
      ]);
      S.yc = Y4.map((v, i) => tex(String(v), [CX4(i), 3.15, 0], { size: 28, color: LAB[v] }));
      S.yhc = YH4.map((v, i) => tex(String(v), [CX4(i), 2.5, 0], { size: 28, color: LAB[v] }));
      keep(S.yc, S.yhc);
      await play(
        lab.map((m) => fadeIn(m, 0.4)),
        S.yc.map((m) => fadeIn(m, 0.5)),
        S.yhc.map((m) => fadeIn(m, 0.5)),
      );
    },
  },
  {
    cap: 'We give each outcome a name. The second word is the prediction (positive means $\\hat y = 1$, negative means $\\hat y = 0$), and the first word says whether that prediction was right.',
    run: async () => {
      S.tags = Y4.map((y, i) => {
        const k = KIND(y, YH4[i]);
        const t = tex(`\\text{${k}}`, [CX4(i), 1.8, 0], { size: 24, color: KCOL[k] });
        t._kind = k;
        return t;
      });
      keep(S.tags);
      for (let i = 0; i < 10; i++) await play(fadeIn(S.tags[i], FAST ? 0.01 : 0.25));
    },
  },
  {
    cap: 'Next, we count each kind of outcome into the confusion matrix.',
    run: async () => {
      const W4 = 2.0,
        H4 = 1.15;
      const frame = keep(Object.values(CELL).map(([x, y]) => rect(x, y, W4, H4, C.grey, 0, 1.5)));
      const hd = keep([
        ptitle('\\text{Confusion matrix}', -2.95, 0.75),
        tex('\\hat y = 0', [CELL.TN[0], 0.2, 0], { size: 22, color: C.grey }),
        tex('\\hat y = 1', [CELL.FP[0], 0.2, 0], { size: 22, color: C.grey }),
        tex('y = 0', [-5.6, CELL.TN[1], 0], { size: 22, color: C.grey }),
        tex('y = 1', [-5.6, CELL.FN[1], 0], { size: 22, color: C.grey }),
      ]);
      await play(
        frame.map((m) => create(m, 0.5)),
        hd.map((m) => fadeIn(m, 0.5)),
      );
      S.cnt = {};
      for (const k of ['TN', 'FP', 'FN', 'TP']) {
        const [x, y] = CELL[k];
        const nm = keep(tex(`\\text{${k}}`, [x, y + 0.27, 0], { size: 20, color: KCOL[k] }));
        const n = Y4.filter((v, i) => KIND(v, YH4[i]) === k).length;
        const num = keep(tex(String(n), [x, y - 0.2, 0], { size: 34, color: KCOL[k] }));
        const src = S.tags.filter((t) => t._kind === k);
        const f = flyAnims(
          src.map((t) => [t, nm]),
          0.8,
        );
        await play(f.anims);
        f.done();
        await play(write(num, 0.4));
        S.cnt[k] = num;
      }
    },
  },
  {
    cap: 'From these four counts we can compute accuracy, precision and recall.',
    run: async () => {
      const c = S.cnt;
      const a = keep(
        await row(
          [
            '\\text{accuracy}',
            '=',
            '(\\text{TP}+\\text{TN})/n',
            '=',
            '(',
            { t: '2', k: 'tp', c: KCOL.TP },
            '+',
            { t: '1', k: 'tn', c: KCOL.TN },
            ')/10',
            '=',
            { t: '3/10', k: 'v' },
          ],
          RX,
          -0.3,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(a, { tp: c.TP, tn: c.TN }, { last: ['v'] });
      const p = keep(
        await row(
          [
            '\\text{precision}',
            '=',
            '\\text{TP}/(\\text{TP}+\\text{FP})',
            '=',
            { t: '2', k: 'a', c: KCOL.TP },
            '/(',
            { t: '2', k: 'b', c: KCOL.TP },
            '+',
            { t: '4', k: 'c', c: KCOL.FP },
            ')',
            '=',
            { t: '1/3', k: 'v' },
          ],
          RX,
          -1.15,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(p, { a: c.TP, b: c.TP, c: c.FP }, { last: ['v'] });
      const r = keep(
        await row(
          [
            '\\text{recall}',
            '=',
            '\\text{TP}/(\\text{TP}+\\text{FN})',
            '=',
            { t: '2', k: 'a', c: KCOL.TP },
            '/(',
            { t: '2', k: 'b', c: KCOL.TP },
            '+',
            { t: '3', k: 'c', c: KCOL.FN },
            ')',
            '=',
            { t: '2/5', k: 'v' },
          ],
          RX,
          -2.0,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(r, { a: c.TP, b: c.TP, c: c.FN }, { last: ['v'] });
      S.prRows = { p, r };
    },
  },
  {
    cap: 'Which one should we care about? Precision matters when a false alarm is costly, such as an expensive treatment. Recall matters when a miss is costly, such as a deadly disease.',
    sub: 'Accuracy counts every error the same way, which can hide poor performance on a rare class.',
    run: async () => {
      const box = (x, y, col) => rect(x, y, 2.0, 1.15, col, 0, 3.5);
      const pb = keep(box(...CELL.FP, KCOL.FP));
      const pl = keep(tex('\\text{false alarm}', [CELL.FP[0] + 1.75, CELL.FP[1], 0], { size: 18, color: KCOL.FP }));
      await play(
        create(pb, 0.5),
        fadeIn(pl, 0.4),
        S.prRows.p.map((m) => indicate(m, KCOL.FP)),
      );
      const rb = keep(box(...CELL.FN, KCOL.FN));
      const rl = keep(tex('\\text{miss}', [CELL.FN[0], CELL.FN[1] - 0.85, 0], { size: 18, color: KCOL.FN }));
      await play(
        create(rb, 0.5),
        fadeIn(rl, 0.4),
        S.prRows.r.map((m) => indicate(m, KCOL.FN)),
      );
    },
  },
];

// ════════════════════════════ Chapter 5: thresholds, ROC, precision vs recall ════════════════════════════
async function scorePoints(ys = Y5) {
  S.ys = ys;
  const o = keep([...numberLine(), ptitle('\\text{Predicted probabilities}', -3.5, 3.75)]);
  S.rings = SC.map((p, i) => ring(NL(p), LAB[S.ys[i]]));
  S.fills = SC.map((p, i) => dot(NL(p), LAB[S.ys[i]], 0.11));
  S.plab = SC.map((p, i) => tex(String(p), [NL(p)[0], NLG.y + 0.34, 0], { size: 14, color: C.grey }));
  keep(S.rings, S.plab);
  await play(
    o.map((m) => create(m, 0.5)),
    S.rings.map((m) => fadeIn(m, 0.5)),
    S.plab.map((m) => fadeIn(m, 0.5)),
  );
  S.filled = SC.map(() => false);
}
function fillAnims(t) {
  const a = [];
  SC.forEach((p, i) => {
    const on = p >= t;
    if (on && !S.filled[i]) {
      a.push(fadeIn(S.fills[i], 0.3));
      S.work.push(S.fills[i]);
    }
    if (!on && S.filled[i]) {
      a.push(fadeOut(S.fills[i], 0.3));
      S.work = S.work.filter((m) => m !== S.fills[i]);
    }
    S.filled[i] = on;
  });
  return a;
}
const tMarker = (t) => [line([NL(t)[0], NLG.y - 0.3, 0], [NL(t)[0], NLG.y + 0.3, 0], C.yellow, 3.5)];
const SPC = '\\phantom{X}';
const countPieces = (c) => [
  { t: '\\text{TP}', c: C.blue },
  { t: String(c.TP), k: 'TP', c: C.blue },
  SPC,
  { t: '\\text{FP}', c: C.red },
  { t: String(c.FP), k: 'FP', c: C.red },
  SPC,
  { t: '\\text{FN}', c: C.blue },
  { t: String(c.FN), k: 'FN', c: C.blue },
  SPC,
  { t: '\\text{TN}', c: C.red },
  { t: String(c.TN), k: 'TN', c: C.red },
];
const tprPieces = (c) => [
  '\\text{TPR}',
  '=',
  '\\text{TP}/(\\text{TP}+\\text{FN})',
  '=',
  { t: String(c.TP), k: 'a', c: C.blue },
  '/(',
  { t: String(c.TP), k: 'b', c: C.blue },
  '+',
  { t: String(c.FN), k: 'c', c: C.blue },
  ')',
  '=',
  { t: f2(c.TP / (c.TP + c.FN)), k: 'v', c: C.yellow },
];
const fprPieces = (c) => [
  '\\text{FPR}',
  '=',
  '\\text{FP}/(\\text{FP}+\\text{TN})',
  '=',
  { t: String(c.FP), k: 'a', c: C.red },
  '/(',
  { t: String(c.FP), k: 'b', c: C.red },
  '+',
  { t: String(c.TN), k: 'c', c: C.red },
  ')',
  '=',
  { t: f2(c.FP / (c.FP + c.TN)), k: 'v', c: C.yellow },
];
const ROW_OPT = { size: 24, maxW: 6.2 };
// thresholds for the sweep: 1, then one value in each gap between neighbouring probabilities (0.95 | 0.88 | ... | 0.12)
const SWEEP_T = [1, 0.9, 0.8, 0.7, 0.6, 0.45, 0.3, 0.2, 0.1];
const ch5 = [
  {
    cap: 'Suppose a model gives each of these 8 points a probability $p$. Blue points have $y = 1$ and red points have $y = 0$.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      await scorePoints();
    },
  },
  {
    cap: 'Let’s pick a threshold $T = 0.6$. Points with $p \\ge T$ are predicted 1 (filled). We count TP, FP, FN and TN, then compute the true positive rate (TPR) and false positive rate (FPR).',
    run: async () => {
      const t = 0.6,
        c = counts(SC, Y5, t);
      S.tm = keep(tMarker(t));
      S.tl = keep(
        await row(['T =', { t: '0.6', k: 'v' }], NL(t)[0] - 0.35, NLG.y + 0.62, { size: 20, color: C.yellow }),
      );
      await play(
        S.tm.map((m) => create(m, 0.4)),
        S.tl.map((m) => fadeIn(m, 0.4)),
      );
      await play(fillAnims(t));
      S.cr = keep(await row(countPieces(c), -6.6, 1.55, { size: 26, gap: 0.12 }));
      await play(S.cr.rest().map((m) => fadeIn(m, 0.3)));
      for (const k of ['TP', 'FP', 'FN', 'TN']) {
        const idx = SC.map((p, i) => i).filter((i) => KIND(Y5[i], SC[i] >= t ? 1 : 0) === k);
        await play(
          idx.map((i) => indicate(S.filled[i] ? S.fills[i] : S.rings[i], C.yellow)),
          write(S.cr.byKey(k), 0.4),
        );
      }
      S.tpr = keep(await row(tprPieces(c), -6.6, 0.6, ROW_OPT));
      await fillRow(S.tpr, { a: S.cr.byKey('TP'), b: S.cr.byKey('TP'), c: S.cr.byKey('FN') }, { last: ['v'] });
      S.fpr = keep(await row(fprPieces(c), -6.6, -0.2, ROW_OPT));
      await fillRow(S.fpr, { a: S.cr.byKey('FP'), b: S.cr.byKey('FP'), c: S.cr.byKey('TN') }, { last: ['v'] });
      S.rax = keep([
        ...rocAxes(),
        ptitle('\\text{ROC curve: one point per threshold}', RP(0.5, 0)[0], RP(0, 1)[1] + 0.75),
      ]);
      await play(S.rax.map((m) => create(m, 0.5)));
      const f = c.FP / (c.FP + c.TN),
        tp = c.TP / (c.TP + c.FN);
      const g = keep([dline(RP(f, 0), RP(f, tp), C.yellow, 1.5), dline(RP(0, tp), RP(f, tp), C.yellow, 1.5)]);
      const pt = keep(dot(RP(f, tp), C.white, 0.11));
      const pl = keep(
        await row(
          ['(', { t: f2(f), k: 'f', c: C.yellow }, ',', { t: f2(tp), k: 't', c: C.yellow }, ')'],
          RP(f, tp)[0] + 0.15,
          RP(f, tp)[1] + 0.32,
          { size: 20 },
        ),
      );
      await play(
        g.map((m) => create(m, 0.5)),
        fadeIn(pt, 0.4),
      );
      await fillRow(pl, { f: S.fpr.byKey('v'), t: S.tpr.byKey('v') });
      S.single = [...g, pt, ...pl];
    },
  },
  {
    cap: 'Now let’s lower $T$ one gap at a time, always between two neighbouring points. Each step moves one point past $T$ and adds one point to the ROC curve, from bottom left (high $T$) to top right (low $T$).',
    run: async () => {
      await play(S.single.map((m) => fadeOut(m, 0.3)));
      S.single.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !S.single.includes(m));
      const path = rocPath(SC, Y5);
      // start above every score: nothing predicted 1, the point (0, 0)
      let t = 1.0;
      await setT(t);
      const start = keep(dot(RP(0, 0), C.white, 0.09));
      await play(fadeIn(start, 0.3));
      S.rocSegs = [];
      for (let k = 1; k < path.length; k++) {
        // T sits between two neighbouring probabilities, so exactly one more point crosses it
        const i = path[k][2];
        t = SWEEP_T[k];
        await setT(t, 0.4);
        const seg = keep(line(RP(path[k - 1][0], path[k - 1][1]), RP(path[k][0], path[k][1]), LAB[Y5[i]], 4));
        await play(create(seg, 0.4));
        S.rocSegs.push(seg);
      }
      const end = keep(dot(RP(1, 1), C.white, 0.09));
      await play(fadeIn(end, 0.3));
      S.path = path;
    },
  },
  {
    cap: 'To sum up the whole ROC curve in one number, we use the area under it, called the AUC.',
    run: async () => {
      const path = S.path,
        cells = [];
      for (let k = 1; k < path.length; k++) {
        const [f0, t0] = path[k - 1],
          [f1] = path[k];
        if (f1 > f0) for (let j = 0; j < Math.round(t0 * 4); j++) cells.push([f0 + 0.125, j * 0.25 + 0.125]);
      }
      const sh = keep(
        cells.map(([f, t]) => rect(RP(f, t)[0], RP(f, t)[1], 0.25 * RG.s - 0.04, 0.25 * RG.s - 0.04, C.teal, 0.28)),
      );
      for (const m of sh) await play(fadeIn(m, FAST ? 0.01 : 0.12));
      // why the grid has 16 cells
      const why = keep([
        await texL('4 \\text{ points with } y = 1 \\text{: each moves TPR up by } 1/4', -6.6, -0.95, {
          size: 22,
          color: C.blue,
        }),
        await texL('4 \\text{ points with } y = 0 \\text{: each moves FPR right by } 1/4', -6.6, -1.5, {
          size: 22,
          color: C.red,
        }),
        await texL('\\text{so the square has } 4 \\times 4 = 16 \\text{ cells}', -6.6, -2.05, {
          size: 22,
          color: C.grey,
        }),
      ]);
      for (const m of why) await play(fadeIn(m, 0.4));
      const a = keep(
        await row(
          [
            '\\text{AUC}',
            '=',
            { t: String(cells.length), k: 'n', c: C.teal },
            '/',
            '16',
            '=',
            { t: f2(cells.length / 16), k: 'v', c: C.teal },
          ],
          -6.6,
          -2.85,
          { size: 26 },
        ),
      );
      await fillRow(a, {}, { last: ['v'] });
      const perfect = keep([dline(RP(0, 0), RP(0, 1), C.white, 2), dline(RP(0, 1), RP(1, 1), C.white, 2)]);
      const rnd = keep(dline(RP(0, 0), RP(1, 1), C.grey, 2));
      const pl = keep(
        tex('\\text{perfect: AUC} = 1', [RP(0.3, 1)[0], RP(0, 1)[1] + 0.3, 0], { size: 18, color: C.white }),
      );
      const rl = keep(
        tex('\\text{random: AUC} \\approx 0.5', [RP(0.72, 0.5)[0] + 0.2, RP(0, 0.5)[1] - 0.25, 0], {
          size: 18,
          color: C.grey,
        }),
      );
      await play(
        perfect.map((m) => create(m, 0.6)),
        create(rnd, 0.6),
      );
      await play(fadeIn(pl, 0.4), fadeIn(rl, 0.4));
    },
  },
  {
    cap: 'For comparison, here is a perfect predictor. It gives every $y = 1$ point a higher probability than every $y = 0$ point, so as we lower $T$, all blue points are predicted 1 before any red point is.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      const YP = [0, 0, 0, 0, 1, 1, 1, 1];
      await scorePoints(YP);
      const rax = keep([
        ...rocAxes(),
        ptitle('\\text{ROC curve of a perfect predictor}', RP(0.5, 0)[0], RP(0, 1)[1] + 0.75),
      ]);
      await play(rax.map((m) => create(m, 0.5)));
      const path = rocPath(SC, YP);
      await setT(1);
      const st0 = keep(dot(RP(0, 0), C.white, 0.09));
      await play(fadeIn(st0, 0.3));
      for (let k = 1; k < path.length; k++) {
        const i = path[k][2];
        await setT(SWEEP_T[k], 0.3);
        const seg = keep(line(RP(path[k - 1][0], path[k - 1][1]), RP(path[k][0], path[k][1]), LAB[YP[i]], 4));
        await play(create(seg, 0.3));
      }
      // the corner (0, 1): one threshold separates the classes perfectly
      const cd = keep(dot(RP(0, 1), C.yellow, 0.13));
      const cl = keep(
        tex('T = 0.6:\\ \\text{TPR} = 1,\\ \\text{FPR} = 0', [RP(0.3, 1)[0], RP(0, 1)[1] - 0.35, 0], {
          size: 18,
          color: C.yellow,
        }),
      );
      await play(fadeIn(cd, 0.4), fadeIn(cl, 0.4));
      // every grid cell lies under the curve
      const cells = [];
      for (let a = 0; a < 4; a++)
        for (let b = 0; b < 4; b++)
          cells.push(
            rect(
              RP(a * 0.25 + 0.125, 0)[0],
              RP(0, b * 0.25 + 0.125)[1],
              0.25 * RG.s - 0.04,
              0.25 * RG.s - 0.04,
              C.teal,
              0.28,
            ),
          );
      keep(cells);
      await play(cells.map((m) => fadeIn(m, 0.6)));
      const a = keep(
        await row(
          ['\\text{AUC}', '=', { t: '16', c: C.teal }, '/', '16', '=', { t: '1', k: 'v', c: C.teal }],
          -6.6,
          -1.2,
          { size: 26 },
        ),
      );
      await fillRow(a, {}, { last: ['v'] });
    },
  },
  {
    cap: 'Let’s look at the ROC curves of four different models. Suppose each model must keep its FPR at 0.1. Then we compare their TPR at FPR = 0.1: the higher it is, the better.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      const ax = keep([...rocAxes(), ptitle('\\text{ROC curves of four models}', RP(0.5, 0)[0], RP(0, 1)[1] + 0.75)]);
      await play(ax.map((m) => create(m, 0.5)));
      const m2 = (f) => Math.pow(f, 0.155);
      const curves = [
        {
          name: 'model 1',
          col: C.white,
          objs: [line(RP(0, 0), RP(0, 1), C.white, 3.5), line(RP(0, 1), RP(1, 1), C.white, 3.5)],
          at: 1,
        },
        {
          name: 'model 2',
          col: C.blue,
          objs: [graph(m2, 0.0005, 1, (f, t) => RP(f, t), C.blue, 3.5, 200)],
          at: m2(0.1),
        },
        {
          name: 'model 3',
          col: C.gold,
          objs: [
            dline(RP(0, 0), RP(0, 0.8), C.gold, 3.5),
            dline(RP(0, 0.8), RP(0.6, 0.8), C.gold, 3.5),
            dline(RP(0.6, 0.8), RP(0.6, 1), C.gold, 3.5),
            dline(RP(0.6, 1), RP(1, 1), C.gold, 3.5),
          ],
          at: 0.8,
        },
        { name: 'model 4', col: C.grey, objs: [line(RP(0, 0), RP(1, 1), C.grey, 3)], at: 0.1 },
      ];
      const leg = [];
      for (const [k, c] of curves.entries()) {
        keep(c.objs);
        const sw = keep(line([-6.5, 3.2 - k * 0.55, 0], [-6.0, 3.2 - k * 0.55, 0], c.col, 4));
        const nm = keep(tex(`\\text{${c.name}}`, [-5.25, 3.2 - k * 0.55, 0], { size: 22, color: c.col }));
        await play(
          c.objs.map((m) => create(m, 0.7)),
          create(sw, 0.4),
          fadeIn(nm, 0.4),
        );
        leg.push(nm);
      }
      const v = keep(dline(RP(0.1, 0), RP(0.1, 1.03), C.yellow, 2));
      const vl = keep(
        tex('\\text{FPR} = 0.1', [RP(0.1, 0)[0] + 0.15, RP(0, 1.03)[1] + 0.3, 0], { size: 18, color: C.yellow }),
      );
      await play(create(v, 0.5), fadeIn(vl, 0.4));
      const vals = [];
      for (const [k, c] of curves.entries()) {
        const d = keep(dot(RP(0.1, c.at), c.col, 0.09));
        const r = keep(
          await row(['\\text{TPR} =', { t: f2(c.at), k: 'v', c: c.col }], -4.3, 3.2 - k * 0.55, {
            size: 22,
            color: C.grey,
          }),
        );
        const lb = keep(
          tex(f2(c.at), [RP(0.1, c.at)[0] + 0.42, RP(0.1, c.at)[1] - (k === 2 ? 0.2 : 0.18), 0], {
            size: 16,
            color: c.col,
          }),
        );
        await play(fadeIn(d, 0.3), fadeIn(lb, 0.3));
        await fillRow(r, { v: lb });
        vals.push({ k, at: c.at, src: r.byKey('v') });
      }
      vals.sort((a, b) => b.at - a.at);
      const pieces = [];
      vals.forEach((o, j) => {
        if (j) pieces.push('\\gt');
        pieces.push({ t: `\\text{model ${o.k + 1}}`, k: 'm' + j, c: curves[o.k].col });
      });
      const rk = keep(await row(pieces, -6.6, 0.4, { size: 24, maxW: 6.6 }));
      await fillRow(rk, Object.fromEntries(vals.map((o, j) => ['m' + j, leg[o.k]])));
    },
  },
  {
    cap: 'Finally, how do precision and recall change with $T$? Raising $T$ predicts 1 less often but more reliably, so precision tends to rise while recall falls. Lowering $T$ does the opposite.',
    run: async () => {
      await cleanSlate();
      resetGeom();
      await scorePoints();
      S.cr = null;
      const BX = { p: 3.0, r: 5.2 },
        BY = -3.2,
        BH = 3.6;
      const ax = keep([
        line([1.9, BY, 0], [6.3, BY, 0], C.grey, 2),
        dline([1.9, BY + BH, 0], [6.3, BY + BH, 0], C.dim, 1.5),
        tex('1', [1.7, BY + BH, 0], { size: 15, color: C.grey }),
        tex('0', [1.7, BY, 0], { size: 15, color: C.grey }),
        tex('\\text{precision}', [BX.p, BY - 0.35, 0], { size: 22, color: C.gold }),
        tex('\\text{recall}', [BX.r, BY - 0.35, 0], { size: 22, color: C.green }),
        ptitle('\\text{Precision and recall at the current } T', 4.1, BY + BH + 0.55),
      ]);
      await play(ax.map((m) => fadeIn(m, 0.4)));
      S.bars = null;
      for (const t of [0.6, 0.85, 0.2]) {
        await setT(t, 0.5, { pr: true });
        const c = counts(SC, Y5, t),
          P = c.TP / (c.TP + c.FP),
          R = c.TP / (c.TP + c.FN);
        const nb = [
          rect(BX.p, BY + (P * BH) / 2, 1.1, P * BH, C.gold, 0.85),
          rect(BX.r, BY + (R * BH) / 2, 1.1, R * BH, C.green, 0.85),
        ];
        if (!S.bars) {
          keep(nb);
          await play(grow(nb[0], [0, -1, 0]), grow(nb[1], [0, -1, 0]));
        } else {
          await play(morph(S.bars[0], nb[0], 0.6), morph(S.bars[1], nb[1], 0.6));
          S.work = S.work.filter((m) => !S.bars.includes(m));
          keep(nb);
        }
        S.bars = nb;
        await pause(0.6);
      }
    },
  },
];
const precPieces = (c) => [
  '\\text{precision}',
  '=',
  '\\text{TP}/(\\text{TP}+\\text{FP})',
  '=',
  { t: String(c.TP), k: 'a', c: C.blue },
  '/(',
  { t: String(c.TP), k: 'b', c: C.blue },
  '+',
  { t: String(c.FP), k: 'c', c: C.red },
  ')',
  '=',
  { t: f2(c.TP / (c.TP + c.FP)), k: 'v', c: C.gold },
];
const recPieces = (c) => [
  '\\text{recall}',
  '=',
  '\\text{TP}/(\\text{TP}+\\text{FN})',
  '=',
  { t: String(c.TP), k: 'a', c: C.blue },
  '/(',
  { t: String(c.TP), k: 'b', c: C.blue },
  '+',
  { t: String(c.FN), k: 'c', c: C.blue },
  ')',
  '=',
  { t: f2(c.TP / (c.TP + c.FN)), k: 'v', c: C.green },
];
// move the threshold: marker, fills, counts and the rate rows all update together
async function setT(t, s = 0.4, { pr = false } = {}) {
  const c = counts(SC, S.ys, t);
  const tm = tMarker(t);
  const tlP = ['T =', { t: t >= 1 ? '1' : String(t), k: 'v' }];
  if (!S.tm) {
    S.tm = keep(tm);
    S.tl = keep(await row(tlP, NL(t)[0] - 0.35, NLG.y + 0.62, { size: 20, color: C.yellow }));
    await play(
      tm.map((m) => create(m, 0.3)),
      S.tl.map((m) => fadeIn(m, 0.3)),
    );
  } else {
    const nl = await row(tlP, NL(t)[0] - 0.35, NLG.y + 0.62, { size: 20, color: C.yellow });
    await play(
      S.tm.map((m) => moveTo(m, [NL(t)[0], NLG.y, 0], s)),
      S.tl.map((m, i) => morph(m, nl[i], s)),
    );
    S.work = S.work.filter((m) => !S.tl.includes(m));
    S.tl = keep(nl);
  }
  await play(fillAnims(t));
  const rowsDef = pr
    ? [
        ['cr', countPieces, 1.55, { size: 26, gap: 0.12 }],
        ['prc', precPieces, 0.6, ROW_OPT],
        ['rcl', recPieces, -0.2, ROW_OPT],
      ]
    : [
        ['cr', countPieces, 1.55, { size: 26, gap: 0.12 }],
        ['tpr', tprPieces, 0.6, ROW_OPT],
        ['fpr', fprPieces, -0.2, ROW_OPT],
      ];
  for (const [key, fn, y, opt] of rowsDef) {
    if (!S[key]) {
      S[key] = keep(await row(fn(c), -6.6, y, opt));
      await play(S[key].map((m) => fadeIn(m, 0.3)));
    } else S[key] = await updRow(S[key], fn(c), -6.6, y, opt, s);
  }
}

// ════════════════════════════ Playgrounds ════════════════════════════
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const slider = (id, label, min, max, step, val) =>
  `<label>${label} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="val" id="${id}-v"></span></label>`;
const $ = (id) => document.getElementById(id);

// --- A: sigmoid, threshold and cross-entropy loss
function pgARedraw() {
  const st = S.pa,
    z = st.z,
    p = sig(z),
    yh = p >= st.T ? 1 : 0,
    y = st.y;
  const o = [];
  o.push(dline(SP(-6.2, st.T), SP(6.2, st.T), C.yellow, 2));
  o.push(dline(SP(z, 0), SP(z, p), C.white, 1.5), dline(SP(z, p), SP(0, p), C.white, 1.5));
  o.push(dot(SP(z, p), LAB[yh], 0.13));
  o.push(
    lossCurve(1, y === 1 ? C.blue : C.dim, y === 1 ? 3.5 : 2),
    lossCurve(0, y === 0 ? C.red : C.dim, y === 0 ? 3.5 : 2),
  );
  const l = ce(y, clamp(p, 1e-9, 1 - 1e-9));
  o.push(dline(LP(p, 0), LP(p, l), C.grey, 1.5), dot(LP(p, l), LAB[y], 0.12));
  dynSet(o);
  const dim = (on, s) => (on ? s : hc('#555', s));
  hud([
    {
      x: -6.6,
      y: 3.6,
      html: `$p = 1/(1+\\exp(-z)) = 1/(1+\\exp(${f1(-z)})) = 1/(1+${f2(Math.exp(-z))}) = ${f2(p)}$`,
      size: 16,
    },
    {
      x: -6.6,
      y: 3.05,
      html: `$${f2(p)} ${yh ? '\\ge' : '\\lt'} T = ${f2(st.T)} \\quad\\Rightarrow\\quad$ ${hc(LAB[yh], `$\\hat y = ${yh}$`)}`,
      size: 16,
    },
    { x: 0.9, y: 3.6, html: 'cross-entropy loss $= -[\\,y\\log p + (1-y)\\log(1-p)\\,]$', size: 16 },
    {
      x: 0.9,
      y: 3.05,
      html: `$= -[\\,$${dim(y === 1, `$${y}\\cdot\\log(${f2(p)})$`)} $+$ ${dim(y === 0, `$${1 - y}\\cdot\\log(${f2(1 - p)})$`)}$\\,] = $ <b style="color:${LAB[y]}">${f2(l)}</b>`,
      size: 16,
    },
    { x: SP(6.2, st.T)[0], y: SP(0, st.T)[1] + 0.22, align: 'r', html: `T = ${f2(st.T)}`, color: C.yellow, size: 14 },
  ]);
  for (const [id, v] of [
    ['a-z', f1(z)],
    ['a-t', f2(st.T)],
  ]) {
    const e = $(id + '-v');
    if (e) e.textContent = v;
  }
}
const PG_A = {
  id: 'pg-sigmoid',
  name: 'Sigmoid & loss',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Drag the point along the sigmoid or use the sliders. The threshold decides $\\hat y$, and the label $y$ decides which loss curve applies.',
      controls: `<div class="ctl">${slider('a-z', '$z$', -6, 6, 0.1, -0.5)}${slider('a-t', '$T$', 0.05, 0.95, 0.01, 0.5)}<label>$y$ <select id="a-y"><option value="1">1</option><option value="0">0</option></select></label></div>`,
      run: async () => {
        resetState();
        SG = { ox: -3.75, oy: -3.15, sx: 0.46, sy: 4.4 };
        LG = { ox: 1.0, oy: -3.15, sx: 5.3, sy: 0.95 };
        scene.add(
          ...sigmoidAxes(),
          sigCurve(),
          ...lossAxes(),
          ptitle('\\text{Sigmoid: } p = \\sigma(z)', SG.ox, 2.35),
          ptitle('\\text{Cross-entropy loss of this point}', LG.ox + 2.65, 2.35),
        );
        S.pa = { z: -0.5, T: 0.5, y: 1 };
        S.draggables = [
          {
            w: () => SP(S.pa.z, sig(S.pa.z)),
            move: (wx) => {
              S.pa.z = Math.round(clamp((wx - SG.ox) / SG.sx, -6, 6) * 10) / 10;
              const e = $('a-z');
              if (e) e.value = S.pa.z;
              pgARedraw();
            },
          },
        ];
        S.redraw = pgARedraw;
      },
      bind: () => {
        $('a-z').oninput = (e) => {
          S.pa.z = +e.target.value;
          pgARedraw();
        };
        $('a-t').oninput = (e) => {
          S.pa.T = +e.target.value;
          pgARedraw();
        };
        $('a-y').value = String(S.pa.y);
        $('a-y').onchange = (e) => {
          S.pa.y = +e.target.value;
          pgARedraw();
        };
        renderMathInElement($('ctl'), KOPTS);
      },
    },
  ],
};

// --- B: decision boundary and the effect of scaling theta
function pgBRedraw() {
  const st = S.pb,
    th = [st.t0 * st.c, st.t1 * st.c];
  const pts = st.pts.slice(0, st.n);
  const o = [...boundaryObjs(th)];
  let R = 0,
    ok = 0;
  const rows = [];
  pts.forEach(([a, b, y], i) => {
    const z = th[0] * a + th[1] * b,
      p = clamp(sig(z), 1e-12, 1 - 1e-12),
      yh = sig(z) >= 0.5 ? 1 : 0,
      l = ce(y, p);
    R += l;
    ok += yh === y ? 1 : 0;
    o.push(
      dot(DP(a, b), LAB[y], 0.13),
      tex(String(i + 1), [DP(a, b)[0] + 0.25, DP(a, b)[1] + 0.25, 0], { size: 18, color: LAB[y] }),
    );
    if (yh !== y) o.push(ring(DP(a, b), C.yellow, 0.22));
    rows.push({
      x: RX,
      y: 1.25 - i * 0.55,
      size: 15,
      html: `${hc(LAB[y], `point ${i + 1}`)} $(${a}, ${b}),\\ y = ${y}$: &nbsp;$z = ${f2(z)},\\ p = ${p < 0.001 ? p.toExponential(1) : f3(p)}$, &nbsp;cross-entropy loss $= ${l < 0.001 ? l.toExponential(1) : f3(l)}$`,
    });
  });
  R /= pts.length;
  dynSet(o);
  hud([
    {
      x: RX,
      y: 3.55,
      html: `$\\theta = c\\cdot[\\theta_0,\\ \\theta_1] = ${f1(st.c)}\\cdot[${f1(st.t0)},\\ ${f1(st.t1)}] = [${f2(th[0])},\\ ${f2(th[1])}]$`,
      size: 16,
      color: C.gold,
    },
    {
      x: RX,
      y: 2.95,
      html: `boundary: $${f2(th[0])}\\,x_0 ${th[1] < 0 ? '-' : '+'} ${f2(Math.abs(th[1]))}\\,x_1 = 0$`,
      size: 16,
      color: C.yellow,
    },
    {
      x: RX,
      y: 2.35,
      html: 'blue side: $\\hat y = 1$, &nbsp;red side: $\\hat y = 0$, &nbsp;yellow ring: misclassified',
      size: 13,
      color: '#888',
    },
    ...rows,
    {
      x: RX,
      y: 1.25 - pts.length * 0.55 - 0.3,
      html: `average loss $R(\\theta) = ${R < 0.001 ? R.toExponential(2) : f3(R)}$ &nbsp;&nbsp; accuracy $= ${ok}/${pts.length}$`,
      size: 18,
    },
  ]);
  for (const [id, v] of [
    ['b-t0', f1(st.t0)],
    ['b-t1', f1(st.t1)],
    ['b-c', f1(st.c)],
  ]) {
    const e = $(id + '-v');
    if (e) e.textContent = v;
  }
}
const PG_B = {
  id: 'pg-boundary',
  name: 'Decision boundary',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Drag the points and set $\\theta$. Then try increasing $c$: the boundary stays in place, but when the data is separable the risk keeps falling.',
      controls: `<div class="ctl">${slider('b-t0', '$\\theta_0$', -4, 4, 0.1, 0)}${slider('b-t1', '$\\theta_1$', -4, 4, 0.1, -1)}${slider('b-c', '$c$', 0.5, 8, 0.1, 1)}<label><input type="checkbox" id="b-3"> third point</label></div>`,
      run: async () => {
        resetState();
        resetGeom();
        scene.add(...plane(), ptitle('\\text{The data and the decision boundary}', DG.ox + 0.2, 3.55));
        S.pb = {
          t0: 0,
          t1: -1,
          c: 1,
          n: 2,
          pts: [
            [2, 2, 0],
            [1, -1, 1],
            [3, -2, 0],
          ],
        };
        S.draggables = S.pb.pts.map((p, i) => ({
          w: () => (i < S.pb.n ? DP(p[0], p[1]) : [99, 99, 0]),
          move: (wx, wy) => {
            p[0] = clamp(Math.round((wx - DG.ox) / DG.s), -2, 3);
            p[1] = clamp(Math.round((wy - DG.oy) / DG.s), -3, 3);
            pgBRedraw();
          },
        }));
        S.redraw = pgBRedraw;
      },
      bind: () => {
        for (const k of ['t0', 't1', 'c'])
          $('b-' + k).oninput = (e) => {
            S.pb[k] = +e.target.value;
            pgBRedraw();
          };
        $('b-3').checked = S.pb.n === 3;
        $('b-3').onchange = (e) => {
          S.pb.n = e.target.checked ? 3 : 2;
          pgBRedraw();
        };
        renderMathInElement($('ctl'), KOPTS);
      },
    },
  ],
};

// --- C: threshold sweep, ROC curve, precision and recall
function pgCRedraw() {
  const st = S.pc,
    t = st.T,
    c = counts(st.sc, Y5, t);
  const o = [...tMarker(t)];
  st.sc.forEach((p, i) => {
    o.push(ring(NL(p), LAB[Y5[i]]));
    if (p >= t) o.push(dot(NL(p), LAB[Y5[i]], 0.11));
    o.push(tex(f2(p), [NL(p)[0], NLG.y + 0.34, 0], { size: 13, color: C.grey }));
  });
  const path = rocPath(st.sc, Y5);
  for (let k = 1; k < path.length; k++)
    o.push(line(RP(path[k - 1][0], path[k - 1][1]), RP(path[k][0], path[k][1]), LAB[Y5[path[k][2]]], 3.5));
  const tpr = c.TP / (c.TP + c.FN),
    fpr = c.FP / (c.FP + c.TN);
  o.push(
    dline(RP(fpr, 0), RP(fpr, tpr), C.yellow, 1.5),
    dline(RP(0, tpr), RP(fpr, tpr), C.yellow, 1.5),
    dot(RP(fpr, tpr), C.yellow, 0.12),
  );
  let auc = 0;
  for (let k = 1; k < path.length; k++) auc += (path[k][0] - path[k - 1][0]) * path[k - 1][1];
  dynSet(o);
  const prec = c.TP + c.FP ? c.TP / (c.TP + c.FP) : NaN;
  hud([
    { x: NL(t)[0], y: NLG.y + 0.7, align: 'c', html: `T = ${f2(t)}`, color: C.yellow, size: 14 },
    {
      x: -6.6,
      y: 1.6,
      html: `${hc(C.blue, 'TP')} ${c.TP} &nbsp; ${hc(C.red, 'FP')} ${c.FP} &nbsp; ${hc(C.blue, 'FN')} ${c.FN} &nbsp; ${hc(C.red, 'TN')} ${c.TN} &nbsp; <span style="color:#777">(filled = predicted 1)</span>`,
      size: 17,
    },
    {
      x: -6.6,
      y: 0.85,
      html: `TPR $= ${c.TP}/(${c.TP}+${c.FN}) =$ <b style="color:${C.yellow}">${f2(tpr)}</b>`,
      size: 17,
    },
    {
      x: -6.6,
      y: 0.3,
      html: `FPR $= ${c.FP}/(${c.FP}+${c.TN}) =$ <b style="color:${C.yellow}">${f2(fpr)}</b>`,
      size: 17,
    },
    {
      x: -6.6,
      y: -0.45,
      html: `precision $= ${c.TP}/(${c.TP}+${c.FP}) =$ <b style="color:${C.gold}">${Number.isNaN(prec) ? 'undefined' : f2(prec)}</b>`,
      size: 17,
    },
    {
      x: -6.6,
      y: -1.0,
      html: `recall $= ${c.TP}/(${c.TP}+${c.FN}) =$ <b style="color:${C.green}">${f2(tpr)}</b>`,
      size: 17,
    },
    { x: -6.6, y: -1.75, html: `AUC $= ${f2(auc)}$`, size: 17, color: C.teal },
    {
      x: -6.6,
      y: -2.4,
      html: 'Rule: a point is predicted 1 when $p \\ge T$. Drag the yellow threshold, or drag a point along the line to change its probability.',
      size: 13,
      color: '#777',
    },
  ]);
  const e = $('c-t-v');
  if (e) e.textContent = f2(t);
}
const PG_C = {
  id: 'pg-threshold',
  name: 'Threshold & ROC',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Move the threshold and watch the counts change. Every threshold gives one point on the ROC curve.',
      controls: `<div class="ctl">${slider('c-t', '$T$', 0, 1, 0.01, 0.6)}<button id="c-reset">Reset points</button></div>`,
      run: async () => {
        resetState();
        resetGeom();
        scene.add(
          ...numberLine(),
          ...rocAxes(),
          ptitle('\\text{Predicted probabilities}', -3.5, 3.75),
          ptitle('\\text{ROC curve}', RP(0.5, 0)[0], RP(0, 1)[1] + 0.75),
        );
        S.pc = { T: 0.6, sc: [...SC] };
        const tDrag = {
          w: () => [NL(S.pc.T)[0], NLG.y - 0.22, 0],
          move: (wx) => {
            S.pc.T = Math.round(clamp((wx - NLG.x0) / NLG.w, 0, 1) * 100) / 100;
            const e = $('c-t');
            if (e) e.value = S.pc.T;
            pgCRedraw();
          },
        };
        S.draggables = [
          tDrag,
          ...SC.map((_, i) => ({
            w: () => NL(S.pc.sc[i]),
            move: (wx) => {
              S.pc.sc[i] = Math.round(clamp((wx - NLG.x0) / NLG.w, 0.01, 0.99) * 100) / 100;
              pgCRedraw();
            },
          })),
        ];
        S.redraw = pgCRedraw;
      },
      bind: () => {
        $('c-t').oninput = (e) => {
          S.pc.T = +e.target.value;
          pgCRedraw();
        };
        $('c-reset').onclick = () => {
          S.pc.sc = [...SC];
          pgCRedraw();
        };
        renderMathInElement($('ctl'), KOPTS);
      },
    },
  ],
};

// ════════════════════════════ sections ════════════════════════════
const SECTIONS = [
  { id: 'predict', name: 'Predicted probability', group: 'Step by step', steps: ch1 },
  { id: 'loss', name: 'Cross-entropy loss', group: 'Step by step', steps: ch2 },
  { id: 'boundary', name: 'Decision boundary', group: 'Step by step', steps: ch3 },
  { id: 'confusion', name: 'Confusion matrix', group: 'Step by step', steps: ch4 },
  { id: 'roc', name: 'ROC curve', group: 'Step by step', steps: ch5 },
  PG_A,
  PG_B,
  PG_C,
];
[ch1, ch2, ch3, ch4, ch5].forEach((st) => {
  st[0].fresh = true;
});

// ════════════════════════════ pointer ════════════════════════════
function worldFromEvent(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * 14 - 7, y: 4 - ((ev.clientY - r.top) / r.height) * 8, r };
}
let gdrag = null;
const nearDraggable = (p) =>
  S &&
  S.draggables &&
  S.draggables.find((d) => {
    const w = d.w();
    return Math.hypot(w[0] - p.x, w[1] - p.y) < 0.35;
  });
host.addEventListener('pointermove', (ev) => {
  const p = worldFromEvent(ev);
  if (gdrag) {
    gdrag.move(p.x, p.y);
    return;
  }
  host.style.cursor = nearDraggable(p) ? 'grab' : 'default';
});
host.addEventListener('pointerdown', (ev) => {
  if (busy) return;
  const g = nearDraggable(worldFromEvent(ev));
  if (g) {
    gdrag = g;
    host.setPointerCapture(ev.pointerId);
    host.style.cursor = 'grabbing';
    ev.preventDefault();
  }
});
host.addEventListener('pointerup', () => {
  gdrag = null;
});

// ════════════════════════════ navigation ════════════════════════════
let sec = 0,
  cur = -1,
  busy = false,
  pending = null;
const snap = $('snap');
async function settle() {
  const all = Promise.all(
    Array.from(scene.mobjects || [])
      .filter((m) => m instanceof MathTex)
      .map((m) => m.waitForRender().catch(() => {})),
  );
  await Promise.race([all, new Promise((r) => setTimeout(r, 800))]);
}
async function freeze() {
  try {
    scene.render();
    snap.src = canvas.toDataURL();
    await snap.decode();
    snap.style.transition = 'none';
    snap.style.opacity = '1';
    snap.style.visibility = 'visible';
  } catch (e) {
    /* ignore */
  }
}
function thaw(ms = 320) {
  scene.render();
  requestAnimationFrame(() => {
    snap.style.transition = `opacity ${ms}ms ease`;
    snap.style.opacity = '0';
    setTimeout(() => {
      snap.style.visibility = 'hidden';
    }, ms + 30);
  });
}
function renderChrome() {
  const steps = SECTIONS[sec].steps,
    s = steps[cur];
  document.querySelectorAll('#tabs button').forEach((b, k) => b.classList.toggle('on', k === sec));
  $('cap').innerHTML = s.cap;
  $('sub').innerHTML = s.sub || '';
  $('ans').innerHTML = s.ans || '';
  $('ans').style.display = s.ans ? '' : 'none';
  $('ctl').innerHTML = s.controls || '';
  for (const id of ['cap', 'sub', 'ans']) renderMathInElement($(id), KOPTS);
  $('prev').disabled = cur <= 0;
  $('next').disabled = cur >= steps.length - 1;
  $('prev').style.visibility =
    $('next').style.visibility =
    $('replay').style.visibility =
      steps.length > 1 ? '' : 'hidden';
  const dotB = (k) =>
    `<button data-k="${k}" class="${k === cur ? 'on' : k < cur ? 'done' : ''}" title="step ${k + 1}"></button>`;
  if (steps[0].chapter) {
    const groups = [];
    steps.forEach((st, k) => {
      const g = groups[groups.length - 1];
      if (!g || g.name !== st.chapter) groups.push({ name: st.chapter, ks: [k] });
      else g.ks.push(k);
    });
    $('dots').innerHTML = groups
      .map(
        (g) =>
          `<span class="chap${g.ks.includes(cur) ? ' cur' : ''}"><span class="chap-dots">${g.ks.map(dotB).join('')}</span><span class="chap-name">${g.name}</span></span>`,
      )
      .join('');
    $('kick').textContent = `Chapter ${s.chapterNo} of ${s.chapters} · ${s.chapter}`;
  } else {
    $('dots').innerHTML = steps.length > 1 ? steps.map((_, k) => dotB(k)).join('') : '';
    $('kick').textContent = '';
  }
  document.querySelectorAll('#dots button').forEach((b) => {
    b.onclick = () => goTo(sec, +b.dataset.k, true);
  });
  $('count').textContent = steps.length > 1 ? `${cur + 1} / ${steps.length}` : '';
  nav.sync(sec, cur);
  const cb = $('capbox');
  cb.classList.remove('in');
  void cb.offsetWidth;
  cb.classList.add('in');
}
const STEP = (si, i) => SECTIONS[si].steps[i];
async function goTo(si, i, instant) {
  const steps = SECTIONS[si].steps;
  if (i < 0 || i >= steps.length) return;
  if (busy) {
    pending = [si, i, instant];
    FAST = true;
    return;
  }
  busy = true;
  try {
    if (si === sec && i === cur + 1 && !instant) {
      cur = i;
      renderChrome();
      await STEP(si, i).run();
    } else {
      await freeze();
      sec = si;
      cur = i;
      renderChrome();
      FAST = true;
      scene._autoRender = false;
      let k0 = 0;
      for (let k = i; k >= 0; k--)
        if (STEP(si, k).fresh) {
          k0 = k;
          break;
        }
      try {
        resetState();
        for (let k = k0; k <= i; k++) await STEP(si, k).run();
      } finally {
        scene._autoRender = true;
      }
      FAST = false;
      await settle();
      thaw();
    }
  } catch (e) {
    console.error(e);
    window.__err = String((e && e.stack) || e);
    thaw(0);
  } finally {
    FAST = false;
    busy = false;
    if (S && S.redraw) S.redraw();
    const st = STEP(sec, cur);
    if (st && st.bind)
      try {
        st.bind();
      } catch (e) {
        console.error(e);
      }
  }
  if (pending) {
    const [a, b, c] = pending;
    pending = null;
    if (a !== sec || b !== cur) goTo(a, b, c);
  }
}
async function openSection(si) {
  if (busy) return;
  busy = true;
  await freeze();
  sec = si;
  cur = 0;
  renderChrome();
  resetState();
  thaw(250);
  try {
    await STEP(si, 0).run();
  } catch (e) {
    console.error(e);
    window.__err = String((e && e.stack) || e);
  }
  busy = false;
  if (S && S.redraw) S.redraw();
  const st = STEP(si, 0);
  if (st.bind)
    try {
      st.bind();
    } catch (e) {
      console.error(e);
    }
}
$('tabs').innerHTML = SECTIONS.map(
  (s, k) =>
    `${k === 0 || SECTIONS[k - 1].group !== s.group ? `<span class="grp">${s.group}</span>` : ''}<button data-k="${k}">${s.name}</button>`,
).join('');
document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => openSection(+b.dataset.k);
});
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
  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault();
    $('next').click();
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    $('prev').click();
  }
});
window.__goTo = goTo;
window.__open = openSection;
window.__cur = () => [sec, cur];
window.__busy = () => busy;
window.__scene = scene;
const nav = installNav({
  SECTIONS,
  goTo,
  openSection,
  where: () => [sec, cur],
  renderMath: (el) => renderMathInElement(el, KOPTS),
});
nav.start();
