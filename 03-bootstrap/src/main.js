import {
  Scene,
  Dot,
  MathTex,
  Line,
  DashedLine,
  Rectangle,
  Create,
  FadeIn,
  FadeOut,
  Indicate,
  Write,
  GrowFromEdge,
} from 'manim-web';
import renderMathInElement from 'katex/contrib/auto-render';
import { installNav } from '../../shared/nav.js';
import '../../shared/stage-fit.js';
import { DATA } from './data.js';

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
const GHOST = '#2f6b7a'; // fits to earlier resamples, drawn faintly

// ════════════════════════════ math ════════════════════════════
const nz = (x) => (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x);
const fx = (x, k = 2) => {
  const v = nz(Number(x.toFixed(k)));
  return (v < 0 ? '-' : '') + Math.abs(v).toFixed(k);
};
const f1 = (x) => fx(x, 1),
  f2 = (x) => fx(x, 2);
const r2 = (v) => Math.round(v * 100) / 100;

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
// In FAST mode no Animation object is built (constructing one can already alter the mobject).
const fadeIn = (m, s = 0.5) => (FAST ? { __add: m } : new FadeIn(m, { duration: T(s) }));
const fadeOut = (m, s = 0.4) => (FAST ? { __remove: m } : new FadeOut(m, { duration: T(s) }));
const create = (m, s = 0.6) => (FAST ? { __add: m } : new Create(m, { duration: T(s) }));
const write = (m, s = 0.6) => (FAST ? { __add: m } : new Write(m, { duration: T(s) }));
const moveTo = (m, p, s = 0.8) => (FAST ? (m.moveTo(p), null) : m.animate.moveTo(p).withDuration(T(s)));
const recolor = (m, c, s = 0.4) => (FAST ? (m.setColor(c), null) : m.animate.setColor(c).withDuration(T(s)));
const grow = (m, edge = [-1, 0, 0], s = 0.6) => (FAST ? { __add: m } : new GrowFromEdge(m, { edge, duration: T(s) }));
const indicate = (m, c = C.yellow) => (FAST ? null : new Indicate(m, { duration: T(0.6), color: c }));
// fade out and take off the scene
async function drop(ms, s = 0.3) {
  ms = ms.flat(Infinity).filter(Boolean);
  await play(ms.map((m) => fadeOut(m, s)));
  ms.forEach((m) => scene.remove(m));
}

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
  S = { work: [], redraw: null, dyn: [] };
  hud(null);
}
const keep = (...ms) => {
  S.work.push(...ms.flat(Infinity).filter(Boolean));
  return ms.length === 1 ? ms[0] : ms;
};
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
const $ = (id) => document.getElementById(id);

// ════════════════════════════ data and the bootstrap ════════════════════════════
// The course notes' mpg data. data.js holds a 100-car mpg sample and the results of a 10,000-resample
// bootstrap, precomputed by data/precompute.py with the notes' code. Only the
// 10-car resampling tab and the playground resample on the page, with a seeded RNG.
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sum = (a) => a.reduce((s, v) => s + v, 0);
const mean = (a) => sum(a) / a.length;
const B = 1000; // resamples drawn on the page (the precomputed ones use the notes' 10,000)
// B resamples: each is n row numbers drawn with replacement from 0..n-1
function resamples(n, nB, seed) {
  const R = mulberry32(seed);
  return Array.from({ length: nB }, () => Array.from({ length: n }, () => Math.floor(R() * n)));
}
const r3 = (v) => Math.round(v * 1000) / 1000;
const f3 = (x) => fx(x, 3),
  f4 = (x) => fx(x, 4),
  f6 = (x) => fx(x, 6);
// Percentiles as np.percentile computes them: counting from 1, the q-th quantile of the sorted values sits at
// position 1 + q (B - 1). That falls between the i-th and (i+1)-th values; go the fraction f of the way between them.
function pctOf(s, q) {
  const pos = r3(1 + q * (s.length - 1)),
    i = Math.floor(pos),
    f = r3(pos - i);
  const a = s[i - 1],
    b = s[Math.min(i, s.length - 1)];
  return { q, pos, i, f, a, b, v: r2(a + f * (b - a)) };
}
// 95% CI: from the 2.5th to the 97.5th percentile of the bootstrap estimates
function ciOf(vals) {
  const s = [...vals].sort((a, b) => a - b),
    L = pctOf(s, 0.025),
    H = pctOf(s, 0.975);
  return { B: s.length, L, H, lo: L.v, hi: H.v };
}
// the same, from precompute.py: B, the two sorted values around each position, and np.percentile's ends
function ciFrom(o) {
  const end = (q, P, v) => {
    const pos = r3(1 + q * (o.B - 1));
    return { q, pos, i: P.i, f: r3(pos - P.i), a: P.a, b: P.b, v };
  };
  return { B: o.B, L: end(0.025, o.L, o.lo), H: end(0.975, o.H, o.hi), lo: o.lo, hi: o.hi };
}

