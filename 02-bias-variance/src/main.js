import {
  Scene,
  Dot,
  MathTex,
  Line,
  DashedLine,
  Circle,
  Rectangle,
  Arrow,
  FunctionGraph,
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
const GHOST = '#2f6b7a'; // earlier fits, drawn faintly
// colour of each part of the error: sigma^2 / Var / Bias
const COL = { s2: C.teal, var: '#C29BFF', bias: C.red }; // Var: a brighter purple than C.purple, readable on black

// ════════════════════════════ math ════════════════════════════
const nz = (x) => (Object.is(x, -0) || Math.abs(x) < 1e-12 ? 0 : x);
const fx = (x, k = 2) => {
  const v = nz(Number(x.toFixed(k)));
  return (v < 0 ? '-' : '') + Math.abs(v).toFixed(k);
};
const f1 = (x) => fx(x, 1),
  f2 = (x) => fx(x, 2);
const par = (s) => (String(s).startsWith('-') ? `(${s})` : String(s));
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
// an arrow, or just a line when it is too short for a tip
const arrow = (a, b, color, w = 4) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3
    ? line(a, b, color, w)
    : new Arrow({ start: a, end: b, color, strokeWidth: w, tipLength: 0.16, tipWidth: 0.16 });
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
const ptitle = (t, x, y) => tex(t, [x, y, 0], { size: 24, color: '#cfcfcf' });

const $ = (id) => document.getElementById(id);

// ════════════════════════════ the data-generating process ════════════════════════════
// Y = f(x) + eps at the fixed points x = 0, 1, ..., 9, with E[eps] = 0 and Var(eps) = sigma^2 = 1.
// Every value is rounded to one decimal, and the numbers on screen are computed from those rounded values.
// The seed is chosen so that, at x0 with K = 10 datasets, the averages come out exact to 1–2 decimals.
const N = 10,
  K = 10,
  X0 = 8,
  SEED = 1008717,
  LOW = 1,
  HIGH = 6,
  DMAX = 8;
const XS = [...Array(N).keys()];
const fTrue = (x) => 4 + 2.5 * Math.sin(x / 2);
const F = XS.map((x) => r1(fTrue(x))); // f at the data x's
const F0 = F[X0];
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// K datasets {e, y}: noise e_i ~ N(0, 1) and y_i = f(x_i) + e_i
function datasets(seed) {
  const R = mulberry32(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  return Array.from({ length: K }, () => {
    const e = XS.map(() => r1(gauss()));
    return { e, y: XS.map((_, i) => r1(F[i] + e[i])) };
  });
}
const DS = datasets(SEED);
// least-squares polynomial of degree d through (XS, ys); returns the fitted function
function polyfit(ys, d) {
  const u = (t) => (t - 4.5) / 4.5,
    m = d + 1;
  const A = Array.from({ length: m }, () => Array(m + 1).fill(0));
  XS.forEach((t, i) => {
    const p = [];
    for (let j = 0; j < m; j++) p.push(u(t) ** j);
    for (let a = 0; a < m; a++) {
      for (let b = 0; b < m; b++) A[a][b] += p[a] * p[b];
      A[a][m] += p[a] * ys[i];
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
  const w = A.map((r, i) => r[m] / r[i]);
  return (t) => w.reduce((s, wj, j) => s + wj * u(t) ** j, 0);
}
// the K fits of degree d and their predictions at x0 (rounded to one decimal)
function atX0(d, D = DS) {
  const fits = D.map((s) => polyfit(s.y, d));
  const v = fits.map((g) => r1(g(X0)));
  const E = v.reduce((a, b) => a + b, 0) / K;
  const sq = v.map((a) => r2((a - E) ** 2));
  const vr = sq.reduce((a, b) => a + b, 0) / K;
  return { fits, v, E, sq, var: vr, b: E - F0, b2: (E - F0) ** 2 };
}
// exact expectations over all datasets, averaged over the 10 x's.
// Least squares is linear in y, so E[f_hat] is the fit to f itself, and the average variance is sigma^2 (d+1)/n.
function exact(d) {
  const g = polyfit(F, d);
  const b2 = r2(XS.reduce((s, x, i) => s + (g(x) - F[i]) ** 2, 0) / N);
  const vr = (d + 1) / N;
  return { d, b2, var: vr, test: 1 + vr + b2, train: 1 - vr + b2 };
}

// ════════════════════════════ plot of the data: x in [0, 9], y in [0, 9] ════════════════════════════
let PG = { ox: -6.0, oy: -3.0, sx: 0.6, sy: 0.6 };
const PP = (x, y) => [PG.ox + x * PG.sx, PG.oy + y * PG.sy, 0];
function plotAxes() {
  const o = [line(PP(-0.5, 0), PP(9.5, 0), C.grey, 2), line(PP(-0.5, 0), PP(-0.5, 9.3), C.grey, 2)];
  for (const x of XS) o.push(tex(String(x), [PP(x, 0)[0], PP(x, 0)[1] - 0.28, 0], { size: 22, color: C.grey }));
  for (const y of [2, 4, 6, 8])
    o.push(
      tex(String(y), [PP(-0.5, y)[0] - 0.27, PP(0, y)[1], 0], { size: 22, color: C.grey }),
      line([PP(-0.5, y)[0] - 0.05, PP(0, y)[1], 0], [PP(-0.5, y)[0] + 0.05, PP(0, y)[1], 0], C.grey, 2),
    );
  o.push(
    tex('x', [PP(9.5, 0)[0] + 0.2, PP(0, 0)[1], 0], { size: 24 }),
    tex('y', [PP(-0.5, 0)[0], PP(0, 9.3)[1] + 0.22, 0], { size: 24 }),
  );
  return o;
}
const curve = (fn, col = C.blue, w = 3) => graph((x) => clamp(fn(x), -0.4, 9.4), 0, 9, PP, col, w);
// only the parts of the curve inside the plot area (0 <= y <= 9.3), for fits that can leave it
const inPlot = (y) => y >= 0 && y <= 9.3;
function clippedCurve(fn, col, w) {
  const out = [];
  let a = null;
  for (let i = 0; i <= 900; i++) {
    const x = i / 100,
      ok = inPlot(fn(x));
    if (ok && a === null) a = x;
    if ((!ok || i === 900) && a !== null) {
      const b = ok ? x : x - 0.01;
      if (b > a) out.push(graph(fn, a, b, PP, col, w, Math.max(4, Math.round((b - a) * 18))));
      a = null;
    }
  }
  return out;
}
const dataDots = (ys) => ys.map((y, i) => dot(PP(XS[i], y), C.white, 0.065));
// the vertical number line beside the plot, on the same y scale
let NX = -0.9;
const NL = (v, dx = 0) => [NX + dx, PP(0, clamp(v, 0, 9.3))[1], 0];
function numberLine() {
  const o = [line(NL(0), NL(9), C.grey, 2)];
  for (const y of [0, 2, 4, 6, 8]) o.push(line(NL(y, -0.06), NL(y, 0.06), C.grey, 2));
  o.push(tex('\\hat f_k(x_0)', [NX, PP(0, 9.3)[1] + 0.25, 0], { size: 20, color: C.blue }));
  return o;
}
const x0Marker = () => [
  dline(PP(X0, 0), PP(X0, 9), C.grey, 1.5),
  tex('x_0 = 8', [PP(X0, 0)[0], PP(0, 9.3)[1] + 0.25, 0], { size: 20 }),
];

// ════════════════════════════ 1. Data-generating process ════════════════════════════
const DROW = (i) => 2.6 - i * 0.56;
const dgp = [
  {
    fresh: true,
    cap: 'Suppose the true relationship is $f(x) = 4 + 2.5\\sin(x/2)$ (yellow), and each observation adds noise with $\\sigma^2 = 1$.',
    run: async () => {
      resetState();
      PG = { ox: -6.0, oy: -3.0, sx: 0.6, sy: 0.6 };
      const ax = keep(plotAxes());
      const ttl = keep(ptitle('\\text{True function: } f(x) = 4 + 2.5\\sin(x/2)', PP(4.5, 0)[0], 3.35));
      await play(
        ax.map((m) => fadeIn(m, 0.4)),
        fadeIn(ttl, 0.4),
      );
      S.f = keep(curve(fTrue, C.yellow, 3.5));
      S.ttl = ttl;
      await play(create(S.f, 1.2));
    },
  },
  {
    cap: 'We observe $Y = f(x) + \\varepsilon$ at the $n = 10$ points $x = 0, 1, \\dots, 9$.',
    sub: 'The noise has $E[\\varepsilon] = 0$ and $\\mathrm{Var}(\\varepsilon) = \\sigma^2 = 1$, the observation variance. Each $\\varepsilon_i$ is a new random draw, rounded to one decimal, and moves its point up or down from the curve.',
    run: async () => {
      const D = DS[0];
      const hdr = keep(ptitle('\\text{One dataset}', 3.6, 3.35));
      await play(fadeIn(hdr, 0.4));
      S.hdr = hdr;
      S.eps = [];
      S.dots = [];
      S.rows = [];
      for (const i of XS) {
        const slow = i < 2 && !FAST,
          x = XS[i],
          y = D.y[i];
        const r = keep(
          await row(
            [
              `y_{${i + 1}}`,
              '=',
              `f(${x})`,
              '+',
              `\\varepsilon_{${i + 1}}`,
              '=',
              { t: f1(F[i]), k: 'f', c: C.yellow },
              '+',
              { t: par(f1(D.e[i])), k: 'e', c: C.teal },
              '=',
              { t: f1(y), k: 'y' },
            ],
            0.3,
            DROW(i),
            { size: 24 },
          ),
        );
        const fl = tex(f1(F[i]), [PP(x, F[i])[0], PP(x, F[i])[1] + 0.28, 0], { size: 18, color: C.yellow });
        const seg = keep(line(PP(x, F[i]), PP(x, y), C.teal, 3));
        const d = keep(dot(PP(x, y), C.white, 0.075));
        if (slow) {
          // f(x_i) is read off the curve, the noise is drawn, and y_i is where the point lands
          await play(fadeIn(fl, 0.4));
          await play(r.rest().map((m) => fadeIn(m, 0.35)));
          await fly([[fl, r.byKey('f')]], 0.7);
          await play(fadeOut(fl, 0.2), write(r.byKey('e'), 0.4), create(seg, 0.5));
          await play(write(r.byKey('y'), 0.4), fadeIn(d, 0.4));
        } else {
          await fly([[fl, r.byKey('f')]], 0.25, [
            r.filter((m) => m._key !== 'f').map((m) => fadeIn(m, 0.25)),
            fadeIn(seg, 0.25),
            fadeIn(d, 0.25),
          ]);
        }
        S.eps.push(seg);
        S.dots.push(d);
        S.rows.push(r);
      }
    },
  },
  {
    cap: 'We observe only the 10 points, not $f$ or the noise.',
    sub: 'A new draw of the noise gives different points.',
    run: async () => {
      await drop([S.f, S.eps, S.rows, S.ttl, S.hdr], 0.6);
      const ttl = keep(ptitle('\\text{What we see}', PP(4.5, 0)[0], 3.35));
      await play(
        fadeIn(ttl, 0.4),
        S.dots.map((d) => indicate(d, C.white)),
      );
    },
  },
];

// ════════════════════════════ 2. Many fits ════════════════════════════
// table of the K predictions at x0, right of the number line
const TB = { k: 0.9, v: 1.95, sq: 2.95 };
const TY = (k) => 2.9 - k * 0.46;
const BOT = { mean: -2.35, bias: -2.95, var: -3.55 }; // rows under the plot
// where the k-th dot sits on the number line (equal values side by side)
const nlDot = (st, k) => NL(st.v[k], 0.13 * st.v.slice(0, k).filter((v) => v === st.v[k]).length);

async function fitsSetup(d) {
  PG = { ox: -6.3, oy: -1.5, sx: 0.5, sy: 0.48 };
  NX = -0.9;
  const st = atX0(d);
  S.ft = { d, st, vals: [], dots: [], curves: [], pts: [] };
  const fr = keep([
    ...plotAxes(),
    ...numberLine(),
    ...x0Marker(),
    ptitle(`\\text{Degree-${d} fits}`, PP(4.5, 0)[0], 3.5),
    tex('k', [TB.k, 3.45, 0], { size: 24, color: C.grey }),
    tex('\\hat f_k(x_0)', [TB.v, 3.45, 0], { size: 24, color: C.blue }),
  ]);
  await play(fr.map((m) => fadeIn(m, 0.4)));
}
// dataset k: its points, its fit, and the fit's prediction at x0, which goes to the table and the number line
async function showFit(k, slow) {
  const ft = S.ft,
    g = ft.st.fits[k],
    v = ft.st.v[k];
  const pts = keep(dataDots(DS[k].y));
  const s = slow ? 1 : 0.35;
  await play(
    ft.pts.map((m) => fadeOut(m, 0.3 * s)),
    pts.map((m) => fadeIn(m, 0.4 * s)),
    ft.curves.length ? recolor(ft.curves[ft.curves.length - 1], GHOST, 0.3 * s) : null,
  );
  ft.pts.forEach((m) => scene.remove(m));
  ft.pts = pts;
  const c = keep(curve(g, C.blue, 3));
  await play(create(c, 0.9 * s));
  const p = PP(X0, v);
  const dt = keep(dot(p, C.blue, 0.075));
  const lab = tex(f1(v), [p[0] - 0.36, p[1] + 0.2, 0], { size: 18, color: C.blue });
  await play(fadeIn(dt, 0.3 * s), fadeIn(lab, 0.3 * s));
  const kl = keep(tex(String(k + 1), [TB.k, TY(k), 0], { size: 24, color: C.grey }));
  const val = keep(tex(f1(v), [TB.v, TY(k), 0], { size: 24, color: C.blue }));
  await fly([[lab, val]], 0.7 * s, [fadeIn(kl, 0.3 * s), moveTo(dt, nlDot(ft.st, k), 0.7 * s)]);
  await play(fadeOut(lab, 0.15));
  ft.curves.push(c);
  ft.vals.push(val);
  ft.dots.push(dt);
}
async function fitsMore() {
  for (let k = 1; k < K; k++) await showFit(k, k < 3 && S.ft.d === LOW);
  await play(
    S.ft.pts.map((m) => fadeOut(m, 0.3)),
    recolor(S.ft.curves[K - 1], GHOST, 0.3),
  );
  S.ft.pts.forEach((m) => scene.remove(m));
}
// E[f_hat(x0)]: the average of the 10 predictions
async function fitsMean() {
  const ft = S.ft,
    pcs = ['E[\\hat f(x_0)]', '=', '\\tfrac{1}{10}('];
  ft.st.v.forEach((v, k) => {
    if (k) pcs.push('+');
    pcs.push({ t: f1(v), k: 'v' + k, c: C.blue });
  });
  pcs.push(')', '=', { t: f1(ft.st.E), k: 'E', c: C.gold });
  const r = keep(await row(pcs, -6.6, BOT.mean, { size: 26 }));
  await fillRow(r, Object.fromEntries(ft.vals.map((m, k) => ['v' + k, m])), { last: ['E'] });
  const tick = keep(line(NL(ft.st.E, -0.3), NL(ft.st.E, 0.3), C.gold, 4));
  const lab = keep(tex(f1(ft.st.E), [NX + 0.6, NL(ft.st.E)[1], 0], { size: 19, color: C.gold }));
  await play(create(tick, 0.4));
  await fly([[r.byKey('E'), lab]], 0.7);
  ft.mean = r;
  ft.Elab = lab;
}
// Bias: from the average prediction to the true value f(x0)
async function fitsBias() {
  const ft = S.ft,
    st = ft.st;
  const fc = keep(curve(fTrue, C.yellow, 2));
  const fp = PP(X0, F0);
  const fd = keep(dot(fp, C.yellow, 0.075));
  const fl = tex(f1(F0), [fp[0] + 0.32, fp[1] - 0.25, 0], { size: 18, color: C.yellow });
  await play(create(fc, 0.8));
  await play(fadeIn(fd, 0.3), write(fl, 0.4));
  const tick = keep(line(NL(F0, -0.3), NL(F0, 0.3), C.yellow, 4));
  const fnl = keep(tex(f1(F0), [NX - 0.6, NL(F0)[1], 0], { size: 19, color: C.yellow }));
  await fly([[fl, fnl]], 0.7, [create(tick, 0.4)]);
  await drop([fl], 0.2);
  const ar = keep(arrow(NL(st.E, -0.18), NL(F0, -0.18), COL.bias, 4));
  await play(create(ar, 0.5));
  const r = keep(
    await row(
      [
        '\\mathrm{Bias}(\\hat f(x_0))',
        '=',
        'E[\\hat f(x_0)]',
        '-',
        'f(x_0)',
        '=',
        { t: f1(st.E), k: 'E', c: C.gold },
        '-',
        { t: f1(F0), k: 'f', c: C.yellow },
        '=',
        { t: f1(st.b), k: 'b', c: COL.bias },
        ',\\qquad\\mathrm{Bias}^2',
        '=',
        '(',
        { t: f1(st.b), k: 'b2a', c: COL.bias },
        ')^2',
        '=',
        { t: f2(st.b2), k: 'b2', c: COL.bias },
      ],
      -6.6,
      BOT.bias,
      { size: 26 },
    ),
  );
  const pre = r.slice(0, 11);
  pre.byKey = r.byKey;
  await fillRow(pre, { E: ft.Elab, f: fnl }, { last: ['b'] });
  const post = r.slice(11);
  post.byKey = r.byKey;
  await fillRow(post, { b2a: r.byKey('b') }, { last: ['b2'] });
}
// Var: the average squared distance of the predictions from their own average
async function fitsVar() {
  const ft = S.ft,
    st = ft.st;
  const hdr = keep(tex('(\\hat f_k(x_0) - E[\\hat f(x_0)])^2', [TB.sq + 1.0, 3.45, 0], { size: 24, color: COL.var }));
  await play(fadeIn(hdr, 0.4));
  const cells = [];
  for (let k = 0; k < K; k++) {
    const slow = k < 2 && !FAST;
    const r = keep(
      await row(
        [
          '(',
          { t: f1(st.v[k]), k: 'v', c: C.blue },
          '-',
          { t: f1(st.E), k: 'E', c: C.gold },
          ')^2',
          '=',
          { t: f2(st.sq[k]), k: 'sq', c: COL.var },
        ],
        TB.sq,
        TY(k),
        { size: 24 },
      ),
    );
    if (slow) {
      const seg = line(NL(st.E, 0.28), NL(st.v[k], 0.28), COL.var, 4);
      await play(create(seg, 0.4), indicate(ft.dots[k], COL.var));
      await fillRow(r, { v: ft.vals[k], E: ft.Elab }, { s: 0.6, last: ['sq'] });
      await play(fadeOut(seg, 0.3));
      scene.remove(seg);
    } else
      await fly(
        [[ft.vals[k], r.byKey('v')]],
        0.25,
        r.filter((m) => m._key !== 'v').map((m) => fadeIn(m, 0.25)),
      );
    cells.push(r.byKey('sq'));
  }
  const pcs = ['\\mathrm{Var}(\\hat f(x_0))', '=', '\\tfrac{1}{10}('];
  st.sq.forEach((q, k) => {
    if (k) pcs.push('+');
    pcs.push({ t: f2(q), k: 'q' + k, c: COL.var });
  });
  pcs.push(')', '=', { t: f2(st.var), k: 'var', c: COL.var });
  const r = keep(await row(pcs, -6.6, BOT.var, { size: 26 }));
  await fillRow(r, Object.fromEntries(cells.map((m, k) => ['q' + k, m])), { last: ['var'] });
  // the spread of the predictions on the number line
  const lo = Math.min(...st.v),
    hi = Math.max(...st.v);
  const band = keep(rect(NX + 0.06, (NL(lo)[1] + NL(hi)[1]) / 2, 0.62, NL(hi)[1] - NL(lo)[1] + 0.1, COL.var, 0.22));
  await play(fadeIn(band, 0.5));
}
function fitSteps(d) {
  const lo = d === LOW;
  return [
    {
      fresh: true,
      cap: lo
        ? 'Suppose we could draw many datasets from the same process, and we fit a line (degree 1) to each one.'
        : 'Suppose we fit a degree-6 polynomial to each of the same 10 datasets instead.',
      sub: lo
        ? 'The first dataset is the one from the previous tab. Its prediction at $x_0 = 8$ is $\\hat f(x_0)$.'
        : 'A degree-6 polynomial is more flexible, so each fit follows its own dataset more closely.',
      run: async () => {
        if (lo) resetState();
        else await cleanSlate();
        await fitsSetup(d);
        await showFit(0, lo);
        if (!lo) await fitsMore();
      },
    },
    ...(lo
      ? [
          {
            cap: 'We draw 9 more datasets with new noise and fit a line to each. Each line gives a different prediction at $x_0$, shown on the number line.',
            sub: '$\\hat f(x_0)$ is a random variable. Its value depends on the dataset.',
            run: fitsMore,
          },
        ]
      : []),
    {
      cap: lo
        ? 'The average prediction $E[\\hat f(x_0)]$ is the mean of the 10 values (gold).'
        : 'We average the 10 degree-6 predictions at $x_0$.',
      sub: lo
        ? 'With infinitely many datasets, this average would be the exact expectation. We use the 10 we have.'
        : '',
      run: fitsMean,
    },
    {
      cap: lo
        ? 'The model bias is the average prediction minus the true value, $\\mathrm{Bias}(\\hat f(x_0)) = E[\\hat f(x_0)] - f(x_0)$. At $x_0 = 8$ the lines are too high on average, because a line cannot follow the curve.'
        : 'The degree-6 fits are close to $f(x_0)$ on average, so the model bias is small.',
      run: fitsBias,
    },
    {
      cap: lo
        ? 'The model variance measures how spread out the predictions are around their average, $\\mathrm{Var}(\\hat f(x_0)) = E[(\\hat f(x_0) - E[\\hat f(x_0)])^2]$.'
        : 'The degree-6 predictions are more spread out. Their model variance is about four times larger.',
      sub: lo
        ? 'Degree 1 has high model bias and low model variance. The lines are close to each other, and all of them are too high at $x_0$.'
        : 'Degree 6 has low model bias and high model variance. Each fit follows the noise in its own dataset.',
      run: fitsVar,
    },
  ];
}
// 2×2 targets: the center is f(x0), each dot is one prediction. Columns: low / high model variance. Rows: low / high model bias.
const TG = { r: 1.1, xs: [-3.6, 1.6], ys: [2.0, -1.45], spread: [0.3, 0.75], shift: [0, 0.55] };
// fixed dot pattern (a sunflower spiral with an empty middle, so no dot hides f(x0)); every visit draws the same picture
const OFF = [...Array(K).keys()].map((i) => {
  const r = Math.sqrt((i + 3.5) / (K + 3)),
    a = i * 2.4;
  return [r * Math.cos(a), r * Math.sin(a)];
});
async function targets() {
  S.tg = [];
  for (const [bi, cy] of TG.ys.entries())
    for (const [vi, cx] of TG.xs.entries()) {
      const s = TG.spread[vi],
        sh = TG.shift[bi];
      // high model bias moves the cluster up: the degree-1 predictions are too high
      const ps = OFF.map(([u, v]) => [cx + sh + s * u, cy + sh + s * v, 0]);
      const m = [ps.reduce((a, p) => a + p[0], 0) / K, ps.reduce((a, p) => a + p[1], 0) / K, 0];
      const [lb, lv] = [bi, vi].map((j) => ['low', 'high'][j]);
      const q = {
        rings: [1, 2 / 3, 1 / 3].map(
          (f) => new Circle({ radius: TG.r * f, color: C.grey, strokeWidth: 2, center: [cx, cy, 0] }),
        ),
        center: dot([cx, cy, 0], C.yellow, 0.07),
        dots: ps.map((p) => dot(p, C.blue, 0.06)),
        mean: dot(m, C.gold, 0.11),
        lab: tex(`\\text{${lb} model bias, ${lv} model variance}`, [cx, cy - TG.r - 0.35, 0], {
          size: 22,
          color: '#cfcfcf',
        }),
        cx,
        cy,
      };
      keep(q.rings, q.center, q.dots, q.mean, q.lab);
      S.tg.push(q);
    }
  // legend: what each colour of dot is
  const legend = [];
  for (const [j, [c, t]] of [
    [C.yellow, 'f(x_0)'],
    [C.blue, '\\hat f_k(x_0)'],
    [C.gold, 'E[\\hat f(x_0)]'],
  ].entries())
    legend.push(dot([4.9, 0.6 - j * 0.6, 0], c, 0.08), ...(await row([{ t, c }], 5.15, 0.6 - j * 0.6, { size: 24 })));
  keep(legend);
  await play(
    S.tg.map((q) => [q.rings.map((m) => create(m, 0.6)), fadeIn(q.lab, 0.4)]),
    legend.map((m) => fadeIn(m, 0.4)),
  );
  await play(S.tg.map((q) => q.dots.map((m) => fadeIn(m, 0.5))));
  await play(S.tg.map((q) => fadeIn(q.mean, 0.4)));
  // the true value last, so it is drawn on top
  await play(S.tg.map((q) => fadeIn(q.center, 0.4)));
}
// the two models from this tab: degree 1 is high bias / low variance, degree 6 is low bias / high variance
async function targetDegrees() {
  const pick = [
    [2, LOW],
    [1, HIGH],
  ]; // [index into S.tg (row * 2 + column), degree]
  await play(
    S.tg
      .filter((_, i) => !pick.some(([j]) => j === i))
      .map((q) => [q.rings, q.center, q.dots, q.mean, q.lab].flat().map((m) => recolor(m, C.dim, 0.5))),
  );
  for (const [i, d] of pick) {
    const q = S.tg[i],
      st = atX0(d);
    const r = keep(
      await row(
        [
          `\\text{degree ${d}:}\\quad\\mathrm{Bias}`,
          '=',
          { t: f1(st.b), c: COL.bias },
          ',\\quad\\mathrm{Var}',
          '=',
          { t: f2(st.var), c: COL.var },
        ],
        q.cx,
        q.cy - TG.r - 0.8,
        { size: 22, align: 'center' },
      ),
    );
    await fillRow(r);
  }
}
const targetSteps = [
  {
    fresh: true,
    cap: 'Model bias is the distance from the average prediction to $f(x_0)$. Model variance is the spread of the predictions around their average.',
    sub: 'Each dot is a prediction $\\hat f_k(x_0)$ from a model fit on a different dataset. Model bias and model variance are separate, so all four combinations are possible.',
    run: async () => {
      await cleanSlate();
      await targets();
    },
  },
  {
    cap: 'At $x_0 = 8$, the degree-1 fits have high model bias and low model variance. The degree-6 fits have low model bias and high model variance.',
    run: targetDegrees,
  },
];
const fits = [...fitSteps(LOW), ...fitSteps(HIGH), ...targetSteps];

// ════════════════════════════ 3. Decomposition ════════════════════════════
const DX = -6.6;
const RISK = ['E[(Y - \\hat Y)^2]', '='];
const PARTS = [
  { t: '\\sigma^2', k: 's2', c: COL.s2 },
  '+',
  { t: '\\mathrm{Var}(\\hat f(x))', k: 'var', c: COL.var },
  '+',
  { t: '\\mathrm{Bias}(\\hat f(x))^2', k: 'b2', c: COL.bias },
];
// stacked bar: sigma^2, then Var, then Bias^2, from the bottom
const BAR = { y0: -3.55, s: 1.45, w: 1.0 };
async function riskBar(x, st, rr, name) {
  const parts = [
    [1, COL.s2, 's2'],
    [st.var, COL.var, 'var'],
    [st.b2, COL.bias, 'b2'],
  ];
  const base = keep(line([x - 0.8, BAR.y0, 0], [x + 0.8, BAR.y0, 0], C.grey, 2));
  const nm = keep(tex(name, [x, BAR.y0 - 0.3, 0], { size: 21, color: C.grey }));
  await play(fadeIn(base, 0.3), fadeIn(nm, 0.3));
  let y = BAR.y0;
  for (const [v, col, k] of parts) {
    const h = v * BAR.s;
    const b = keep(rect(x, y + h / 2, BAR.w, h, col, 0.8));
    const lab = keep(tex(f2(v).replace(/\.00$/, ''), [x + BAR.w / 2 + 0.35, y + h / 2, 0], { size: 19, color: col }));
    await play(grow(b, [0, -1, 0], 0.5));
    await fly([[rr.byKey(k), lab]], 0.6);
    y += h;
  }
  const tot = keep(tex(f2(1 + st.var + st.b2), [x, y + 0.25, 0], { size: 21 }));
  await fly([[rr.byKey('R'), tot]], 0.6);
}
const decomp = [
  {
    fresh: true,
    cap: 'Suppose we predict a new observation $Y = f(x) + \\varepsilon$ with $\\hat Y = \\hat f(x)$. The model risk is the expected squared error $E[(Y - \\hat Y)^2]$.',
    sub: 'For any random variable $Z$, $E[Z^2] = \\mathrm{Var}(Z) + (E[Z])^2$. We use it with $Z = Y - \\hat Y$.',
    run: async () => {
      resetState();
      const r = keep(
        await row(
          [...RISK, { t: '\\mathrm{Var}(Y - \\hat Y)', k: 'V' }, '+', { t: '(E[Y - \\hat Y])^2', k: 'M' }],
          DX,
          2.9,
          { size: 26 },
        ),
      );
      await fillRow(r);
      S.r1 = r;
    },
  },
  {
    cap: 'In the variance term, $f(x)$ is a constant and drops out. The new noise $\\varepsilon$ is independent of $\\hat f$, which was fit on other data, so the two variances add.',
    run: async () => {
      const r = keep(
        await row(
          [
            { t: '\\mathrm{Var}(Y - \\hat Y)', k: 'V' },
            '=',
            '\\mathrm{Var}(f(x) + \\varepsilon - \\hat f(x))',
            '=',
            '\\mathrm{Var}(\\varepsilon)',
            '+',
            '\\mathrm{Var}(\\hat f(x))',
            '=',
            { t: '\\sigma^2', k: 's2', c: COL.s2 },
            '+',
            { t: '\\mathrm{Var}(\\hat f(x))', k: 'var', c: COL.var },
          ],
          DX,
          1.8,
          { size: 24, maxW: 13.2 },
        ),
      );
      await fillRow(r, { V: S.r1.byKey('V') }, { last: ['s2', 'var'] });
      S.r2 = r;
    },
  },
  {
    cap: 'In the squared-mean term, $E[\\varepsilon] = 0$. What remains is $f(x) - E[\\hat f(x)]$, which is minus the model bias. Squaring removes the sign.',
    run: async () => {
      const r = keep(
        await row(
          [
            { t: '(E[Y - \\hat Y])^2', k: 'M' },
            '=',
            '(f(x) + E[\\varepsilon] - E[\\hat f(x)])^2',
            '=',
            '(f(x) - E[\\hat f(x)])^2',
            '=',
            { t: '\\mathrm{Bias}(\\hat f(x))^2', k: 'b2', c: COL.bias },
          ],
          DX,
          0.7,
          { size: 24, maxW: 13.2 },
        ),
      );
      await fillRow(r, { M: S.r1.byKey('M') }, { last: ['b2'] });
      S.r3 = r;
    },
  },
  {
    cap: 'Together, model risk $=$ observation variance $+$ model variance $+$ (model bias)$^2$.',
    sub: 'The observation variance $\\sigma^2$ is the irreducible error. No model can reduce it. The choice of model trades off the other two terms.',
    run: async () => {
      const r = keep(await row([...RISK, ...PARTS], DX, -0.6, { size: 28 }));
      await fillRow(r, { s2: S.r2.byKey('s2'), var: S.r2.byKey('var'), b2: S.r3.byKey('b2') });
      const box = keep(
        rect(
          (r[0].getCenter()[0] + r[r.length - 1].getCenter()[0]) / 2,
          -0.6,
          r[r.length - 1].getCenter()[0] -
            r[0].getCenter()[0] +
            r[r.length - 1].getWidth() / 2 +
            r[0].getWidth() / 2 +
            0.4,
          0.85,
          C.yellow,
          0,
          2,
        ),
      );
      await play(create(box, 0.6));
      const notes = keep([
        // two lines each, so they stay clear of each other
        tex('\\text{observation}', [r.byKey('s2').getCenter()[0], -1.3, 0], { size: 18, color: COL.s2 }),
        tex('\\text{variance}', [r.byKey('s2').getCenter()[0], -1.6, 0], { size: 18, color: COL.s2 }),
        tex('\\text{model}', [r.byKey('var').getCenter()[0], -1.3, 0], { size: 18, color: COL.var }),
        tex('\\text{variance}', [r.byKey('var').getCenter()[0], -1.6, 0], { size: 18, color: COL.var }),
        tex('(\\text{model bias})^2', [r.byKey('b2').getCenter()[0], -1.3, 0], { size: 18, color: COL.bias }),
      ]);
      await play(notes.map((m) => fadeIn(m, 0.4)));
    },
  },
  {
    fresh: true,
    cap: 'These are the numbers at $x_0 = 8$ from the Model bias & variance tab. The observation variance $\\sigma^2 = 1$ comes from the data-generating process.',
    sub: `The sums ${f2(atX0(LOW).var * K)} and ${f2(atX0(HIGH).var * K)} are the 10 squared deviations from the Model bias & variance tab, added up. With these averages, the three parts add up exactly.`,
    run: async () => {
      await cleanSlate();
      const top = keep(await row([...RISK, ...PARTS], DX, 3.25, { size: 24 }));
      await play(top.map((m) => fadeIn(m, 0.4)));
      S.rec = {};
      const hdr = keep(
        await row(
          [
            '\\text{From the Model bias }\\&\\text{ variance tab, at } x_0 = 8\\text{, where } f(x_0) =',
            { t: f1(F0), k: 'f', c: C.yellow },
            '\\text{:}',
          ],
          DX,
          2.25,
          { size: 22, color: '#cfcfcf' },
        ),
      );
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      for (const [j, d] of [LOW, HIGH].entries()) {
        const st = atX0(d);
        // each value written out from its parts: E and f(x0) give Bias^2, the sum of squared deviations gives Var
        const r = keep(
          await row(
            [
              `\\text{degree ${d}:}\\quad E[\\hat f(x_0)]`,
              '=',
              { t: f1(st.E), k: 'E', c: C.gold },
              ',\\qquad\\mathrm{Bias}^2',
              '=',
              '(',
              { t: f1(st.E), k: 'Eb', c: C.gold },
              '-',
              { t: f1(F0), k: 'f', c: C.yellow },
              ')^2',
              '=',
              { t: f2(st.b2), k: 'b2', c: COL.bias },
              ',\\qquad\\mathrm{Var}',
              '=',
              '\\tfrac{1}{10}\\cdot',
              { t: f2(st.var * K), k: 'ss', c: COL.var },
              '=',
              { t: f2(st.var), k: 'var', c: COL.var },
            ],
            DX,
            1.65 - j * 0.55,
            { size: 22, maxW: 13.2 },
          ),
        );
        const part = (a, b) => Object.assign(r.slice(a, b), { byKey: r.byKey });
        await fillRow(part(0, 3));
        await fillRow(part(3, 12), { Eb: r.byKey('E'), f: hdr.byKey('f') }, { last: ['b2'] });
        await fillRow(part(12), {}, { last: ['var'] });
        S.rec[d] = { r, st };
      }
      const s2 = keep(
        await row(
          [
            '\\text{observation variance } \\sigma^2',
            '=',
            { t: '1', k: 's2', c: COL.s2 },
            ',\\quad\\text{the same for both models}',
          ],
          DX,
          0.55,
          { size: 23 },
        ),
      );
      await play(s2.map((m) => fadeIn(m, 0.4)));
      S.s2 = s2;
    },
  },
  ...[LOW, HIGH].map((d, j) => ({
    cap:
      j === 0
        ? 'For degree 1, the model risk is the observation variance plus the model variance plus the squared model bias. Most of the reducible error is model bias.'
        : 'For degree 6, the total is similar, and most of the reducible error is model variance.',
    run: async () => {
      const { r: rec, st } = S.rec[d];
      const rr = keep(
        await row(
          [
            `\\text{degree ${d}:}\\quad E[(Y - \\hat Y)^2]`,
            '=',
            { t: '1', k: 's2', c: COL.s2 },
            '+',
            { t: f2(st.var), k: 'var', c: COL.var },
            '+',
            { t: f2(st.b2), k: 'b2', c: COL.bias },
            '=',
            { t: f2(1 + st.var + st.b2), k: 'R' },
          ],
          DX,
          -0.6 - j * 0.65,
          { size: 23 },
        ),
      );
      await fillRow(rr, { s2: S.s2.byKey('s2'), var: rec.byKey('var'), b2: rec.byKey('b2') }, { last: ['R'] });
      await riskBar(2.6 + j * 2.7, st, rr, `\\text{degree ${d}}`);
    },
  })),
];

// ════════════════════════════ 4. Tradeoff ════════════════════════════
const EX = [...Array(DMAX + 1).keys()].map(exact);
const BEST = EX.reduce((b, e) => (e.test < b.test ? e : b)).d;
const CG = { ox: -5.9, oy: -3.2, dx: 0.6, sy: 1.0, bw: 0.4 };
const CP = (d, e) => [CG.ox + d * CG.dx, CG.oy + e * CG.sy, 0];
const TT = { d: 0.25, test: 0.65, train: 3.95 };
const TR = (d) => 2.6 - d * 0.47;
// inset under the table: the average fit E[f_hat] (the fit to f itself) against f, for Bias^2
const IG = { ox: 0.6, oy: -3.75, sx: 0.27, sy: 0.19 };
const IP = (x, y) => [IG.ox + x * IG.sx, IG.oy + y * IG.sy, 0];
async function insetFrame() {
  const o = keep([
    line(IP(-0.3, 0), IP(9.3, 0), C.grey, 1.5),
    line(IP(-0.3, 0), IP(-0.3, 9), C.grey, 1.5),
    tex('\\text{average fit } E[\\hat f] \\text{ and } f', [IP(4.5, 0)[0], -1.75, 0], { size: 18, color: '#cfcfcf' }),
    ...(await row(
      [
        '\\mathrm{Bias}^2',
        '=',
        '\\tfrac{1}{10}\\sum_i (',
        { t: 'E[\\hat f(x_i)]', c: C.gold },
        '-',
        { t: 'f(x_i)', c: C.yellow },
        ')^2',
      ],
      3.4,
      -2.45,
      { size: 18 },
    )),
  ]);
  await play(o.map((m) => fadeIn(m, 0.4)));
}
// degree d in the inset: the gold average fit, red gaps to f at the 10 x's, and the resulting Bias^2
async function insetBias(e, s) {
  await drop(S.inset || [], 0.2 * s);
  const g = polyfit(F, e.d);
  const fc = graph(fTrue, 0, 9, IP, C.yellow, 2);
  const gc = graph((x) => clamp(g(x), 0, 9), 0, 9, IP, C.gold, 2.5);
  const gaps = XS.map((x, i) => line(IP(x, F[i]), IP(x, g(x)), COL.bias, 2.5));
  const r = await row(
    [`\\text{degree } ${e.d}\\text{:}\\quad\\mathrm{Bias}^2`, '=', { t: f2(e.b2), k: 'b2', c: COL.bias }],
    3.4,
    -3.15,
    { size: 19 },
  );
  S.inset = keep([fc, gc, gaps, r]);
  await play(fadeIn(fc, 0.3 * s), create(gc, 0.5 * s));
  await play(gaps.map((m) => create(m, 0.4 * s)));
  await fillRow(r, {}, { last: ['b2'] });
  return r.byKey('b2');
}
function chartAxes() {
  const o = [
    line(CP(-0.7, 0), CP(DMAX + 0.6, 0), C.grey, 2),
    line(CP(-0.7, 0), CP(-0.7, 4.1), C.grey, 2),
    tex('\\text{degree } d', [CP(DMAX / 2, 0)[0], CG.oy - 0.55, 0], { size: 20, color: C.grey }),
  ];
  for (const d of EX.map((e) => e.d))
    o.push(tex(String(d), [CP(d, 0)[0], CG.oy - 0.28, 0], { size: 22, color: C.grey }));
  for (const e of [1, 2, 3, 4])
    o.push(
      tex(String(e), [CP(-0.7, e)[0] - 0.27, CP(0, e)[1], 0], { size: 22, color: C.grey }),
      line([CP(-0.7, e)[0] - 0.05, CP(0, e)[1], 0], [CP(-0.7, e)[0] + 0.05, CP(0, e)[1], 0], C.grey, 2),
    );
  return o;
}
async function tradeRow(e, slow) {
  const r = keep(
    await row(
      [
        { t: '1', k: 's2', c: COL.s2 },
        '+',
        { t: `\\tfrac{${e.d + 1}}{10}`, k: 'var', c: COL.var },
        '+',
        { t: f2(e.b2), k: 'b2', c: COL.bias },
        '=',
        { t: f2(e.test), k: 'test' },
      ],
      TT.test,
      TR(e.d),
      { size: 21 },
    ),
  );
  const dl = keep(tex(String(e.d), [TT.d, TR(e.d), 0], { size: 21, color: C.grey }));
  const s = slow ? 1 : 0.35;
  await play(
    fadeIn(dl, 0.3 * s),
    r.slice(0, 3).map((m) => fadeIn(m, 0.4 * s)),
  );
  const b2 = await insetBias(e, s);
  await fillRow(Object.assign(r.slice(3), { byKey: r.byKey }), { b2 }, { s: 0.7 * s, last: ['test'] });
  // the bar: sigma^2, Var and Bias^2 stacked, each as tall as its number
  let y = 0;
  for (const [v, col] of [
    [1, COL.s2],
    [e.var, COL.var],
    [e.b2, COL.bias],
  ]) {
    const b = keep(rect(CP(e.d, 0)[0], CP(0, y + v / 2)[1], CG.bw, v * CG.sy, col, 0.8));
    await play(grow(b, [0, -1, 0], 0.4 * s));
    y += v;
  }
  // up and to the right of the bar top, clear of the test-error line drawn later
  const lab = keep(tex(f2(e.test), [CP(e.d, 0)[0] + 0.2, CP(0, e.test)[1] + 0.24, 0], { size: 17 }));
  await fly([[r.byKey('test'), lab]], 0.6 * s);
  S.tr[e.d] = r;
}
const tradeoff = [
  {
    fresh: true,
    cap: 'Suppose we fit polynomials of every degree $d$ from 0 to 8. The numbers are exact expectations over all datasets.',
    sub: 'Averaged over the $x$’s, least squares has $\\mathrm{Var} = \\sigma^2 (d+1)/n$, so each extra coefficient adds $1/10$.',
    run: async () => {
      resetState();
      S.tr = [];
      const o = keep([
        ...chartAxes(),
        ptitle('\\text{Error by degree, averaged over } x', CP(DMAX / 2, 0)[0], 3.45),
        tex('d', [TT.d, 3.2, 0], { size: 21, color: C.grey }),
      ]);
      const h = keep(
        await row(
          [
            { t: '\\sigma^2', c: COL.s2 },
            '+',
            { t: '\\mathrm{Var}', c: COL.var },
            '+',
            { t: '\\mathrm{Bias}^2', c: COL.bias },
            '=',
            '\\text{test}',
          ],
          TT.test,
          3.2,
          { size: 21 },
        ),
      );
      // legend: the names the course notes use
      const leg = [];
      for (const [k, [sym, name, col]] of [
        ['\\sigma^2', '\\text{observation variance (irreducible error)}', COL.s2],
        ['\\mathrm{Var}', '\\text{model variance}', COL.var],
        ['\\mathrm{Bias}^2', '(\\text{model bias})^2', COL.bias],
      ].entries())
        leg.push(
          ...keep(
            await row(
              [
                { t: `${sym}\\text{:}`, c: col },
                { t: name, c: col },
              ],
              -6.4,
              2.95 - k * 0.42,
              { size: 22 },
            ),
          ),
        );
      await play(
        o.map((m) => fadeIn(m, 0.4)),
        h.map((m) => fadeIn(m, 0.4)),
        leg.map((m) => fadeIn(m, 0.4)),
      );
      await insetFrame();
    },
  },
  {
    sub: 'Bias² comes from the plot below the table. For least squares, the average fit $E[\\hat f]$ is the fit to $f$ itself, and Bias² is the average of its squared gaps from $f$ (red) at the 10 $x$’s.',
    cap: 'Each bar stacks the observation variance, the model variance and the squared model bias, so its height is the test error (model risk). Degrees 0 and 1 have large model bias because they cannot follow $f$. At degree 2 the model bias is already smaller than the model variance.',
    run: async () => {
      for (const e of EX.slice(0, 3)) await tradeRow(e, e.d < 2);
    },
  },
  {
    cap: 'From degree 3 on, the model bias is close to 0 and the model variance keeps growing.',
    run: async () => {
      for (const e of EX.slice(3)) await tradeRow(e, false);
    },
  },
  {
    cap: 'The test error is U-shaped.',
    run: async () => {
      const ls = [];
      for (let d = 1; d <= DMAX; d++) ls.push(line(CP(d - 1, EX[d - 1].test), CP(d, EX[d].test), C.white, 3));
      const ds = EX.map((e) => dot(CP(e.d, e.test), C.white, 0.07));
      keep(ls, ds);
      await play(
        ls.map((m) => create(m, 0.8)),
        ds.map((m) => fadeIn(m, 0.8)),
      );
    },
  },
  {
    cap: 'The training error (green) is measured on the data the model was fit to. It keeps falling as the degree increases.',
    sub: 'For least squares, the expected training error averaged over the $x$’s is $\\sigma^2 - \\mathrm{Var} + \\mathrm{Bias}^2$. Fitting the noise makes the training error smaller than the test error.',
    run: async () => {
      const h = keep(
        await row(
          [
            { t: '\\sigma^2', c: COL.s2 },
            '-',
            { t: '\\mathrm{Var}', c: COL.var },
            '+',
            { t: '\\mathrm{Bias}^2', c: COL.bias },
            '=',
            { t: '\\text{train}', c: C.green },
          ],
          TT.train,
          3.2,
          { size: 21 },
        ),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      let prev = null;
      for (const e of EX) {
        const slow = e.d < 2 && !FAST;
        const tr = S.tr[e.d];
        const r = keep(
          await row(
            [
              { t: '1', k: 's2', c: COL.s2 },
              '-',
              { t: `\\tfrac{${e.d + 1}}{10}`, k: 'var', c: COL.var },
              '+',
              { t: f2(e.b2), k: 'b2', c: COL.bias },
              '=',
              { t: f2(e.train), k: 'train', c: C.green },
            ],
            TT.train,
            TR(e.d),
            { size: 21 },
          ),
        );
        await fillRow(
          r,
          { s2: tr.byKey('s2'), var: tr.byKey('var'), b2: tr.byKey('b2') },
          { s: slow ? 0.7 : 0.25, last: ['train'] },
        );
        const d = keep(dot(CP(e.d, e.train), C.green, 0.07));
        const l = prev && keep(line(CP(e.d - 1, prev), CP(e.d, e.train), C.green, 3));
        await play(fadeIn(d, slow ? 0.4 : 0.15), l ? create(l, slow ? 0.4 : 0.15) : null);
        prev = e.train;
      }
    },
  },
  {
    cap: `Low degrees underfit, and the model bias dominates. High degrees overfit, and the model variance dominates. The best degree here is $d = ${BEST}$.`,
    sub: 'Training error alone would always pick the most flexible model, so we evaluate models on new data.',
    run: async () => {
      const top = CP(0, EX[0].test)[1] + 0.75;
      const u = keep(tex('\\text{underfitting}', [CP(0.5, 0)[0], top, 0], { size: 21, color: COL.bias }));
      const o = keep(tex('\\text{overfitting}', [CP(7, 0)[0], top, 0], { size: 21, color: COL.var }));
      const bp = CP(BEST, EX[BEST].test);
      const ar = keep(arrow([bp[0], bp[1] + 1.35, 0], [bp[0], bp[1] + 0.4, 0], C.yellow, 4));
      const bl = keep(tex(`\\text{best: } d = ${BEST}`, [bp[0], bp[1] + 1.6, 0], { size: 21, color: C.yellow }));
      await play(fadeIn(u, 0.5), fadeIn(o, 0.5));
      await play(create(ar, 0.5), fadeIn(bl, 0.5));
      await play(S.tr[BEST].map((m) => indicate(m, C.yellow)));
    },
  },
];

// ════════════════════════════ Playground: degree ════════════════════════════
const slider = (id, label, min, max, step, val) =>
  `<label>${label} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="val" id="${id}-v"></span></label>`;
function pgRedraw() {
  const p = S.pg,
    st = atX0(p.d, p.D);
  const E = r2(st.E),
    b = r2(E - F0),
    vr = r2(st.var),
    b2 = r2(b * b);
  const o = [];
  st.fits.forEach((g) => o.push(clippedCurve(g, GHOST, 2)));
  o.push(curve(fTrue, C.yellow, 2.5));
  st.v.forEach((v, k) => o.push(inPlot(v) && dot(PP(X0, v), C.blue, 0.06), dot(nlDot(st, k), C.blue, 0.07)));
  const lo = Math.min(...st.v),
    hi = Math.max(...st.v);
  o.push(rect(NX + 0.06, (NL(lo)[1] + NL(hi)[1]) / 2, 0.62, NL(hi)[1] - NL(lo)[1] + 0.1, COL.var, 0.22));
  o.push(line(NL(F0, -0.3), NL(F0, 0.3), C.yellow, 4), line(NL(st.E, -0.3), NL(st.E, 0.3), C.gold, 4));
  o.push(arrow(NL(st.E, -0.18), NL(F0, -0.18), COL.bias, 4));
  dynSet(o);
  const L = 0.35,
    sz = 16;
  hud([
    {
      x: L,
      y: 3.2,
      size: sz,
      html: `the 10 predictions at $x_0 = 8$: ${hc(C.blue, st.v.map(f1).join(', '))}`,
    },
    {
      x: L,
      y: 2.4,
      size: sz,
      html: `$E[\\hat f(x_0)] = \\frac{1}{10}\\sum_k \\hat f_k(x_0) =$ ${hc(C.gold, f2(E))}`,
    },
    {
      x: L,
      y: 1.6,
      size: sz,
      html: `$\\mathrm{Bias} = E[\\hat f(x_0)] - f(x_0) =$ ${hc(C.gold, f2(E))} $-$ ${hc(C.yellow, f2(F0))} $=$ ${hc(COL.bias, f2(b))}`,
    },
    {
      x: L,
      y: 0.95,
      size: sz,
      html: `$\\mathrm{Bias}^2 =$ ${hc(COL.bias, `(${f2(b)})<sup>2</sup>`)} $=$ ${hc(COL.bias, f2(b2))}`,
    },
    {
      x: L,
      y: 0.15,
      size: sz,
      html: `$\\mathrm{Var} = \\frac{1}{10}\\sum_k (\\hat f_k(x_0) -$ ${hc(C.gold, f2(E))}$)^2 =$ ${hc(COL.var, f2(vr))}`,
    },
    {
      x: L,
      y: -0.75,
      size: sz,
      html: `$E[(Y - \\hat Y)^2] = \\sigma^2 + \\mathrm{Var} + \\mathrm{Bias}^2 =$ ${hc(COL.s2, '1')} $+$ ${hc(COL.var, f2(vr))} $+$ ${hc(COL.bias, f2(b2))} $=$ <b>${f2(1 + vr + b2)}</b>`,
    },
    {
      x: L,
      y: -1.6,
      size: 13,
      html: [
        hc(C.yellow, 'yellow: $f$'),
        hc(C.gold, 'gold: average prediction'),
        hc(COL.bias, 'red: model bias'),
        hc(COL.var, 'purple: spread (model variance)'),
      ].join(' &nbsp; '),
    },
  ]);
  const e = $('g-d-v');
  if (e) e.textContent = String(p.d);
}
const PG_D = {
  id: 'pg-degree',
  name: 'Model complexity',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Suppose we fit a polynomial of the chosen degree to each of 10 datasets. Resample draws 10 new datasets from the same process.',
      controls: `<div class="ctl">${slider('g-d', 'degree', 0, DMAX, 1, LOW)}<button id="g-re">Resample</button></div>`,
      run: async () => {
        resetState();
        PG = { ox: -6.3, oy: -3.0, sx: 0.55, sy: 0.6 };
        NX = -0.6;
        scene.add(
          ...plotAxes(),
          ...numberLine(),
          ...x0Marker(),
          ptitle('\\text{10 fits, one per dataset}', PP(4.5, 0)[0], 3.45),
        );
        S.pg = { d: LOW, n: 0, D: DS };
        S.redraw = pgRedraw;
      },
      bind: () => {
        $('g-d').oninput = (e) => {
          S.pg.d = +e.target.value;
          pgRedraw();
        };
        $('g-re').onclick = () => {
          S.pg.n += 1;
          S.pg.D = datasets(SEED + S.pg.n);
          pgRedraw();
        };
      },
    },
  ],
};

const SECTIONS = [
  { id: 'dgp', name: 'Data-generating process', group: 'Step by step', steps: dgp },
  { id: 'fits', name: 'Model bias & variance', group: 'Step by step', steps: fits },
  { id: 'decomp', name: 'Error decomposition', group: 'Step by step', steps: decomp },
  { id: 'tradeoff', name: 'Bias-variance tradeoff', group: 'Step by step', steps: tradeoff },
  PG_D,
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
  $('ctl').innerHTML = s.controls || '';
  for (const id of ['cap', 'sub']) renderMathInElement($(id), KOPTS);
  $('prev').disabled = cur <= 0;
  $('next').disabled = cur >= steps.length - 1;
  $('prev').style.visibility =
    $('next').style.visibility =
    $('replay').style.visibility =
      steps.length > 1 ? '' : 'hidden';
  const dotB = (k) =>
    `<button data-k="${k}" class="${k === cur ? 'on' : k < cur ? 'done' : ''}" title="step ${k + 1}"></button>`;
  $('dots').innerHTML = steps.length > 1 ? steps.map((_, k) => dotB(k)).join('') : '';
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
