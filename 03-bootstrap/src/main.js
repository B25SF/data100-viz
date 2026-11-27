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
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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
// Small made-up datasets from a seeded RNG, so every load shows the same numbers.
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gaussOf = (R) => () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
const sum = (a) => a.reduce((s, v) => s + v, 0);
const mean = (a) => sum(a) / a.length;
const B = 1000; // bootstrap resamples (the course notes use 10,000)
// B resamples: each is n row numbers drawn with replacement from 0..n-1
function resamples(n, nB, seed, ok = () => true) {
  const R = mulberry32(seed),
    out = [];
  while (out.length < nB) {
    const idx = Array.from({ length: n }, () => Math.floor(R() * n));
    if (ok(idx)) out.push(idx);
  }
  return out;
}
// Percentiles as np.percentile computes them: counting from 1, the q-th quantile of the sorted values sits at
// position 1 + q (B - 1). That falls between the i-th and (i+1)-th values; go the fraction f of the way between them.
const r3 = (v) => Math.round(v * 1000) / 1000;
const f3 = (x) => fx(x, 3);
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
  return { s, L, H, lo: L.v, hi: H.v };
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
// histogram bars; a bar is H.unit tall per value until the tallest would pass H.top
function bars(H, vals, col = C.blue) {
  const c = new Map();
  for (const v of vals) c.set(binOf(H, v), (c.get(binOf(H, v)) || 0) + 1);
  const u = Math.min(H.unit, H.top / Math.max(...c.values()));
  return [...c].map(([k, n]) => {
    const r = rect(H.X(k * H.bw), H.base + (n * u) / 2, H.w, n * u, col, 0.85);
    r._v = k * H.bw;
    return r;
  });
}
// the B counter above a histogram: B = n
const counter = (n, x, y) => row(['B', '=', { t: String(n), k: 'n' }], x, y, { size: 19 });
// the two positions in the sorted list: 1 + 0.025 (B - 1) and 1 + 0.975 (B - 1)
const posRow = (ci, x, y, o = {}) =>
  row(
    [
      '\\text{positions: } 1 + 0.025',
      '\\times',
      '(',
      { t: String(ci.s.length), k: 'n1' },
      '- 1)',
      '=',
      { t: f3(ci.L.pos), k: 'p1', c: C.gold },
      ',\\quad 1 + 0.975',
      '\\times',
      '(',
      { t: String(ci.s.length), k: 'n2' },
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
  const cards = {};
  [[ci.L.i, 'la'], [ci.L.i + 1, 'lb'], [0], [ci.H.i, 'ha'], [ci.H.i + 1, 'hb']].forEach(([rk, key], j) => {
    const x = x0 + j * dx;
    if (!rk) return o.push(tex('\\cdots', [x, y, 0], { size: 20, color: C.grey }));
    const c = card(fmt(ci.s[rk - 1]), x, y, { w: dx - 0.12, h: 0.46, size: 18 });
    o.push(c.box, c.t, tex(`\\#${rk}`, [x, y + 0.42, 0], { size: 15, color: C.grey }));
    cards[key] = c.t;
  });
  return { o, cards };
}
// one end of the CI: a + f (b - a), where a and b are the sorted values around its position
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
      { t: f2(P.v), k: 'v', c: C.gold },
    ],
    x,
    y,
    { size: 18, ...o },
  );
  await fillRow(r, { a: cards[side + 'a'], a2: cards[side + 'a'], b: cards[side + 'b'] }, { last: ['v'] });
  return r;
}
// position row, strip and both ends; L = {pos: [x, y], strip: [x0, y, dx], lo: [x, y], hi: [x, y]}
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
const ciPieces = (lhs, ci) => [
  lhs,
  '=',
  '[',
  { t: f2(ci.lo), k: 'lo', c: C.gold },
  ',',
  { t: f2(ci.hi), k: 'hi', c: C.gold },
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
// mpg of n = 10 cars: 26, 25, 20, 28, 22, 16, 29, 23, 18, 30 (made up)
const CARS = (() => {
  const R = mulberry32(9),
    g = gaussOf(R);
  return Array.from({ length: 10 }, () => Math.round(24 + 6 * g()));
})();
const TH = r1(mean(CARS)); // 23.7
const RS1 = resamples(10, B, 66).map((idx) => ({ idx, m: r1(mean(idx.map((i) => CARS[i]))) }));
const CI1 = ciOf(RS1.map((r) => r.m)); // [21.2, 26.5]
const CX = (i) => -5.4 + i * 1.2;
const Y1 = { orig: 2.75, th: 1.95, res: 0.85, mean: 0.05 };
const H1 = {
  X: (v) => -5 + (v - 19),
  base: -3.2,
  lo: 19,
  hi: 29,
  step: 1,
  fmt: String,
  name: '\\hat\\theta^{(b)}',
  bw: 0.1,
  w: 0.08,
  unit: 0.15,
  top: 2.0,
};
const meanPieces = (lhs, vals) => {
  const p = [lhs, '=', '\\tfrac{1}{10}('];
  vals.forEach((v, j) => {
    if (j) p.push('+');
    p.push({ t: String(v), k: 'v' + j });
  });
  return [...p, ')', '='];
};
async function origCards(y = Y1.orig) {
  const ttl = keep(ptitle('\\text{Our sample: the mpg of } n = 10 \\text{ cars}', 0, y + 0.85));
  S.cards = CARS.map((v, i) => card(v, CX(i), y));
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
    const c = card(CARS[i], CX(j), Y1.res);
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
          rc.map((c) => c.t.getLatex()),
        ),
        { t: f1(m), k: 'm', c: C.blue },
      ],
      -6.6,
      Y1.mean,
      { size: 20 },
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
    cap: 'Step 1. We have one random sample: the mpg of $n = 10$ cars. The bootstrap assumes this sample looks like the population it came from.',
    sub: 'Made-up numbers. A different sample would give a different estimate. How different? We only have this one sample to find out.',
    run: async () => {
      resetState();
      S.dots = [];
      await origCards();
    },
  },
  {
    cap: 'Our estimate of the population mean $\\theta$ is the sample mean, $\\hat\\theta = \\bar x$.',
    sub: 'We can’t draw new samples from the population to see how $\\hat\\theta$ varies. So we draw them from our sample instead.',
    run: async () => {
      const r = keep(
        await row([...meanPieces('\\hat\\theta = \\bar x', CARS), { t: f1(TH), k: 'th', c: C.gold }], -6.6, Y1.th, {
          size: 20,
        }),
      );
      await fillRow(r, Object.fromEntries(S.cards.map((c, i) => ['v' + i, c.t])), { last: ['th'] });
      const ax = keep(histAxis(H1));
      const tick = keep(line([H1.X(TH), H1.base - 0.1, 0], [H1.X(TH), H1.base + 0.1, 0], C.gold, 5));
      const lab = keep(
        await row(['\\hat\\theta', '=', { t: f1(TH), k: 'th', c: C.gold }], H1.X(TH), H1.base - 0.58, {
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
    sub: 'Gold: cards drawn more than once ($\\times 2$ = drawn twice). Grey: cards not drawn this time.',
    run: () => drawResample(0, true),
  },
  {
    cap: 'Step 3. Compute the same statistic on the resample: its mean $\\hat\\theta^{(1)}$. It drops into a histogram.',
    run: async () => {
      S.hTtl = keep(ptitle('\\text{Bootstrap estimates } \\hat\\theta^{(b)}', H1.X(24), H1.base + H1.top + 0.45));
      await play(fadeIn(S.hTtl, 0.4));
      await resampleMean(true);
    },
  },
  {
    cap: 'Step 4. Repeat: a new resample, a new mean, another dot.',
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
    cap: `Keep repeating, up to $B = ${B}$ resamples (the notes use 10,000). The dots turn into bars.`,
    sub: 'This histogram is the bootstrap distribution of $\\hat\\theta$: our stand-in for how $\\hat\\theta$ would vary across samples from the population.',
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
        const c = keep(await counter(n, H1.X(28), H1.base + H1.top + 0.45));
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
    cap: 'Step 5. The spread of the histogram shows how uncertain $\\hat\\theta$ is. Cut off 2.5% at each end: the middle 95% is an approximate 95% confidence interval for $\\theta$.',
    sub: `Sort the ${B} means. As in np.percentile, the 2.5th percentile sits at position $1 + 0.025 \\times (B - 1)$ of the sorted list, between two values, and the 97.5th at $1 + 0.975 \\times (B - 1)$.`,
    run: async () => {
      const w = await ciWork(
        CI1,
        f1,
        '\\hat\\theta^{(b)}',
        { pos: [-6.6, 1.4], strip: [-2.5, 0.6, 1.25], lo: [-6.6, -0.15], hi: [0.6, -0.15] },
        S.cnt.byKey('n'),
      );
      const r = keep(
        await row(ciPieces('95\\%\\ \\text{CI}', CI1), H1.X(24), H1.base + H1.top + 0.45, {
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
    cap: 'Why with replacement? Drawing $n = 10$ cards out of 10 without replacement just shuffles them.',
    sub: `Every such “resample” has the same mean, ${f1(TH)}. The histogram is a single spike, so it tells us nothing about uncertainty.`,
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
        const rc = idx.map((i, j) => card(CARS[i], CX(j), y, { w: 0.8, h: 0.48, size: 20 }));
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
              { t: f1(TH), k: 'm', c: C.blue },
            ],
            -6.6,
            y - 0.52,
            { size: 17 },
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
// weight x (1000 lb) and mpg y of n = 8 cars (made up)
const CAR2 = (() => {
  const R = mulberry32(12),
    g = gaussOf(R);
  const x = Array.from({ length: 8 }, () => r1(1.8 + R() * 3)).sort((a, b) => a - b);
  return { x, y: x.map((w) => Math.round(46 - 7 * w + 3 * g())) };
})();
const N2 = CAR2.x.length;
// least squares on the rows idx; every number is computed from the rounded numbers shown before it
function fit2(idx) {
  const xs = idx.map((i) => CAR2.x[i]),
    ys = idx.map((i) => CAR2.y[i]);
  const xb = r2(mean(xs)),
    yb = r2(mean(ys));
  const num = r2(sum(xs.map((x, i) => (x - xb) * (ys[i] - yb))));
  const den = r2(sum(xs.map((x) => (x - xb) ** 2)));
  const t1 = r2(num / den);
  return { idx, xs, ys, xb, yb, num, den, t1, t0: r2(yb - t1 * xb) };
}
const FIT2 = fit2([...Array(N2).keys()]);
const RS2 = resamples(N2, B, 161, (idx) => new Set(idx).size > 1).map(fit2);
const CI2 = ciOf(RS2.map((f) => f.t1));
const SP = (x, y) => [-6.0 + (x - 1.5) * 1.3, -0.2 + (y - 8) * 0.12, 0];
function scatterAxes() {
  const o = [line(SP(1.5, 8), SP(5, 8), C.grey, 2), line(SP(1.5, 8), SP(1.5, 36), C.grey, 2)];
  for (const x of [2, 3, 4, 5])
    o.push(tex(String(x), [SP(x, 8)[0], SP(x, 8)[1] - 0.22, 0], { size: 15, color: C.grey }));
  for (const y of [10, 20, 30])
    o.push(tex(String(y), [SP(1.5, y)[0] - 0.25, SP(1.5, y)[1], 0], { size: 15, color: C.grey }));
  o.push(
    tex('x', [SP(5, 8)[0] + 0.25, SP(5, 8)[1], 0], { size: 20 }),
    tex('y', [SP(1.5, 36)[0], SP(1.5, 36)[1] + 0.22, 0], { size: 20 }),
    ptitle('\\text{mpg } y \\text{ vs weight } x \\text{ (1000 lb)}', SP(3.25, 0)[0], 3.55),
  );
  return o;
}
// the fitted line over the plot, cut to the plotted y range
function fitLine(t0, t1, col, w = 3) {
  const yAt = (x) => t0 + t1 * x,
    xAt = (y) => (y - t0) / t1;
  const ends = [1.5, 5].map((x) => {
    const y = yAt(x);
    return y > 36 ? [xAt(36), 36] : y < 8 ? [xAt(8), 8] : [x, y];
  });
  return line(SP(...ends[0]), SP(...ends[1]), col, w);
}
// the data as a table: one column per row of the data
const TX = (j) => -5.75 + j * 0.6;
async function table2(f, y, lbl) {
  const o = [
    tex(lbl, [-6.55, y + 0.38, 0], { size: 15, color: C.grey }),
    tex('x_i', [-6.55, y, 0], { size: 17 }),
    tex('y_i', [-6.55, y - 0.38, 0], { size: 17 }),
  ];
  const cols = f.idx.map((i, j) => ({
    i: tex(String(i + 1), [TX(j), y + 0.38, 0], { size: 15, color: C.grey }),
    x: tex(f1(f.xs[j]), [TX(j), y, 0], { size: 17 }),
    y: tex(String(f.ys[j]), [TX(j), y - 0.38, 0], { size: 17 }),
  }));
  return { o, cols };
}
const RX = -0.75; // left edge of the formula rows
async function fitRows(f, src, slow) {
  const s = slow ? 0.8 : 0.25,
    o = { size: 18, maxW: 7.4 };
  const terms = (vs, fmt) => vs.flatMap((v, j) => [...(j ? ['+'] : []), { t: fmt(v), k: 'v' + j }]);
  const rx = keep(
    await row(
      ['\\bar x', '=', '\\tfrac{1}{8}(', ...terms(f.xs, f1), ')', '=', { t: f2(f.xb), k: 'm', c: C.teal }],
      RX,
      3.3,
      o,
    ),
  );
  await fillRow(rx, Object.fromEntries(src.map((c, j) => ['v' + j, c.x])), { s, last: ['m'] });
  const ry = keep(
    await row(
      ['\\bar y', '=', '\\tfrac{1}{8}(', ...terms(f.ys, String), ')', '=', { t: f2(f.yb), k: 'm', c: C.teal }],
      RX,
      2.85,
      o,
    ),
  );
  await fillRow(ry, Object.fromEntries(src.map((c, j) => ['v' + j, c.y])), { s, last: ['m'] });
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
        { t: f2(f.t1), k: 't1', c: C.blue },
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
        { t: f2(f.t1), k: 't1', c: C.blue },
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
  X: (v) => -0.3 + (v + 12) * 0.52,
  base: -3.2,
  lo: -12,
  hi: 0,
  step: 2,
  fmt: (v) => String(v),
  name: '\\hat\\theta_1',
  bw: 0.25,
  w: 0.11,
  unit: 0.15,
  top: 2.0,
};
// the scatter points; drawn rows are counted on the plot
const pts2 = () => CAR2.x.map((x, i) => dot(SP(x, CAR2.y[i]), C.white, 0.07));
async function drawRows(b, slow) {
  const f = RS2[b],
    s = slow ? 1 : 0.35;
  const t = await table2(f, -2.8, '\\text{row}');
  t.o.push(ptitle(`\\text{Resample ${b + 1}: rows drawn with replacement}`, -3.6, -2.05));
  keep(
    t.o,
    t.cols.map((c) => [c.i, c.x, c.y]),
  );
  await play(t.o.map((m) => fadeIn(m, 0.3 * s)));
  for (const [j, i] of f.idx.entries()) {
    const sl = slow && j < 3,
      src = S.tab.cols[i];
    if (sl) await play(indicate(src.i, C.blue), indicate(S.pts[i], C.blue));
    await fly(
      [
        [src.x, t.cols[j].x],
        [src.y, t.cols[j].y],
        [src.i, t.cols[j].i],
      ],
      sl ? 0.6 : 0.18,
    );
  }
  const cnt = CAR2.x.map((_, i) => f.idx.filter((k) => k === i).length);
  const an = [],
    badges = [];
  t.cols.forEach((c, j) => cnt[f.idx[j]] > 1 && an.push(recolor(c.i, C.gold, 0.4 * s)));
  S.pts.forEach((d, i) => {
    if (!cnt[i]) an.push(recolor(d, C.dim, 0.4 * s));
    if (cnt[i] > 1) {
      // centred above its own point, or to its right when a nearby point already has a count above
      const p = d.getCenter(),
        near = badges.some((m) => Math.abs(m.getCenter()[0] - p[0]) < 0.45 && Math.abs(m.getCenter()[1] - p[1]) < 0.5);
      const bd = keep(
        tex(`\\times ${cnt[i]}`, near ? [p[0] + 0.32, p[1], 0] : [p[0], p[1] + 0.27, 0], { size: 15, color: C.gold }),
      );
      badges.push(bd);
      an.push(fadeIn(bd, 0.4 * s), recolor(d, C.gold, 0.4 * s));
    }
  });
  await play(an);
  S.rs = { b, t, badges };
}
async function refit(slow) {
  const f = RS2[S.rs.b];
  const fr = await fitRows(f, S.rs.t.cols, slow);
  const l = keep(fitLine(f.t0, f.t1, C.blue, 3));
  await play(create(l, slow ? 0.8 : 0.3));
  const d = keep(dot(fr.t1.getCenter(), C.blue, 0.07));
  await play(fadeIn(d, 0.2));
  await play(moveTo(d, stackPos(H2, f.t1, S.dots), slow ? 0.9 : 0.4));
  S.dots.push(f.t1);
  S.dotMs.push(d);
  S.rs.rows = fr.ms;
  S.rs.line = l;
}
async function clearRows() {
  const { t, badges, rows, line: l } = S.rs;
  await drop([t.o, t.cols.map((c) => [c.i, c.x, c.y]), badges, rows], 0.25);
  await play(
    recolor(l, GHOST, 0.25),
    S.pts.map((d) => recolor(d, C.white, 0.25)),
  );
  S.rs = null;
}
const slope = [
  {
    fresh: true,
    cap: 'A sample of $n = 8$ cars: weight $x$ and mpg $y$. Fit simple linear regression, $\\hat y = \\theta_0 + \\theta_1 x$, by least squares.',
    sub: 'Made-up numbers, in the shape of the mpg data from the notes. The table lists the same 8 rows as the plot.',
    run: async () => {
      resetState();
      S.dots = [];
      S.dotMs = [];
      const ax = keep(scatterAxes());
      S.pts = keep(pts2());
      S.tab = await table2(FIT2, -1.25, '\\text{row}');
      keep(
        S.tab.o,
        S.tab.cols.map((c) => [c.i, c.x, c.y]),
      );
      await play(
        ax.map((m) => fadeIn(m, 0.4)),
        S.pts.map((m) => fadeIn(m, 0.5)),
        S.tab.o.map((m) => fadeIn(m, 0.4)),
        S.tab.cols.map((c) => [c.i, c.x, c.y].map((m) => fadeIn(m, 0.5))),
      );
    },
  },
  {
    cap: 'The least-squares slope and intercept for our sample. This is our estimate $\\hat\\theta_1$ of the true slope $\\theta_1$.',
    sub: '$\\hat\\theta_1$: on average, mpg changes by $\\hat\\theta_1$ for each extra 1000 lb.',
    run: async () => {
      const fr = await fitRows(FIT2, S.tab.cols, true);
      S.fit0 = keep(fitLine(FIT2.t0, FIT2.t1, C.gold, 3.5));
      await play(create(S.fit0, 0.8));
      const ax = keep(histAxis(H2));
      const tick = keep(line([H2.X(FIT2.t1), H2.base - 0.1, 0], [H2.X(FIT2.t1), H2.base + 0.1, 0], C.gold, 5));
      const lab = keep(
        await row(['\\hat\\theta_1', '=', { t: f2(FIT2.t1), k: 't1', c: C.gold }], H2.X(FIT2.t1), H2.base - 0.58, {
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
    cap: 'Resample: draw $n = 8$ rows with replacement. A row keeps its $x$ and $y$ together.',
    sub: 'Gold: rows drawn more than once. Grey points: rows not drawn this time.',
    run: async () => {
      await drop(S.rs.rows, 0.3);
      await drawRows(0, true);
    },
  },
  {
    cap: 'Refit the line on the resample. Its slope $\\hat\\theta_1^{(1)}$ drops into a histogram.',
    run: async () => {
      const ttl = keep(ptitle('\\text{Bootstrap slopes}', H2.X(-6.5), H2.base + H2.top + 0.4));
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
    cap: `Up to $B = ${B}$ resamples. The first 100 lines are drawn: they wobble around the gold line from our sample.`,
    sub: 'The histogram of the $\\hat\\theta_1$’s shows how much the slope could change with a different sample.',
    run: async () => {
      await clearRows();
      const gl = keep(RS2.slice(4, 100).map((f) => fitLine(f.t0, f.t1, GHOST, 1.5)));
      await play(gl.map((m) => fadeIn(m, 0.6)));
      scene.remove(S.fit0);
      scene.add(S.fit0);
      let old = S.dotMs,
        cnt = null;
      for (const n of [10, 100, B]) {
        const bs = keep(
          bars(
            H2,
            RS2.slice(0, n).map((f) => f.t1),
          ),
        );
        const c = keep(await counter(n, H2.X(-11.2), H2.base + H2.top + 0.4));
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
    cap: 'The 95% confidence interval for $\\theta_1$: cut 2.5% off each end of the sorted slopes.',
    sub: 'The 2.5th and 97.5th percentiles, as np.percentile computes them: each falls between two sorted slopes.',
    run: async () => {
      const w = await ciWork(
        CI2,
        f2,
        '\\hat\\theta_1',
        { pos: [RX, 3.3], strip: [1.0, 2.25, 1.05], label: [RX, 2.85], lo: [RX, 1.6], hi: [RX, 1.1] },
        S.cnt.byKey('n'),
        { size: 17, maxW: 7.4 },
      );
      const r = keep(await row(ciPieces('95\\%\\ \\text{CI for } \\theta_1', CI2), RX, 0.5, { size: 20 }));
      await fillRow(r, { lo: w.lo, hi: w.hi });
      await cutHist(H2, CI2, S.bars);
      S.ci = r;
    },
  },
  {
    cap: 'Test $H_0: \\theta_1 = 0$ (weight has no linear effect on mpg) against $H_1: \\theta_1 \\ne 0$. The interval doesn’t contain 0, so we reject $H_0$ at the 5% level.',
    sub: 'If 0 had been inside the interval, the data would be consistent with $\\theta_1 = 0$, and we would fail to reject $H_0$.',
    run: async () => {
      const z = keep(dline([H2.X(0), H2.base, 0], [H2.X(0), H2.base + H2.top + 0.15, 0], C.red, 2.5, 0.1));
      const zl = keep(
        tex('H_0: \\theta_1 = 0', [H2.X(0) - 0.15, H2.base + H2.top + 0.4, 0], { size: 18, color: C.red }),
      );
      await play(create(z, 0.5), fadeIn(zl, 0.4));
      const r = keep(
        await row(
          [
            '[',
            { t: f2(CI2.lo), k: 'lo', c: C.gold },
            ',',
            { t: f2(CI2.hi), k: 'hi', c: C.gold },
            ']',
            '\\text{ does not contain }',
            { t: '0', c: C.red },
            '\\Rightarrow',
            '\\text{reject } H_0',
          ],
          RX,
          -0.1,
          { size: 20 },
        ),
      );
      await fillRow(r, { lo: S.ci.byKey('lo'), hi: S.ci.byKey('hi') });
      await play(indicate(r[r.length - 1], C.red));
    },
  },
];

// ════════════════════════════ 3. Collinearity ════════════════════════════
// n = 20 eggs: egg weight x1 (g), egg length x2 (mm), bird weight y (g); made up, in the shape of the
// notes' snowy plover data. x2 is almost exactly 16 + 2 x1, so the two features are nearly collinear.
const EGG = (() => {
  const R = mulberry32(13),
    g = gaussOf(R);
  const x1 = Array.from({ length: 20 }, () => r1(7 + R() * 3));
  const x2 = x1.map((a) => r1(16 + 2 * a + 0.15 * g()));
  return { x1, x2, y: x1.map((a) => r1(1 + 0.6 * a + 0.3 * g())) };
})();
const N3 = EGG.y.length;
// least squares with an intercept, by solving the normal equations
function ols(cols, y) {
  const m = cols.length + 1;
  const A = Array.from({ length: m }, () => Array(m + 1).fill(0));
  y.forEach((yi, i) => {
    const p = [1, ...cols.map((c) => c[i])];
    for (let a = 0; a < m; a++) {
      for (let b = 0; b < m; b++) A[a][b] += p[a] * p[b];
      A[a][m] += p[a] * yi;
    }
  });
  for (let c = 0; c < m; c++) {
    let r = c;
    for (let k = c + 1; k < m; k++) if (Math.abs(A[k][c]) > Math.abs(A[r][c])) r = k;
    [A[c], A[r]] = [A[r], A[c]];
    for (let k = 0; k < m; k++)
      if (k !== c) {
        const q = A[k][c] / A[c][c];
        for (let j = c; j <= m; j++) A[k][j] -= q * A[c][j];
      }
  }
  return A.map((r, i) => r[m] / r[i]);
}
const pick = (a, idx) => idx.map((i) => a[i]);
const fullFit = (idx) => ols([pick(EGG.x1, idx), pick(EGG.x2, idx)], pick(EGG.y, idx)).map(r2);
const simpleFit = (idx) => ols([pick(EGG.x1, idx)], pick(EGG.y, idx)).map(r2);
const ALL3 = [...Array(N3).keys()];
const FULL = fullFit(ALL3),
  SIMPLE = simpleFit(ALL3);
const RS3 = resamples(N3, B, 410).map((idx) => ({ idx, full: fullFit(idx), simple: simpleFit(idx) }));
const CI3 = [1, 2].map((j) => ciOf(RS3.map((r) => r.full[j])));
const CI3S = ciOf(RS3.map((r) => r.simple[1]));
// feature plot, top left
const FP = (a, b) => [-6.0 + (a - 7) * 1.25, 1.0 + (b - 30) * 0.32, 0];
function featAxes() {
  const o = [line(FP(6.8, 29.6), FP(10.2, 29.6), C.grey, 2), line(FP(6.8, 29.6), FP(6.8, 36.3), C.grey, 2)];
  for (const a of [7, 8, 9, 10])
    o.push(tex(String(a), [FP(a, 0)[0], FP(0, 29.6)[1] - 0.22, 0], { size: 14, color: C.grey }));
  for (const b of [30, 32, 34, 36])
    o.push(tex(String(b), [FP(6.8, 0)[0] - 0.25, FP(0, b)[1], 0], { size: 14, color: C.grey }));
  o.push(
    tex('x_1', [FP(10.2, 0)[0] + 0.25, FP(0, 29.6)[1], 0], { size: 18 }),
    tex('x_2', [FP(6.8, 0)[0], FP(0, 36.3)[1] + 0.2, 0], { size: 18 }),
    ptitle('\\text{egg length } x_2 \\text{ (mm) vs egg weight } x_1 \\text{ (g)}', FP(8.5, 0)[0], 3.6),
  );
  return o;
}
// parameter plane (theta1-hat, theta2-hat), right
const PL = { t1: [-5, 5], t2: [-2.5, 3] };
const PQ = (a, b) => [0.4 + (clamp(a, ...PL.t1) - PL.t1[0]) * 0.6, 1.15 + clamp(b, ...PL.t2) * 0.6, 0];
function planeAxes() {
  const o = [line(PQ(PL.t1[0], 0), PQ(PL.t1[1], 0), C.grey, 2), line(PQ(0, PL.t2[0]), PQ(0, PL.t2[1]), C.grey, 2)];
  for (let a = PL.t1[0]; a <= PL.t1[1]; a++)
    if (a) o.push(tex(String(a), [PQ(a, 0)[0], PQ(0, 0)[1] - 0.2, 0], { size: 13, color: C.grey }));
  for (let b = -2; b <= 3; b++)
    if (b) o.push(tex(String(b), [PQ(0, 0)[0] - 0.2, PQ(0, b)[1], 0], { size: 13, color: C.grey }));
  o.push(
    tex('\\hat\\theta_1', [PQ(PL.t1[1], 0)[0] + 0.3, PQ(0, 0)[1], 0], { size: 19 }),
    tex('\\hat\\theta_2', [PQ(0, 0)[0], PQ(0, PL.t2[1])[1] + 0.2, 0], { size: 19 }),
    ptitle('\\text{Full model: bootstrap } (\\hat\\theta_1, \\hat\\theta_2)', PQ(0.5, 0)[0], 3.6),
  );
  return o;
}
const H3 = {
  X: (v) => 0.9 + (v + 0.2) * 4.6,
  base: -3.3,
  lo: -0.2,
  hi: 1.0,
  step: 0.2,
  fmt: (v) => f1(v),
  name: '\\hat\\theta_1',
  bw: 0.02,
  w: 0.07,
  unit: 0.1,
  top: 1.3,
};
const LX = -6.8; // left edge of the rows on the left
const LSQ = '\\hat\\theta = (\\mathbb{X}^T\\mathbb{X})^{-1}\\mathbb{X}^T\\mathbb{Y}';
const thetaRow = (lhs, th, y, col, size = 18) =>
  row(
    [
      lhs,
      '\\hat\\theta_0 =',
      { t: f2(th[0]), k: 't0', c: col },
      ',\\;\\hat\\theta_1 =',
      { t: f2(th[1]), k: 't1', c: col },
      ...(th.length > 2 ? [',\\;\\hat\\theta_2 =', { t: f2(th[2]), k: 't2', c: col }] : []),
    ],
    LX,
    y,
    { size },
  );
// (theta1-hat, theta2-hat) written next to its dot in the plane, flown in from the fit's row
async function coordLabel(th, col, src, s = 1) {
  const p = PQ(th[1], th[2]);
  const r = await row(
    ['(', { t: f2(th[1]), k: 't1', c: col }, ',', { t: f2(th[2]), k: 't2', c: col }, ')'],
    p[0] + 0.15,
    p[1] + 0.28,
    { size: 15 },
  );
  // left of the dot when the dot is left of the theta2-hat axis, so the label stays clear of the axis
  if (th[1] < 0) {
    const w = r[r.length - 1].getCenter()[0] + r[r.length - 1].getWidth() / 2 - (p[0] + 0.15);
    r.forEach((m) => m.moveTo([m.getCenter()[0] - w - 0.3, m.getCenter()[1], 0]));
  }
  await fillRow(r, { t1: src.byKey('t1'), t2: src.byKey('t2') }, { s: 0.7 * s });
  return r;
}
// one resample of the eggs: its rows, its refit, and a dot in the plane
async function eggResample(b, slow) {
  const r = RS3[b],
    s = slow ? 1 : 0.35;
  const rr = keep(
    await row([`\\text{resample ${b + 1}, rows:}`, ...r.idx.map((i) => String(i + 1))], LX, -1.0, {
      size: 16,
      maxW: 6.6,
    }),
  );
  const dup = new Set(r.idx.filter((i, j) => r.idx.indexOf(i) !== j));
  rr.slice(1).forEach((m, j) => dup.has(r.idx[j]) && m.setColor(C.gold));
  await play(rr.map((m) => fadeIn(m, 0.4 * s)));
  const fr = keep(await thetaRow(`\\text{refit:}\\;`, r.full, -1.45, C.blue));
  await play(fr.map((m) => fadeIn(m, 0.4 * s)));
  const d = keep(dot(PQ(r.full[1], r.full[2]), C.blue, 0.06));
  await play(fadeIn(d, 0.4 * s));
  const lab = keep(await coordLabel(r.full, C.blue, fr, s));
  return [rr, fr, lab];
}
// the squared errors (y_i - y-hat_i)^2 of the exact least-squares fit on our sample, each rounded to 4 decimals
// (with 3, the rounding errors would make the full model's sum the larger one)
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const f4 = (x) => fx(x, 4);
function sqErrs(cols) {
  const t = ols(cols, EGG.y);
  return EGG.y.map((y, i) => r4((y - t[0] - cols.reduce((s, c, j) => s + t[j + 1] * c[i], 0)) ** 2));
}
const SQ = { full: sqErrs([EGG.x1, EGG.x2]), simple: sqErrs([EGG.x1]) };
// the work area at the top left, used once the feature plot is gone
const W3 = { pos: [LX, 3.3], strip: [-4.3, 2.45, 0.95], lo: [LX, 1.8], hi: [LX, 1.3] };
const W3O = { size: 16, maxW: 6.9 };
// the CI of one coefficient: work rows at the top left (S.w3), the result row at height y.
// The position row is the same for every coefficient, so only the first call writes it.
async function ciStep(ci, nm, y, lhs, contains, withPos = false) {
  const w = await ciWork(ci, f2, nm, withPos ? W3 : { ...W3, pos: null }, null, W3O);
  S.w3 = withPos ? w.ms.slice(1) : w.ms;
  const r = keep(
    await row(
      [...ciPieces(lhs, ci), contains ? '\\text{ contains }' : '\\text{ does not contain }', { t: '0', c: C.red }],
      LX,
      y,
      { size: 18 },
    ),
  );
  await fillRow(r, { lo: w.lo, hi: w.hi });
  return r;
}
const collinear = [
  {
    fresh: true,
    cap: 'Two features that carry almost the same information: egg weight $x_1$ and egg length $x_2$ of $n = 20$ eggs. The points lie almost on a line, so the features are nearly collinear.',
    sub: 'Made-up numbers, in the shape of the snowy plover data from the notes. We want to predict the bird’s weight $y$.',
    run: async () => {
      resetState();
      const ax = keep(featAxes());
      const ps = keep(EGG.x1.map((a, i) => dot(FP(a, EGG.x2[i]), C.white, 0.06)));
      S.feat = [ax, ps];
      await play(
        ax.map((m) => fadeIn(m, 0.4)),
        ps.map((m) => fadeIn(m, 0.6)),
      );
    },
  },
  {
    cap: 'Fit the full model $\\hat y = \\theta_0 + \\theta_1 x_1 + \\theta_2 x_2$ by least squares on our sample, then bootstrap it: resample the 20 rows with replacement, refit, and plot the pair $(\\hat\\theta_1, \\hat\\theta_2)$.',
    sub: 'Gold: our sample’s estimate. Gold row numbers in the resample were drawn more than once.',
    run: async () => {
      const m = keep(
        await row(['\\text{full: } \\hat y = \\theta_0 + \\theta_1 x_1 + \\theta_2 x_2', ',\\quad ' + LSQ], LX, 0.15, {
          size: 18,
          maxW: 6.9,
        }),
      );
      const f = keep(await thetaRow('\\text{our sample:}\\;', FULL, -0.35, C.gold));
      const ax = keep(planeAxes());
      await play(
        m.map((x) => fadeIn(x, 0.4)),
        ax.map((x) => fadeIn(x, 0.4)),
      );
      await play(f.map((x) => fadeIn(x, 0.4)));
      S.est = keep(dot(PQ(FULL[1], FULL[2]), C.gold, 0.08));
      await play(fadeIn(S.est, 0.4));
      S.estLab = keep(await coordLabel(FULL, C.gold, f));
      S.res = await eggResample(0, true);
    },
  },
  {
    cap: 'A few more resamples. The pairs don’t scatter in a round cloud: they line up along a diagonal.',
    run: async () => {
      for (let b = 1; b < 4; b++) {
        await drop(S.res, 0.25);
        S.res = await eggResample(b, false);
      }
    },
  },
  {
    cap: `All $B = ${B}$ resamples: a long, thin ridge. A large $\\hat\\theta_1$ comes with a small $\\hat\\theta_2$, and the other way around.`,
    sub: 'Since $x_2 \\approx 16 + 2x_1$, the fit can move weight between the two features ($\\theta_1 + 2\\theta_2$ stays about the same) and still predict about as well.',
    run: async () => {
      await drop([S.res, S.estLab], 0.25);
      const ds = keep(RS3.slice(4).map((r) => dot(PQ(r.full[1], r.full[2]), C.blue, 0.03)));
      await play(ds.map((m) => fadeIn(m, 0.8)));
      scene.remove(S.est);
      scene.add(S.est);
    },
  },
  {
    cap: 'The 95% interval for $\\theta_1$ alone, by the same percentiles as before. It contains 0.',
    sub: 'The work goes where the feature plot was. The gold bar on the $\\hat\\theta_1$ axis is the interval.',
    run: async () => {
      await drop(S.feat, 0.3);
      await ciStep(CI3[0], '\\hat\\theta_1', -1.0, '95\\%\\ \\text{CI for } \\theta_1', true, true);
      const ci = CI3[0];
      const band = keep(
        rect(
          (PQ(ci.lo, 0)[0] + PQ(ci.hi, 0)[0]) / 2,
          PQ(0, 0)[1],
          PQ(ci.hi, 0)[0] - PQ(ci.lo, 0)[0],
          0.14,
          C.gold,
          0.55,
        ),
      );
      await play(fadeIn(band, 0.5));
    },
  },
  {
    cap: 'The same for $\\theta_2$: its interval contains 0 too. On its own, we can’t reject $\\theta_1 = 0$, or $\\theta_2 = 0$.',
    sub: 'Not because the features don’t matter, but because the data can’t tell them apart. The slopes can’t be interpreted for inference.',
    run: async () => {
      await drop(S.w3, 0.3);
      await ciStep(CI3[1], '\\hat\\theta_2', -1.5, '95\\%\\ \\text{CI for } \\theta_2', true);
      const ci = CI3[1];
      const band = keep(
        rect(
          PQ(0, 0)[0],
          (PQ(0, ci.lo)[1] + PQ(0, ci.hi)[1]) / 2,
          0.14,
          PQ(0, ci.hi)[1] - PQ(0, ci.lo)[1],
          C.gold,
          0.55,
        ),
      );
      await play(fadeIn(band, 0.5));
    },
  },
  {
    cap: 'Now drop $x_2$: the simple model $\\hat y = \\theta_0 + \\theta_1 x_1$. Bootstrap it with the same 1000 resamples. Its $\\hat\\theta_1$ barely varies from resample to resample.',
    sub: 'Compare the axes: this histogram spans about 0.4, while the full model’s $\\hat\\theta_1$ ridge spans about 8.',
    run: async () => {
      await drop(S.w3, 0.3);
      const m = keep(
        await row(['\\text{simple: } \\hat y = \\theta_0 + \\theta_1 x_1', ',\\quad ' + LSQ], LX, -2.15, {
          size: 18,
          maxW: 6.9,
        }),
      );
      const f = keep(await thetaRow('\\text{our sample:}\\;', SIMPLE, -2.6, C.gold));
      const ax = keep([
        ...histAxis(H3),
        ptitle('\\text{Simple model: bootstrap } \\hat\\theta_1', H3.X(0.4), H3.base + H3.top + 0.45),
      ]);
      await play(
        m.map((x) => fadeIn(x, 0.4)),
        f.map((x) => fadeIn(x, 0.4)),
        ax.map((x) => fadeIn(x, 0.4)),
      );
      S.sbars = keep(
        bars(
          H3,
          RS3.map((r) => r.simple[1]),
        ),
      );
      await play(S.sbars.map((x) => grow(x, [0, -1, 0], 0.6)));
      const tk = keep(line([H3.X(SIMPLE[1]), H3.base - 0.1, 0], [H3.X(SIMPLE[1]), H3.base + 0.1, 0], C.gold, 5));
      const z = keep(dline([H3.X(0), H3.base, 0], [H3.X(0), H3.base + H3.top + 0.15, 0], C.red, 2.5, 0.1));
      await play(create(tk, 0.3), create(z, 0.4));
    },
  },
  {
    cap: 'The simple model’s 95% interval for $\\theta_1$ does not contain 0, so we reject $\\theta_1 = 0$ at the 5% level.',
    run: async () => {
      const r = await ciStep(CI3S, '\\hat\\theta_1', -3.1, '95\\%\\ \\text{CI for } \\theta_1', false);
      await cutHist(H3, CI3S, S.sbars);
      await play(indicate(r[r.length - 1], C.red));
    },
  },
  {
    fresh: true,
    cap: 'Prediction error on our sample: dropping $x_2$ barely changes it. The full model predicts about as well, but only the simple model’s slope can be used for inference.',
    sub: '$\\mathrm{RMSE} = \\sqrt{\\mathrm{SSE}/n}$ with $\\mathrm{SSE} = \\sum_i (y_i - \\hat y_i)^2$ and $n = 20$. Each $\\hat y_i$ uses the unrounded least-squares $\\hat\\theta$.',
    run: async () => {
      resetState();
      const ttl = keep(ptitle('\\text{Squared errors } (y_i - \\hat y_i)^2 \\text{ on our 20 eggs}', 0, 3.55));
      await play(fadeIn(ttl, 0.4));
      const terms = (e, k0) => e.flatMap((v, j) => [...(j ? ['+'] : []), { t: f4(v), c: C.purple, k: 'e' + (k0 + j) }]);
      const rms = [];
      for (const [j, nm] of ['full', 'simple'].entries()) {
        const e = SQ[nm],
          sse = r4(sum(e)),
          rm = Math.sqrt(sse / N3),
          y = 2.85 - j * 2.75;
        const r1_ = keep(
          await row([`\\text{${nm} model: SSE}`, '=', ...terms(e.slice(0, 10), 0)], LX, y, { size: 17, maxW: 13.4 }),
        );
        const r2_ = keep(
          await row(['+', ...terms(e.slice(10), 10), '=', { t: f4(sse), k: 's', c: C.purple }], LX + 1.2, y - 0.5, {
            size: 17,
            maxW: 12.2,
          }),
        );
        await fillRow(r1_, {}, { s: 0.4 });
        await fillRow(r2_, {}, { last: ['s'] });
        const r3_ = keep(
          await row(
            [
              '\\mathrm{RMSE}',
              '=',
              '\\sqrt{\\mathrm{SSE}/n}',
              '=',
              { t: `\\sqrt{${f4(sse)} / 20}`, c: C.purple },
              '=',
              { t: f4(rm), k: 'r', c: C.teal },
            ],
            LX + 1.2,
            y - 1.1,
            { size: 18 },
          ),
        );
        await fillRow(r3_, {}, { last: ['r'] });
        rms.push(r3_.byKey('r'));
      }
      const cmp = keep(
        await row(
          [
            '\\text{RMSE: full}',
            { t: f4(Math.sqrt(r4(sum(SQ.full)) / N3)), k: 'a', c: C.teal },
            '\\quad\\text{vs simple}',
            { t: f4(Math.sqrt(r4(sum(SQ.simple)) / N3)), k: 'b', c: C.teal },
          ],
          0,
          -3.2,
          { size: 21, align: 'center' },
        ),
      );
      await fillRow(cmp, { a: rms[0], b: rms[1] });
    },
  },
];

// ════════════════════════════ Playground: bootstrap ════════════════════════════
const HP = { ...H1, base: -3.25, top: 2.3, unit: 0.15 };
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// one end of the CI, as the HUD shows it: position, the two sorted values around it, and the value between them
function pctHtml(nm, P, n) {
  const g = (s) => hc(C.gold, s),
    t = (v) => hc(C.teal, f1(v));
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
        html: `last resample: $\\hat\\theta^{(${n})} = \\frac{1}{10}($${last.map((v) => hc(C.teal, v)).join(' $+$ ')}$) =$ ${hc(C.blue, f1(m))}`,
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
    html: `$\\hat\\theta =$ ${hc(C.gold, f1(TH))}`,
  });
  o.push(tk);
  dynSet(o);
  hud(rows);
}
function pgResample(n) {
  const p = S.pg;
  for (let k = 0; k < n; k++) {
    p.last = CARS.map(() => Math.floor(p.R() * CARS.length));
    p.ms.push(r1(mean(p.last.map((i) => CARS[i]))));
  }
  pgRedraw();
}
const PG_B = {
  id: 'pg-bootstrap',
  name: 'Bootstrap CI',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Resample our 10 cars as often as you like and watch the bootstrap distribution and its 95% interval settle down.',
      controls: '<div class="ctl"><button id="p-1">Resample ×1</button><button id="p-100">Resample ×100</button></div>',
      run: async () => {
        resetState();
        S.cards = CARS.map((v, i) => card(v, CX(i), 2.75));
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
  { id: 'collinear', name: 'Collinearity', group: 'Step by step', steps: collinear },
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