// ════════════════════════════ plot helpers ════════════════════════════
// a value card: a box with a number in it
function card(v, x, y, { w = 0.95, h = 0.6, size = 24 } = {}) {
  return { box: rect(x, y, w, h, C.grey, 0.12, 2), t: tex(String(v), [x, y, 0], { size }) };
}
const cardMs = (cs) => cs.flatMap((c) => [c.box, c.t]);
// histogram axis: H = {X (value -> canvas x), base, lo, hi, step, fmt, name}
function histAxis(H) {
  const o = [line([H.X(H.lo) - 0.15, H.base, 0], [H.X(H.hi) + 0.15, H.base, 0], C.grey, 2)];
  for (let v = H.lo; v <= H.hi + 1e-9; v += H.step) {
    const x = H.X(v);
    o.push(
      line([x, H.base - 0.06, 0], [x, H.base + 0.06, 0], C.grey, 2),
      tex(H.fmt(v), [x, H.base - 0.25, 0], { size: 15, color: C.grey }),
    );
  }
  o.push(tex(H.name, [H.X(H.hi) + 0.5, H.base, 0], { size: 19 }));
  return o;
}
// equal values (to the bin width bw) share a bin, drawn at k * bw
const binOf = (H, v) => Math.round(v / H.bw);
// where the next dot for value v goes in a dot stack (dots: earlier values)
const stackPos = (H, v, dots) => [
  H.X(binOf(H, v) * H.bw),
  H.base + H.unit / 2 + H.unit * dots.filter((u) => binOf(H, u) === binOf(H, v)).length,
  0,
];
// histogram bars at [value, count] pairs; a bar is H.unit tall per value until the tallest would pass H.top
function barsAt(H, vc, col = C.blue) {
  const u = Math.min(H.unit, H.top / Math.max(...vc.map(([, n]) => n)));
  return vc.map(([v, n]) => {
    const r = rect(H.X(v), H.base + (n * u) / 2, H.w, n * u, col, 0.85);
    r._v = v;
    return r;
  });
}
function bars(H, vals, col) {
  const c = new Map();
  for (const v of vals) c.set(binOf(H, v), (c.get(binOf(H, v)) || 0) + 1);
  return barsAt(
    H,
    [...c].map(([k, n]) => [k * H.bw, n]),
    col,
  );
}
// bars from counts precomputed in bins of width h.w (= H.bw) centred on k h.w
const histBars = (H, h, col) =>
  barsAt(
    H,
    h.n.map((n, j) => [(h.k0 + j) * h.w, n]).filter(([, n]) => n),
    col,
  );
// the B counter above a histogram: B = n
const counter = (n, x, y) => row(['B', '=', { t: String(n), k: 'n' }], x, y, { size: 19 });
// the two positions in the sorted list: 1 + 0.025 (B - 1) and 1 + 0.975 (B - 1)
const posRow = (ci, x, y, o = {}) =>
  row(
    [
      '\\text{positions: } 1 + 0.025',
      '\\times',
      '(',
      { t: String(ci.B), k: 'n1' },
      '- 1)',
      '=',
      { t: f3(ci.L.pos), k: 'p1', c: C.gold },
      ',\\quad 1 + 0.975',
      '\\times',
      '(',
      { t: String(ci.B), k: 'n2' },
      '- 1)',
      '=',
      { t: f3(ci.H.pos), k: 'p2', c: C.gold },
    ],
    x,
    y,
    { size: 18, ...o },
  );
// the sorted values on either side of the two positions
async function sortedStrip(ci, fmt, x0, y, dx, nm) {
  const o = [tex(`\\text{sorted } ${nm}\\text{:}`, [x0, y, 0], { size: 18, color: '#cfcfcf' })];
  await o[0].waitForRender();
  o[0].moveTo([x0 - o[0].getWidth() / 2 - 0.75, y, 0]);
  const cards = {},
    w = dx - 0.12;
  const slots = [
    [ci.L.i, 'la', ci.L.a],
    [ci.L.i + 1, 'lb', ci.L.b],
    [0],
    [ci.H.i, 'ha', ci.H.a],
    [ci.H.i + 1, 'hb', ci.H.b],
  ];
  for (const [j, [rk, key, v]] of slots.entries()) {
    const x = x0 + j * dx;
    if (!rk) {
      o.push(tex('\\cdots', [x, y, 0], { size: 20, color: C.grey }));
      continue;
    }
    const c = card(fmt(v), x, y, { w, h: 0.46, size: 18 });
    await c.t.waitForRender();
    if (c.t.getWidth() > w - 0.1) c.t.scale((w - 0.1) / c.t.getWidth()); // long numbers shrink to fit their card
    o.push(c.box, c.t, tex(`\\#${rk}`, [x, y + 0.42, 0], { size: 15, color: C.grey }));
    cards[key] = c.t;
  }
  return { o, cards };
}
// one end of the CI: a + f (b - a), where a and b are the sorted values around its position;
// o.vf formats the result (f2 by default)
async function interpRow(P, fmt, cards, side, x, y, o = {}) {
  const A = fmt(P.a),
    a2 = { t: A, k: 'a2' };
  const r = await row(
    [
      side === 'l' ? '\\text{lower}' : '\\text{upper}',
      '=',
      { t: A, k: 'a' },
      '+',
      { t: f3(P.f), c: C.gold },
      '\\times',
      '(',
      { t: fmt(P.b), k: 'b' },
      '-',
      ...(P.a < 0 ? ['(', a2, ')'] : [a2]),
      ')',
      '=',
      { t: (o.vf || f2)(P.v), k: 'v', c: C.gold },
    ],
    x,
    y,
    { size: 18, ...o },
  );
  await fillRow(r, { a: cards[side + 'a'], a2: cards[side + 'a'], b: cards[side + 'b'] }, { last: ['v'] });
  return r;
}
// position row, strip and both ends; L = {pos: [x, y], label: [x, y], strip: [x0, y, dx], lo: [x, y], hi: [x, y]}
async function ciWork(ci, fmt, nm, L, n = null, o = {}) {
  const ms = [];
  if (L.pos) {
    const pr = await posRow(ci, ...L.pos, o);
    await fillRow(pr, n ? { n1: n, n2: n } : {}, { last: ['p1', 'p2'] });
    ms.push(pr);
  }
  const st = await sortedStrip(ci, fmt, ...L.strip, nm);
  if (L.label) st.o[0].moveTo([L.label[0] + st.o[0].getWidth() / 2, L.label[1], 0]);
  await play(st.o.map((m) => fadeIn(m, 0.5)));
  const lo = await interpRow(ci.L, fmt, st.cards, 'l', ...L.lo, o);
  const hi = await interpRow(ci.H, fmt, st.cards, 'h', ...L.hi, o);
  ms.push(st.o, lo, hi);
  keep(ms);
  return { ms, lo: lo.byKey('v'), hi: hi.byKey('v') };
}
// [lo, hi], with the two ends flying in from the work rows
const ciPieces = (lhs, ci, vf = f2) => [
  lhs,
  '=',
  '[',
  { t: vf(ci.lo), k: 'lo', c: C.gold },
  ',',
  { t: vf(ci.hi), k: 'hi', c: C.gold },
  ']',
];
// cut lines at the CI ends; bars outside go dim
async function cutHist(H, ci, barsMs, s = 1) {
  const cl = [ci.lo, ci.hi].map((v) =>
    dline([H.X(v), H.base, 0], [H.X(v), H.base + H.top + 0.15, 0], C.gold, 2.5, 0.1),
  );
  keep(cl);
  await play(
    cl.map((m) => create(m, 0.5 * s)),
    barsMs.filter((b) => b._v < ci.lo - 1e-9 || b._v > ci.hi + 1e-9).map((b) => recolor(b, C.dim, 0.5 * s)),
  );
}

// ════════════════════════════ 1. Resampling ════════════════════════════
// mpg of the first 10 cars in our random sample of 100 (seaborn's mpg data, pl.set_random_seed(42))
const CARS = DATA.mpg.mpg.slice(0, 10); // 20.0, 34.3, 30.7, 32.0, 26.0, 19.0, 30.5, 24.3, 26.5, 16.0
const TH = r2(mean(CARS)); // 25.93
const RS1 = resamples(10, B, 66).map((idx) => ({ idx, m: r2(mean(idx.map((i) => CARS[i]))) }));
const CI1 = ciOf(RS1.map((r) => r.m)); // [22.26, 29.61]
const CX = (i) => -5.4 + i * 1.2;
const Y1 = { orig: 2.75, th: 1.95, res: 0.85, mean: 0.05 };
const H1 = {
  X: (v) => -5.6 + (v - 19) * 0.8,
  base: -3.2,
  lo: 19,
  hi: 33,
  step: 2,
  fmt: String,
  name: '\\hat\\theta^{(b)}',
  bw: 0.1,
  w: 0.07,
  unit: 0.15,
  top: 2.0,
};
const meanPieces = (lhs, vals) => {
  const p = [lhs, '=', '\\tfrac{1}{10}('];
  vals.forEach((v, j) => {
    if (j) p.push('+');
    p.push({ t: f1(v), k: 'v' + j });
  });
  return [...p, ')', '='];
};
async function origCards(y = Y1.orig) {
  const ttl = keep(ptitle('\\text{Our sample: the mpg of } n = 10 \\text{ cars}', 0, y + 0.85));
  S.cards = CARS.map((v, i) => card(f1(v), CX(i), y));
  keep(cardMs(S.cards));
  await play(
    fadeIn(ttl, 0.4),
    cardMs(S.cards).map((m) => fadeIn(m, 0.5)),
  );
}
// Step 2: draw n cards with replacement; duplicates go gold, cards never drawn go dim
async function drawResample(b, slow) {
  const idx = RS1[b].idx,
    s = slow ? 1 : 0.35;
  const ttl = keep(ptitle(`\\text{Resample ${b + 1}: draw } n = 10 \\text{ cards with replacement}`, 0, Y1.res + 0.55));
  await play(fadeIn(ttl, 0.3 * s));
  const rc = [];
  for (const [j, i] of idx.entries()) {
    const c = card(f1(CARS[i]), CX(j), Y1.res);
    keep(c.box, c.t);
    const sl = slow && j < 3;
    if (sl) await play(indicate(S.cards[i].box, C.blue));
    await fly([[S.cards[i].t, c.t]], sl ? 0.6 : 0.18, [fadeIn(c.box, sl ? 0.4 : 0.18)]);
    rc.push(c);
  }
  const cnt = CARS.map((_, i) => idx.filter((k) => k === i).length);
  const an = [],
    badges = [];
  rc.forEach((c, j) => cnt[idx[j]] > 1 && an.push(recolor(c.box, C.gold, 0.4 * s), recolor(c.t, C.gold, 0.4 * s)));
  S.cards.forEach((c, i) => {
    if (!cnt[i]) an.push(recolor(c.box, C.dim, 0.4 * s), recolor(c.t, C.dim, 0.4 * s));
    if (cnt[i] > 1) {
      const bd = keep(tex(`\\times ${cnt[i]}`, [CX(i), Y1.orig + 0.45, 0], { size: 17, color: C.gold }));
      badges.push(bd);
      an.push(fadeIn(bd, 0.4 * s));
    }
  });
  await play(an);
  S.rs = { b, ttl, rc, badges };
}
// Step 3: the resample's mean, which drops into the histogram as a dot
async function resampleMean(slow) {
  const { b, rc } = S.rs,
    m = RS1[b].m;
  const r = keep(
    await row(
      [
        ...meanPieces(
          `\\hat\\theta^{(${b + 1})}`,
          RS1[b].idx.map((i) => CARS[i]),
        ),
        { t: f2(m), k: 'm', c: C.blue },
      ],
      -6.6,
      Y1.mean,
      { size: 20, maxW: 13.2 },
    ),
  );
  await fillRow(r, Object.fromEntries(rc.map((c, j) => ['v' + j, c.t])), { s: slow ? 0.8 : 0.25, last: ['m'] });
  const d = keep(dot(r.byKey('m').getCenter(), C.blue, 0.07));
  await play(fadeIn(d, 0.2));
  await play(
    moveTo(
      d,
      stackPos(
        H1,
        m,
        S.dots.map((o) => o.v),
      ),
      slow ? 0.9 : 0.4,
    ),
  );
  S.dots.push({ v: m, d });
  S.rs.row = r;
}
async function clearResample() {
  const { ttl, rc, badges, row: r } = S.rs;
  await drop([ttl, cardMs(rc), badges, r], 0.25);
  await play(S.cards.flatMap((c) => [recolor(c.box, C.grey, 0.25), recolor(c.t, C.white, 0.25)]));
  S.rs = null;
}
const resample = [
  {
    fresh: true,
    cap: 'Step 1. The course notes’ mpg data: the mpg of $n = 10$ cars, the first 10 of our random sample of 100.',
    sub: 'This is our one random sample. The bootstrap uses it in place of the population it came from.',
    run: async () => {
      resetState();
      S.dots = [];
      await origCards();
    },
  },
  {
    cap: 'Our estimate of the population mean $\\theta$ is the sample mean, $\\hat\\theta = \\bar x$.',
    sub: 'We cannot draw new samples from the population to see how $\\hat\\theta$ varies. Instead, we resample from our sample.',
    run: async () => {
      const r = keep(
        await row([...meanPieces('\\hat\\theta = \\bar x', CARS), { t: f2(TH), k: 'th', c: C.gold }], -6.6, Y1.th, {
          size: 20,
          maxW: 13.2,
        }),
      );
      await fillRow(r, Object.fromEntries(S.cards.map((c, i) => ['v' + i, c.t])), { last: ['th'] });
      const ax = keep(histAxis(H1));
      const tick = keep(line([H1.X(TH), H1.base - 0.1, 0], [H1.X(TH), H1.base + 0.1, 0], C.gold, 5));
      const lab = keep(
        await row(['\\hat\\theta', '=', { t: f2(TH), k: 'th', c: C.gold }], H1.X(TH), H1.base - 0.58, {
          size: 18,
          color: C.gold,
          align: 'center',
        }),
      );
      await play(ax.map((m) => fadeIn(m, 0.4)));
      await fillRow(lab, { th: r.byKey('th') }, { s: 0.7 });
      await play(create(tick, 0.3));
    },
  },
  {
    cap: 'Step 2. Resample: draw $n = 10$ cards from our sample, with replacement. Every draw can pick any of the 10 cards, so a card can come up more than once.',
    sub: 'Gold cards were drawn more than once ($\\times 2$ means twice). Grey cards were not drawn.',
    run: () => drawResample(0, true),
  },
  {
    cap: 'Step 3. Compute the same statistic on the resample, its mean $\\hat\\theta^{(1)}$, and add it to a histogram.',
    run: async () => {
      S.hTtl = keep(ptitle('\\text{Bootstrap estimates } \\hat\\theta^{(b)}', H1.X(26), H1.base + H1.top + 0.45));
      await play(fadeIn(S.hTtl, 0.4));
      await resampleMean(true);
    },
  },
  {
    cap: 'Step 4. Repeat with new resamples. Each one adds its mean to the histogram.',
    sub: 'Each resample is a different mix of the same 10 cards, so each mean is a little different.',
    run: async () => {
      for (let b = 1; b < 4; b++) {
        await clearResample();
        await drawResample(b, false);
        await resampleMean(false);
      }
    },
  },
  {
    cap: `Repeat until there are $B = ${B}$ resamples (the notes use 10,000). The histogram now shows bars.`,
    sub: 'This histogram is the bootstrap distribution of $\\hat\\theta$. It approximates how $\\hat\\theta$ would vary across samples from the population.',
    run: async () => {
      await clearResample();
      let old = S.dots.map((o) => o.d),
        cnt = null;
      for (const n of [10, 50, 200, B]) {
        const bs = keep(
          bars(
            H1,
            RS1.slice(0, n).map((r) => r.m),
          ),
        );
        const c = keep(await counter(n, H1.X(31), H1.base + H1.top + 0.45));
        await play(
          old.map((m) => fadeOut(m, 0.3)),
          cnt ? cnt.map((m) => fadeOut(m, 0.3)) : null,
          bs.map((m) => grow(m, [0, -1, 0], 0.5)),
          c.map((m) => fadeIn(m, 0.3)),
        );
        [...old, ...(cnt || [])].forEach((m) => scene.remove(m));
        old = bs;
        cnt = c;
      }
      S.bars = old;
      S.cnt = cnt;
    },
  },
  {
    cap: 'Step 5. Cut 2.5% off each end of the bootstrap estimates. The middle 95% is an approximate 95% confidence interval for $\\theta$.',
    sub: `Sort the ${B} means. As in np.percentile, the 2.5th percentile sits at position $1 + 0.025 \\times (B - 1)$ of the sorted list, between two values, and the 97.5th at $1 + 0.975 \\times (B - 1)$.`,
    run: async () => {
      const w = await ciWork(
        CI1,
        f2,
        '\\hat\\theta^{(b)}',
        { pos: [-6.6, 1.4], strip: [-2.5, 0.6, 1.25], lo: [-6.6, -0.15], hi: [0.6, -0.15] },
        S.cnt.byKey('n'),
      );
      const r = keep(
        await row(ciPieces('95\\%\\ \\text{CI}', CI1), H1.X(26), H1.base + H1.top + 0.45, {
          size: 20,
          align: 'center',
        }),
      );
      await drop([S.hTtl]);
      await fillRow(r, { lo: w.lo, hi: w.hi });
      await cutHist(H1, CI1, S.bars);
    },
  },
  {
    fresh: true,
    cap: 'The bootstrap resamples with replacement. Drawing all 10 cards without replacement only changes their order.',
    sub: `Every such resample has the same mean, ${f2(TH)}. The histogram is a single spike and shows no variation.`,
    run: async () => {
      resetState();
      await origCards();
      const R = mulberry32(5),
        perms = [];
      for (let p = 0; p < 3; p++) {
        const a = [...CARS.keys()];
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(R() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        perms.push(a);
      }
      const ax = keep(histAxis({ ...H1, base: -3.3 }));
      await play(ax.map((m) => fadeIn(m, 0.4)));
      const dots = [];
      for (const [p, idx] of perms.entries()) {
        const y = 1.65 - p * 1.25,
          s = p ? 0.3 : 1;
        const rc = idx.map((i, j) => card(f1(CARS[i]), CX(j), y, { w: 0.8, h: 0.48, size: 20 }));
        keep(cardMs(rc));
        await fly(
          idx.map((i, j) => [S.cards[i].t, rc[j].t]),
          0.8 * s,
          rc.map((c) => fadeIn(c.box, 0.5 * s)),
        );
        const r = keep(
          await row(
            [
              ...meanPieces(
                '\\text{mean}',
                idx.map((i) => CARS[i]),
              ),
              { t: f2(TH), k: 'm', c: C.blue },
            ],
            -6.6,
            y - 0.52,
            { size: 17, maxW: 13.2 },
          ),
        );
        await fillRow(r, Object.fromEntries(rc.map((c, j) => ['v' + j, c.t])), { s: 0.6 * s, last: ['m'] });
        const d = keep(dot(r.byKey('m').getCenter(), C.blue, 0.07));
        await play(fadeIn(d, 0.2));
        await play(moveTo(d, [H1.X(TH), -3.3 + 0.09 + 0.16 * p, 0], 0.6 * s));
        dots.push(d);
      }
    },
  },
];

// ════════════════════════════ 2. Bootstrapping a slope ════════════════════════════
// our random sample of n = 100 cars: weight x (lb) and mpg y
const M = DATA.mpg;
const N2 = M.weight.length;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
// least squares on the rows idx; every number is computed from the rounded numbers shown before it
function fit2(idx) {
  const xs = idx.map((i) => M.weight[i]),
    ys = idx.map((i) => M.mpg[i]);
  const xb = r2(mean(xs)),
    yb = r2(mean(ys));
  const num = r2(sum(xs.map((x, i) => (x - xb) * (ys[i] - yb))));
  const den = r2(sum(xs.map((x) => (x - xb) ** 2)));
  const t1 = r6(num / den);
  return { idx, xs, ys, xb, yb, num, den, t1, t0: r2(yb - t1 * xb) };
}
const FIT2 = fit2([...Array(N2).keys()]);
const RS2 = M.rows.map(fit2); // the first 4 resamples, by their row numbers
const CI2 = ciFrom(M.ci); // the bootstrap CI
const POP = ciFrom(M.popCi); // 10,000 samples of 100 from all 398 cars
const SP = (x, y) => [-6.0 + (x - 1500) * 0.00128, -0.2 + (y - 8) * 0.088, 0];
function scatterAxes() {
  const o = [line(SP(1500, 8), SP(5250, 8), C.grey, 2), line(SP(1500, 8), SP(1500, 46), C.grey, 2)];
  for (const x of [2000, 3000, 4000, 5000])
    o.push(tex(String(x), [SP(x, 8)[0], SP(x, 8)[1] - 0.22, 0], { size: 15, color: C.grey }));
  for (const y of [10, 20, 30, 40])
    o.push(tex(String(y), [SP(1500, y)[0] - 0.25, SP(1500, y)[1], 0], { size: 15, color: C.grey }));
  o.push(
    tex('x', [SP(5250, 8)[0] + 0.25, SP(5250, 8)[1], 0], { size: 20 }),
    tex('y', [SP(1500, 46)[0], SP(1500, 46)[1] + 0.22, 0], { size: 20 }),
    ptitle('\\text{mpg } y \\text{ vs weight } x \\text{ (lb) of } n = 100 \\text{ cars}', SP(3375, 0)[0], 3.55),
  );
  return o;
}
// the fitted line over the plot, cut to the plotted y range
function fitLine(t0, t1, col, w = 3) {
  const yAt = (x) => t0 + t1 * x,
    xAt = (y) => (y - t0) / t1;
  const ends = [1500, 5250].map((x) => {
    const y = yAt(x);
    return y > 46 ? [xAt(46), 46] : y < 8 ? [xAt(8), 8] : [x, y];
  });
  return line(SP(...ends[0]), SP(...ends[1]), col, w);
}
// the data as a table: rows 1 to 5, then the last row
const SHOW = [0, 1, 2, 3, 4, N2 - 1];
const TX = (k) => -5.7 + (k < 5 ? k : 6) * 0.72;
async function table2(f, y, lbl) {
  const o = [
    tex(lbl, [-6.55, y + 0.38, 0], { size: 15, color: C.grey }),
    tex('x_i', [-6.55, y, 0], { size: 17 }),
    tex('y_i', [-6.55, y - 0.38, 0], { size: 17 }),
    ...[0.38, 0, -0.38].map((d) => tex('\\cdots', [-5.7 + 5 * 0.72, y + d, 0], { size: 17, color: C.grey })),
  ];
  const cols = SHOW.map((j, k) => ({
    i: tex(String(f.idx[j] + 1), [TX(k), y + 0.38, 0], { size: 15, color: C.grey }),
    x: tex(String(f.xs[j]), [TX(k), y, 0], { size: 16 }),
    y: tex(f1(f.ys[j]), [TX(k), y - 0.38, 0], { size: 16 }),
  }));
  return { o, cols };
}
const RX = -0.75; // left edge of the formula rows
async function fitRows(f, src, slow) {
  const s = slow ? 0.8 : 0.25,
    o = { size: 18, maxW: 7.6 };
  // the shown rows' values, then ..., then the last one
  const terms = (vs, fmt) =>
    SHOW.flatMap((j, k) => [...(k ? ['+'] : []), ...(k === 5 ? ['\\cdots', '+'] : []), { t: fmt(vs[j]), k: 'v' + k }]);
  const rx = keep(
    await row(
      ['\\bar x', '=', '\\tfrac{1}{100}(', ...terms(f.xs, String), ')', '=', { t: f2(f.xb), k: 'm', c: C.teal }],
      RX,
      3.3,
      o,
    ),
  );
  await fillRow(rx, Object.fromEntries(src.map((c, k) => ['v' + k, c.x])), { s, last: ['m'] });
  const ry = keep(
    await row(
      ['\\bar y', '=', '\\tfrac{1}{100}(', ...terms(f.ys, f1), ')', '=', { t: f2(f.yb), k: 'm', c: C.teal }],
      RX,
      2.85,
      o,
    ),
  );
  await fillRow(ry, Object.fromEntries(src.map((c, k) => ['v' + k, c.y])), { s, last: ['m'] });
  const xb = () => ({ t: f2(f.xb), k: 'xb', c: C.teal }),
    yb = () => ({ t: f2(f.yb), k: 'yb', c: C.teal });
  const rn = keep(
    await row(
      ['\\textstyle\\sum_i (x_i', '-', xb(), ')(y_i', '-', yb(), ')', '=', { t: f2(f.num), k: 'num', c: C.purple }],
      RX,
      2.35,
      o,
    ),
  );
  await fillRow(rn, { xb: rx.byKey('m'), yb: ry.byKey('m') }, { s, last: ['num'] });
  const rd = keep(
    await row(['\\textstyle\\sum_i (x_i', '-', xb(), ')^2', '=', { t: f2(f.den), k: 'den', c: C.purple }], RX, 1.85, o),
  );
  await fillRow(rd, { xb: rx.byKey('m') }, { s, last: ['den'] });
  const r1_ = keep(
    await row(
      [
        '\\hat\\theta_1',
        '=',
        { t: f2(f.num), k: 'num', c: C.purple },
        '/',
        { t: f2(f.den), k: 'den', c: C.purple },
        '=',
        { t: f6(f.t1), k: 't1', c: C.blue },
      ],
      RX,
      1.35,
      o,
    ),
  );
  await fillRow(r1_, { num: rn.byKey('num'), den: rd.byKey('den') }, { s, last: ['t1'] });
  const r0 = keep(
    await row(
      [
        '\\hat\\theta_0',
        '=',
        '\\bar y - \\hat\\theta_1 \\bar x',
        '=',
        yb(),
        '-',
        '(',
        { t: f6(f.t1), k: 't1', c: C.blue },
        ')',
        '\\cdot',
        xb(),
        '=',
        { t: f2(f.t0), k: 't0', c: C.blue },
      ],
      RX,
      0.85,
      o,
    ),
  );
  await fillRow(r0, { yb: ry.byKey('m'), t1: r1_.byKey('t1'), xb: rx.byKey('m') }, { s, last: ['t0'] });
  return { ms: [rx, ry, rn, rd, r1_, r0], t1: r1_.byKey('t1') };
}
const H2 = {
  X: (v) => 0.8 + (v + 0.01) * 1350,
  base: -3.2,
  lo: -0.01,
  hi: -0.006,
  step: 0.001,
  fmt: f3,
  name: '\\hat\\theta_1',
  bw: 0.0001,
  w: 0.115,
  unit: 0.15,
  top: 2.0,
};
// the same axis on the left, for the samples drawn from the population
const HPOP = { ...H2, X: (v) => -6.5 + (v + 0.01) * 1350 };
// the scatter points; drawn rows are counted on the plot
const pts2 = () => M.weight.map((x, i) => dot(SP(x, M.mpg[i]), C.white, 0.05));
async function drawRows(b, slow) {
  const f = RS2[b],
    s = slow ? 1 : 0.35;
  const t = await table2(f, -2.8, '\\text{row}');
  t.o.push(ptitle(`\\text{Resample ${b + 1}: } n = 100 \\text{ rows drawn with replacement}`, -3.6, -2.05));
  keep(
    t.o,
    t.cols.map((c) => [c.i, c.x, c.y]),
  );
  await play(t.o.map((m) => fadeIn(m, 0.3 * s)));
  for (const [k, j] of SHOW.entries()) {
    const i = f.idx[j],
      sl = slow && k < 3,
      p = S.pts[i].getCenter();
    // the drawn row's x and y, read off its point
    const lx = tex(String(M.weight[i]), [p[0] - 0.3, p[1] + 0.22, 0], { size: 14, color: C.blue }),
      ly = tex(f1(M.mpg[i]), [p[0] + 0.3, p[1] + 0.22, 0], { size: 14, color: C.blue });
    await play(
      indicate(S.pts[i], C.blue),
      [lx, ly, t.cols[k].i].map((m) => fadeIn(m, sl ? 0.4 : 0.15)),
    );
    await fly(
      [
        [lx, t.cols[k].x],
        [ly, t.cols[k].y],
      ],
      sl ? 0.6 : 0.2,
    );
    await drop([lx, ly], 0.15);
  }
  const cnt = M.weight.map(() => 0);
  f.idx.forEach((i) => cnt[i]++);
  const an = [];
  t.cols.forEach((c, k) => cnt[f.idx[SHOW[k]]] > 1 && an.push(recolor(c.i, C.gold, 0.4 * s)));
  S.pts.forEach((d, i) => {
    if (!cnt[i]) an.push(recolor(d, C.dim, 0.4 * s));
    else if (cnt[i] > 1) an.push(recolor(d, C.gold, 0.4 * s));
  });
  await play(an);
  S.rs = { b, t };
}
async function refit(slow) {
  const f = RS2[S.rs.b];
  const fr = await fitRows(f, S.rs.t.cols, slow);
  const l = keep(fitLine(f.t0, f.t1, C.blue, 3));
  S.lines.push(l);
  await play(create(l, slow ? 0.8 : 0.3));
  const d = keep(dot(fr.t1.getCenter(), C.blue, 0.07));
  await play(fadeIn(d, 0.2));
  await play(moveTo(d, stackPos(H2, f.t1, S.dots), slow ? 0.9 : 0.4));
  S.dots.push(f.t1);
  S.dotMs.push(d);
  S.rs.rows = fr.ms;
}
async function clearRows() {
  const { t, rows } = S.rs;
  await drop([t.o, t.cols.map((c) => [c.i, c.x, c.y]), rows], 0.25);
  await play(
    recolor(S.lines[S.lines.length - 1], GHOST, 0.25),
    S.pts.map((d) => recolor(d, C.white, 0.25)),
  );
  S.rs = null;
}
const slope = [
  {
    fresh: true,
    cap: 'The course notes’ mpg data: a random sample of $n = 100$ cars, with weight $x$ (lb) and mpg $y$. We fit $\\hat y = \\theta_0 + \\theta_1 x$ by least squares.',
    sub: 'We draw it from seaborn’s mpg data with the notes’ code, pl.set_random_seed(42). Our polars version draws other cars than the notes’, so our numbers differ a little. The table lists rows 1 to 5 and row 100. The plot shows all 100 cars.',
    run: async () => {
      resetState();
      S.dots = [];
      S.dotMs = [];
      S.lines = [];
      S.ax = keep(scatterAxes());
      S.pts = keep(pts2());
      S.tab = await table2(FIT2, -1.25, '\\text{row}');
      keep(
        S.tab.o,
        S.tab.cols.map((c) => [c.i, c.x, c.y]),
      );
      await play(
        S.ax.map((m) => fadeIn(m, 0.4)),
        S.pts.map((m) => fadeIn(m, 0.5)),
        S.tab.o.map((m) => fadeIn(m, 0.4)),
        S.tab.cols.map((c) => [c.i, c.x, c.y].map((m) => fadeIn(m, 0.5))),
      );
    },
  },
  {
    cap: 'The least-squares slope and intercept for our sample. This is our estimate $\\hat\\theta_1$ of the true slope $\\theta_1$.',
    sub: `$\\hat\\theta_1$ is in mpg per lb. Each extra 1000 lb goes with about ${f1(-FIT2.t1 * 1000)} fewer mpg.`,
    run: async () => {
      const fr = await fitRows(FIT2, S.tab.cols, true);
      S.fit0 = keep(fitLine(FIT2.t0, FIT2.t1, C.gold, 3.5));
      await play(create(S.fit0, 0.8));
      const ax = keep(histAxis(H2));
      const tick = keep(line([H2.X(FIT2.t1), H2.base - 0.1, 0], [H2.X(FIT2.t1), H2.base + 0.1, 0], C.gold, 5));
      const lab = keep(
        await row(['\\hat\\theta_1', '=', { t: f6(FIT2.t1), k: 't1', c: C.gold }], H2.X(FIT2.t1), H2.base - 0.58, {
          size: 18,
          color: C.gold,
          align: 'center',
        }),
      );
      await play(ax.map((m) => fadeIn(m, 0.4)));
      await fillRow(lab, { t1: fr.t1 }, { s: 0.7 });
      await play(create(tick, 0.3));
      S.rs = { rows: fr.ms };
    },
  },
  {
    cap: 'Resample: draw $n = 100$ rows with replacement. A row keeps its $x$ and $y$ together.',
    sub: 'Each drawn row’s values come from its point on the plot. Gold points were drawn more than once. Grey points were not drawn.',
    run: async () => {
      await drop(S.rs.rows, 0.3);
      await drawRows(0, true);
    },
  },
  {
    cap: 'Refit the line on the resample. Its slope $\\hat\\theta_1^{(1)}$ goes into a histogram.',
    run: async () => {
      const ttl = keep(ptitle('\\text{Bootstrap slopes}', H2.X(-0.0075), H2.base + H2.top + 0.4));
      await play(fadeIn(ttl, 0.4));
      await refit(true);
    },
  },
  {
    cap: 'Repeat. Each resample gives another line (the faint ones) and another slope.',
    run: async () => {
      for (let b = 1; b < 4; b++) {
        await clearRows();
        await drawRows(b, false);
        await refit(false);
      }
    },
  },
  {
    cap: 'Repeat until there are $B = 10{,}000$ resamples, as in the notes. The first 100 lines are drawn. They vary around the gold line from our sample.',
    sub: 'The 10,000 slopes were computed in advance with the notes’ code. Their histogram shows how much the slope varies from resample to resample.',
    run: async () => {
      await clearRows();
      const gl = keep(M.ghosts.slice(4, 100).map(([t0, t1]) => fitLine(t0, t1, GHOST, 1.5)));
      S.lines.push(...gl);
      await play(gl.map((m) => fadeIn(m, 0.6)));
      scene.remove(S.fit0);
      scene.add(S.fit0);
      let old = S.dotMs,
        cnt = null;
      for (const n of [10, 100, M.ci.B]) {
        const bs = keep(
          n > 100
            ? histBars(H2, M.hist)
            : bars(
                H2,
                M.ghosts.slice(0, n).map((g) => g[1]),
              ),
        );
        const c = keep(await counter(n, H2.X(-0.0098), H2.base + H2.top + 0.4));
        await play(
          old.map((m) => fadeOut(m, 0.3)),
          cnt ? cnt.map((m) => fadeOut(m, 0.3)) : null,
          bs.map((m) => grow(m, [0, -1, 0], 0.5)),
          c.map((m) => fadeIn(m, 0.3)),
        );
        [...old, ...(cnt || [])].forEach((m) => scene.remove(m));
        old = bs;
        cnt = c;
      }
      S.bars = old;
      S.cnt = cnt;
    },
  },
  {
    cap: 'The 95% confidence interval for $\\theta_1$ cuts 2.5% off each end of the 10,000 sorted slopes.',
    sub: 'The ends are the 2.5th and 97.5th percentiles, as np.percentile computes them. Each falls between two sorted slopes.',
    run: async () => {
      S.w = await ciWork(
        CI2,
        f6,
        '\\hat\\theta_1^{(b)}',
        { pos: [RX, 3.35], label: [RX, 2.95], strip: [RX + 0.68, 2.1, 1.4], lo: [RX, 1.4], hi: [RX, 0.9] },
        S.cnt.byKey('n'),
        { size: 17, maxW: 7.6, vf: f6 },
      );
      S.ci = keep(await row(ciPieces('95\\%\\ \\text{CI for } \\theta_1', CI2, f6), RX, 0.3, { size: 20 }));
      await fillRow(S.ci, { lo: S.w.lo, hi: S.w.hi });
      await cutHist(H2, CI2, S.bars);
    },
  },
  {
    cap: 'The notes compare this with the population. They draw 10,000 new samples of 100 cars from all 398, fit each one, and take the middle 95% of the slopes.',
    sub: `In practice we have only one sample, so we cannot do this. The bootstrap interval is ${f4(CI2.hi - CI2.lo)} wide and this one is ${f4(POP.hi - POP.lo)} wide.`,
    run: async () => {
      await drop([S.ax, S.pts, S.fit0, S.lines, S.tab.o, S.tab.cols.map((c) => [c.i, c.x, c.y]), S.w.ms.slice(1)], 0.3);
      const ax = keep([
        ...histAxis(HPOP),
        ptitle('\\text{Slopes of 10,000 samples of 100 from all 398 cars}', HPOP.X(-0.008), H2.base + H2.top + 0.4),
      ]);
      await play(ax.map((m) => fadeIn(m, 0.4)));
      const pb = keep(histBars(HPOP, M.popHist, C.teal));
      await play(pb.map((m) => grow(m, [0, -1, 0], 0.6)));
      S.pw = await ciWork(
        POP,
        f6,
        '\\hat\\theta_1 \\text{ of the samples}',
        { label: [RX, 2.95], strip: [RX + 0.68, 2.1, 1.4], lo: [RX, 1.4], hi: [RX, 0.9] },
        null,
        { size: 17, maxW: 7.6, vf: f6 },
      );
      const r = keep(
        await row(ciPieces('\\text{population: middle } 95\\%', POP, f6), RX, -0.25, { size: 20, color: C.teal }),
      );
      await fillRow(r, { lo: S.pw.lo, hi: S.pw.hi });
      await cutHist(HPOP, POP, pb);
    },
  },
  {
    cap: 'Test $H_0: \\theta_1 = 0$ (weight has no linear effect on mpg) against $H_1: \\theta_1 \\ne 0$. The bootstrap interval does not contain 0, so we reject $H_0$ at the 5% level.',
    sub: 'If 0 were inside the interval, we would fail to reject $H_0$. Here the whole interval is below 0, which is off the right end of the axis.',
    run: async () => {
      await drop([S.w.ms[0], S.pw.ms], 0.3);
      const h = keep(
        await row(['H_0: \\theta_1 = 0', '\\quad\\text{vs}\\quad', 'H_1: \\theta_1 \\ne 0'], RX, 2.6, { size: 20 }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      const r = keep(
        await row(
          [
            '[',
            { t: f6(CI2.lo), k: 'lo', c: C.gold },
            ',',
            { t: f6(CI2.hi), k: 'hi', c: C.gold },
            ']',
            '\\text{ does not contain }',
            { t: '0', c: C.red },
            '\\Rightarrow',
            '\\text{reject } H_0',
          ],
          RX,
          1.95,
          { size: 20, maxW: 7.6 },
        ),
      );
      await fillRow(r, { lo: S.ci.byKey('lo'), hi: S.ci.byKey('hi') });
      await play(indicate(r[r.length - 1], C.red));
    },
  },
];

// ════════════════════════════ Playground: bootstrap ════════════════════════════
const HP = { ...H1, base: -3.25, top: 2.3, unit: 0.15 };
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// one end of the CI, as the HUD shows it: position, the two sorted values around it, and the value between them
function pctHtml(nm, P, n) {
  const g = (s) => hc(C.gold, s),
    t = (v) => hc(C.teal, f2(v));
  const pos = `${nm}: position $1 + ${f3(P.q)} \\times ($${g(n)}$ - 1) =$ ${g(f3(P.pos))}`;
  if (P.i >= n) return `${pos} → the ${ord(P.i)} smallest $=$ ${t(P.a)}`;
  return `${pos} → between the ${ord(P.i)} and ${ord(P.i + 1)} smallest: ${t(P.a)} $+$ ${g(f3(P.f))} $\\times ($${t(P.b)} $-$ ${t(P.a)}$) =$ ${g(f2(P.v))}`;
}
function pgRedraw() {
  const p = S.pg,
    o = [];
  const tk = line([HP.X(TH), HP.base - 0.1, 0], [HP.X(TH), HP.base + 0.1, 0], C.gold, 5);
  const rows = [];
  if (p.ms.length) {
    const ci = ciOf(p.ms),
      n = p.ms.length;
    o.push(...bars(HP, p.ms).map((b) => (b._v < ci.lo - 1e-9 || b._v > ci.hi + 1e-9 ? (b.setColor(C.dim), b) : b)));
    for (const v of [ci.lo, ci.hi])
      o.push(dline([HP.X(v), HP.base, 0], [HP.X(v), HP.base + HP.top + 0.15, 0], C.gold, 2.5, 0.1));
    const last = p.last.map((i) => CARS[i]),
      m = p.ms[n - 1];
    const L = { x: -6.6, size: 15 };
    rows.push(
      {
        ...L,
        y: 1.85,
        html: `last resample: $\\hat\\theta^{(${n})} = \\frac{1}{10}($${last.map((v) => hc(C.teal, f1(v))).join(' $+$ ')}$) =$ ${hc(C.blue, f2(m))}`,
      },
      { ...L, y: 1.35, html: pctHtml('lower', ci.L, n) },
      { ...L, y: 0.9, html: pctHtml('upper', ci.H, n) },
      {
        ...L,
        y: 0.4,
        html: `95% CI $=$ [${hc(C.gold, f2(ci.lo))}, ${hc(C.gold, f2(ci.hi))}] &nbsp; from $B =$ ${hc(C.gold, n)} resamples`,
      },
    );
  } else rows.push({ x: -6.6, y: 1.85, size: 15, html: 'No resamples yet. Press <b>Resample</b>.' });
  rows.push({
    x: HP.X(TH),
    y: HP.base - 0.58,
    size: 15,
    align: 'c',
    html: `$\\hat\\theta =$ ${hc(C.gold, f2(TH))}`,
  });
  o.push(tk);
  dynSet(o);
  hud(rows);
}
function pgResample(n) {
  const p = S.pg;
  for (let k = 0; k < n; k++) {
    p.last = CARS.map(() => Math.floor(p.R() * CARS.length));
    p.ms.push(r2(mean(p.last.map((i) => CARS[i]))));
  }
  pgRedraw();
}
const PG_B = {
  id: 'pg-bootstrap',
  name: 'Bootstrap CI',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'The same 10 cars from the course notes’ mpg data. Press Resample to add bootstrap means and update the 95% interval.',
      controls: '<div class="ctl"><button id="p-1">Resample ×1</button><button id="p-100">Resample ×100</button></div>',
      run: async () => {
        resetState();
        S.cards = CARS.map((v, i) => card(f1(v), CX(i), 2.75));
        scene.add(
          ptitle('\\text{Our sample: the mpg of } n = 10 \\text{ cars}', 0, 3.47),
          ...cardMs(S.cards),
          ...histAxis(HP),
        );
        S.pg = { R: mulberry32(2024), ms: [], last: [] };
        S.redraw = pgRedraw;
      },
      bind: () => {
        $('p-1').onclick = () => pgResample(1);
        $('p-100').onclick = () => pgResample(100);
      },
    },
  ],
};

const SECTIONS = [
  { id: 'resample', name: 'Resampling', group: 'Step by step', steps: resample },
  { id: 'slope', name: 'Bootstrapping a slope', group: 'Step by step', steps: slope },
  PG_B,
];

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
