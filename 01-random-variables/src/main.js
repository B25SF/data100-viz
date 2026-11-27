import {
  Scene,
  Dot,
  MathTex,
  Line,
  DashedLine,
  Polygon,
  FunctionGraph,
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
const f2 = (x) => x.toFixed(2);
// row pieces for "(a + b + ...)" with every term in color c
const sumOf = (ts, c) => ['(', ...ts.flatMap((t, i) => (i ? ['+', { t: String(t), c }] : [{ t: String(t), c }])), ')'];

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
const grow = (m, edge = [-1, 0, 0], s = 0.6) => (FAST ? { __add: m } : new GrowFromEdge(m, { edge, duration: T(s) }));
const indicate = (m, c = C.yellow) => (FAST ? null : new Indicate(m, { duration: T(0.6), color: c }));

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
const dline = (a, b, color = C.grey, w = 2, dash = 0.12) =>
  new DashedLine({ start: a, end: b, color, strokeWidth: w, dashLength: dash });
// a small triangle pointing up at (x, y): the balance point of a histogram
const fulcrum = (x, y, color = C.green) =>
  new Polygon({
    vertices: [
      [x, y, 0],
      [x - 0.14, y - 0.3, 0],
      [x + 0.14, y - 0.3, 0],
    ],
    color,
    fillOpacity: 0.9,
    strokeWidth: 0,
  });
// rectangle with corners (x0, y0) and (x1, y1)
const box = (x0, y0, x1, y1, color, op = 0.3) =>
  rect((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), color, op, 2);
function graph(fn, a, b, P, color = C.blue, w = 3, n = 120) {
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

// ════════════════════════════ plots ════════════════════════════
// short title above a plot, so it is always clear what is being plotted
const ptitle = (t, x, y) => tex(t, [x, y, 0], { size: 21, color: '#cfcfcf' });

// ════════════════════════════ shared layout constants ════════════════════════════
const RX = 0.55; // left edge of the right-hand panel

const $ = (id) => document.getElementById(id);

// ════════════════════════════ Random variables ════════════════════════════
const STU = [
  ['Ann', 1],
  ['Ben', 1],
  ['Cal', 0],
  ['Dee', 1],
  ['Eli', 0],
]; // 1 = data science major
const GROUPS = [];
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) GROUPS.push([a, b, c]);
const YOF = (g) => g.reduce((s, i) => s + STU[i][1], 0);
const ZOF = (g) => (g.includes(0) ? 1 : 0);
const NAMECOL = (i) => (STU[i][1] ? C.blue : C.grey);
const GX = { name: -6.5, y: -2.75, p: -1.75, z: -0.75 },
  GY = (i) => 2.95 - i * 0.6;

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
      const outs = [
        ['\\text{heads}', 1.4],
        ['\\text{tails}', -0.6],
      ].map(([t, y]) => ({ box: rect(-5.2, y, 1.9, 0.75, C.white, 0, 2), lab: tex(t, [-5.2, y, 0], { size: 26 }) }));
      const vals = [
        ['1', 1.4],
        ['0', -0.6],
      ].map(([t, y]) => ({
        box: rect(-1.8, y, 0.9, 0.75, C.yellow, 0, 2),
        lab: tex(t, [-1.8, y, 0], { size: 28, color: C.yellow }),
      }));
      keep(
        ttl,
        outs.map((o) => [o.box, o.lab]),
        vals.map((o) => [o.box, o.lab]),
      );
      await play(
        ttl.map((m) => fadeIn(m, 0.4)),
        outs.map((o) => [create(o.box, 0.5), fadeIn(o.lab, 0.5)]),
      );
      S.coin = { outs, vals };
      const rows = [];
      for (let k = 0; k < 2; k++) {
        const arr = keep(
          line([-4.2, outs[k].box.getCenter()[1], 0], [-2.3, vals[k].box.getCenter()[1], 0], C.yellow, 2.5),
        );
        const tip = keep(dot([-2.3, vals[k].box.getCenter()[1], 0], C.yellow, 0.06));
        await play(create(arr, 0.6), fadeIn(tip, 0.6), create(vals[k].box, 0.5), fadeIn(vals[k].lab, 0.5));
        const r = keep(
          await row(
            ['X(', { t: k ? '\\text{tails}' : '\\text{heads}' }, ')', '=', { t: k ? '0' : '1', k: 'v', c: C.yellow }],
            RX,
            2.3 - k * 0.75,
            { size: 30 },
          ),
        );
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
      const pl = keep(
        outs.map((o) =>
          tex('P = 1/2', [o.box.getCenter()[0], o.box.getCenter()[1] - 0.65, 0], { size: 20, color: C.teal }),
        ),
      );
      await play(pl.map((m) => fadeIn(m, 0.5)));
      const TX = [RX + 0.6, RX + 2.6];
      const hdr = keep([
        tex('x', [TX[0], 0.55, 0], { size: 26, color: C.grey }),
        tex('P(X = x)', [TX[1], 0.55, 0], { size: 26, color: C.grey }),
        line([RX, 0.2, 0], [RX + 3.6, 0.2, 0], C.grey, 1.5),
      ]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      const cells = [];
      for (const [k, v] of [
        [1, '0'],
        [0, '1'],
      ]) {
        const y = -0.25 - cells.length * 0.55;
        const xv = tex(v, [TX[0], y, 0], { size: 26, color: C.yellow }),
          pv = tex('1/2', [TX[1], y, 0], { size: 26, color: C.teal });
        keep(xv, pv);
        cells.push(pv);
        await fly(
          [
            [vals[k].lab, xv],
            [pl[k], pv],
          ],
          0.8,
        );
      }
      const sum = keep(
        await row(
          [{ t: '1/2', k: 'a', c: C.teal }, '+', { t: '1/2', k: 'b', c: C.teal }, '=', { t: '1', k: 'v' }],
          RX + 0.4,
          -1.55,
          { size: 26 },
        ),
      );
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
      S.stu = STU.map(([n], i) => {
        const x = RX + 0.6 + i * 1.22;
        return {
          box: rect(x, 3.0, 1.0, 0.6, NAMECOL(i), 0, 2),
          lab: tex(`\\text{${n}}`, [x, 3.0, 0], { size: 24, color: NAMECOL(i) }),
        };
      });
      keep(S.stu.map((o) => [o.box, o.lab]));
      await play(
        fadeIn(ttl, 0.4),
        S.stu.map((o) => [create(o.box, 0.6), fadeIn(o.lab, 0.6)]),
      );
      const leg = keep(tex('\\text{blue: data science major}', [RX + 3.04, 2.35, 0], { size: 19, color: C.blue }));
      await play(fadeIn(leg, 0.4));
    },
  },
  {
    cap: 'There are 10 possible groups of 3. For each group, $Y$ counts its blue names. That rule, from group to number, is the random variable $Y$.',
    run: async () => {
      const hdr = keep([
        tex('\\text{group of 3}', [GX.name + 1.3, 3.55, 0], { size: 22, color: C.grey }),
        tex('Y', [GX.y, 3.55, 0], { size: 24, color: C.yellow }),
      ]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.grows = [];
      for (let i = 0; i < GROUPS.length; i++) {
        const g = GROUPS[i],
          slow = i < 3;
        const pieces = [];
        g.forEach((s, j) => {
          if (j) pieces.push(',');
          pieces.push({ t: `\\text{${STU[s][0]}}`, k: 's' + j, c: NAMECOL(s) });
        });
        const r = keep(await row(pieces, GX.name, GY(i), { size: 22, gap: 0.12 }));
        const yv = keep(tex(String(YOF(g)), [GX.y, GY(i), 0], { size: 24, color: C.yellow }));
        if (slow && !FAST) {
          // the names come from the student list; the blue ones are counted
          await fly(
            g.map((s, j) => [S.stu[s].lab, r.byKey('s' + j)]),
            0.7,
            r.filter((m) => !m._key).map((m) => fadeIn(m, 0.5)),
          );
          await play(g.map((s, j) => (STU[s][1] ? indicate(r.byKey('s' + j), C.blue) : null)));
          await play(write(yv, 0.4));
        } else {
          await play(
            r.map((m) => fadeIn(m, 0.25)),
            fadeIn(yv, 0.25),
          );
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
      for (const o of S.grows) {
        o.pv = keep(tex('1/10', [GX.p, GY(S.grows.indexOf(o)), 0], { size: 22, color: C.teal }));
      }
      await play(S.grows.map((o) => fadeIn(o.pv, 0.5)));
      const hdr = keep([tex('\\text{Distribution of } Y', [RX + 2.9, 1.75, 0], { size: 22, color: '#cfcfcf' })]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.ydist = {};
      for (const [k, y] of [1, 2, 3].entries()) {
        const idx = S.grows.filter((o) => YOF(o.g) === y);
        const n = idx.length;
        await play(idx.map((o) => [indicate(o.yv, C.yellow), indicate(o.pv, C.teal)]));
        const r = keep(
          await row(
            [
              `P(Y = ${y})`,
              '=',
              { t: String(n), k: 'n' },
              '\\times',
              { t: '1/10', k: 'p', c: C.teal },
              '=',
              { t: `${n}/10`, k: 'v', c: C.teal },
            ],
            RX + 0.3,
            1.1 - k * 0.6,
            { size: 26 },
          ),
        );
        await fillRow(r, { p: idx[0].pv }, { last: ['n', 'v'] });
        S.ydist[y] = r;
      }
      const sum = keep(
        await row(
          [
            { t: '3/10', k: 'a', c: C.teal },
            '+',
            { t: '6/10', k: 'b', c: C.teal },
            '+',
            { t: '1/10', k: 'c', c: C.teal },
            '=',
            { t: '1', k: 'v' },
          ],
          RX + 0.3,
          -0.75,
          { size: 26 },
        ),
      );
      await fillRow(
        sum,
        { a: S.ydist[1].byKey('v'), b: S.ydist[2].byKey('v'), c: S.ydist[3].byKey('v') },
        { last: ['v'] },
      );
      S.ysum = sum;
    },
  },
  {
    cap: 'We can draw the distribution as a histogram. Each bar’s area is a probability, so all the bars together have area 1.',
    run: async () => {
      // the per-group table on the left has done its job
      const x0 = RX + 0.6,
        y0 = -3.55,
        w = 5.2;
      await play(S.ysum.map((m) => fadeOut(m, 0.3)));
      S.ysum.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !S.ysum.includes(m));
      const ax = keep(histAxes([1, 2, 3], x0, y0, w));
      ax.push(keep(tex('y', [x0 + w + 0.3, y0, 0], { size: 22, color: C.grey })));
      await play(ax.map((m) => fadeIn(m, 0.4)));
      for (const [k, y] of [1, 2, 3].entries()) {
        const p = [0.3, 0.6, 0.1][k],
          cx = x0 + (k + 0.5) * (w / 3),
          h = p * BAR_H;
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
      await play(right.map((m) => fadeOut(m, 0.4)));
      right.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !right.includes(m));
      const hdr = keep(tex('\\text{Distribution of } Z', [RX + 2.9, 1.75, 0], { size: 22, color: '#cfcfcf' }));
      await play(fadeIn(hdr, 0.4));
      const zd = {};
      for (const [k, z] of [0, 1].entries()) {
        const idx = S.grows.filter((o) => ZOF(o.g) === z),
          n = idx.length;
        await play(idx.map((o) => [indicate(o.zv, C.pink), indicate(o.pv, C.teal)]));
        const r = keep(
          await row(
            [
              `P(Z = ${z})`,
              '=',
              { t: String(n), k: 'n' },
              '\\times',
              { t: '1/10', k: 'p', c: C.teal },
              '=',
              { t: `${n}/10`, k: 'v', c: C.teal },
            ],
            RX + 0.3,
            1.1 - k * 0.6,
            { size: 26 },
          ),
        );
        await fillRow(r, { p: idx[0].pv }, { last: ['n', 'v'] });
        zd[z] = r;
      }
      const x0 = RX + 1.2,
        y0 = -3.55,
        w = 4.0;
      const ax = keep(histAxes([0, 1], x0, y0, w));
      ax.push(keep(tex('z', [x0 + w + 0.3, y0, 0], { size: 22, color: C.grey })));
      await play(ax.map((m) => fadeIn(m, 0.4)));
      for (const [k, z] of [0, 1].entries()) {
        const p = [0.4, 0.6][k],
          cx = x0 + (k + 0.5) * (w / 2),
          h = p * BAR_H;
        const b = keep(rect(cx, y0 + h / 2, 1.2, h, C.pink, 0.7));
        const lb = keep(tex(`${Math.round(p * 10)}/10`, [cx, y0 + h + 0.3, 0], { size: 22, color: C.teal }));
        await play(grow(b, [0, -1, 0], 0.6));
        await fly([[zd[z].byKey('v'), lb]], 0.7);
      }
    },
  },
];

// A distribution drawn as bars on a number line: value vals[k] sits at X(k), a value v at at(v).
// Returns the pieces, so a step can show them in any order.
function distPlot(vals, probs, plabs, x0, y0, w, opt = {}) {
  const { scale = BAR_H, bw = 1.0, color = C.yellow, pcol = C.teal, psize = 20 } = opt;
  const u = w / vals.length,
    X = (k) => x0 + (k + 0.5) * u,
    top = (k) => y0 + probs[k] * scale;
  return {
    X,
    top,
    at: (v) => X(0) + (v - vals[0]) * u,
    axis: line([x0, y0, 0], [x0 + w, y0, 0], C.grey, 2),
    vlab: vals.map((v, k) => tex(String(v), [X(k), y0 - 0.3, 0], { size: 22, color: C.yellow })),
    bars: probs.map((q, k) => (q ? rect(X(k), y0 + (q * scale) / 2, bw, q * scale, color, 0.75) : null)),
    plab: plabs.map((t, k) => (t ? tex(t, [X(k), top(k) + 0.28, 0], { size: psize, color: pcol }) : null)),
  };
}
// from: optional sources that the probability labels fly in from (otherwise they fade in)
async function showDist(d, from) {
  keep(d.axis, d.vlab, d.bars, d.plab);
  await play(
    fadeIn(d.axis, 0.4),
    d.vlab.map((m) => fadeIn(m, 0.4)),
  );
  await play(d.bars.map((b) => b && grow(b, [0, -1, 0], 0.6)));
  if (from) await fly(d.plab.map((m, k) => [from[k], m]));
  else await play(d.plab.map((m) => m && fadeIn(m, 0.4)));
}

// ════════════════════════════ Expectation ════════════════════════════
const YP = ['3/10', '6/10', '1/10'];

const expectation = [
  {
    fresh: true,
    cap: 'Back to $Y$, the number of data science majors in a random group of 3. Here is its distribution from the first tab.',
    run: async () => {
      resetState();
      S.yd = distPlot([1, 2, 3], [0.3, 0.6, 0.1], YP, -6.4, -2.0, 5.4, { scale: 5, bw: 1.2 });
      const ttl = keep(ptitle('\\text{Distribution of } Y', -3.7, 2.9));
      await play(fadeIn(ttl, 0.4));
      await showDist(S.yd);
    },
  },
  {
    cap: 'The expectation $\\mathbb{E}[Y]$ is a weighted average of the values of $Y$, weighted by their probabilities. First multiply each value $y$ by its probability.',
    run: async () => {
      const f = keep(await row(['\\mathbb{E}[Y]', '=', '\\sum_y y \\cdot P(Y = y)'], RX, 2.9, { size: 30 }));
      await play(f.map((m) => fadeIn(m, 0.5)));
      const d = S.yd;
      S.terms = [];
      for (let k = 0; k < 3; k++) {
        const t = keep(
          await row(
            [
              { t: String(k + 1), k: 'y', c: C.yellow },
              '\\cdot',
              { t: YP[k], k: 'p', c: C.teal },
              '=',
              { t: ['0.3', '1.2', '0.3'][k], k: 'v' },
            ],
            d.X(k),
            d.top(k) + 0.75,
            { size: 22, align: 'center' },
          ),
        );
        await fillRow(t, { y: d.vlab[k], p: d.plab[k] }, { last: ['v'] });
        S.terms.push(t.byKey('v'));
      }
    },
  },
  {
    cap: 'Then add up the terms.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathbb{E}[Y]',
            '=',
            { t: '0.3', k: 'a' },
            '+',
            { t: '1.2', k: 'b' },
            '+',
            { t: '0.3', k: 'c' },
            '=',
            { t: '1.8', k: 'v', c: C.green },
          ],
          RX,
          1.9,
          { size: 30 },
        ),
      );
      await fillRow(r, { a: S.terms[0], b: S.terms[1], c: S.terms[2] }, { last: ['v'] });
      S.ey = r.byKey('v');
    },
  },
  {
    cap: 'Think of the bars as weights on a seesaw. The histogram balances at 1.8: the expectation is its balance point.',
    run: async () => {
      const x = S.yd.at(1.8);
      const f = keep(fulcrum(x, -2.02));
      await play(fadeIn(f, 0.5));
      const lb = keep(
        await row(['\\mathbb{E}[Y]', '=', { t: '1.8', k: 'v', c: C.green }], x, -2.75, { size: 24, align: 'center' }),
      );
      await fillRow(lb, { v: S.ey });
      S.eyLab = lb.byKey('v');
    },
  },
  {
    cap: '$\\mathbb{E}[Y]$ is a fixed number, not a random variable. It need not be a value $Y$ can take: $Y$ is always 1, 2 or 3, never 1.8.',
    sub: 'The same happens for the coin: $X$ is 0 or 1, but $\\mathbb{E}[X] = 1/2$.',
    run: async () => {
      await play(S.yd.vlab.map((m) => indicate(m, C.yellow)));
      await play(indicate(S.eyLab, C.green));
      const r = keep(
        await row(
          [
            '\\text{Coin: }',
            '\\mathbb{E}[X]',
            '=',
            { t: '1', c: C.yellow },
            '\\cdot',
            { t: '1/2', c: C.teal },
            '+',
            { t: '0', c: C.yellow },
            '\\cdot',
            { t: '1/2', c: C.teal },
            '=',
            { t: '1/2', k: 'v', c: C.green },
          ],
          RX,
          0.6,
          { size: 26 },
        ),
      );
      await fillRow(r, {}, { last: ['v'] });
    },
  },
];

// ════════════════════════════ Variance ════════════════════════════
const DIE = [1, 2, 3, 4, 5, 6];
const SQ = ['25/4', '9/4', '1/4', '1/4', '9/4', '25/4']; // (x - 3.5)^2

const variance = [
  {
    fresh: true,
    cap: 'Roll a fair die and let $X$ be the number that comes up. Each value from 1 to 6 has probability 1/6.',
    run: async () => {
      resetState();
      const d = (S.dd = distPlot(
        DIE,
        DIE.map(() => 1 / 6),
        DIE.map(() => '1/6'),
        -6.6,
        -3.0,
        6,
        { bw: 0.6 },
      ));
      const ttl = keep(ptitle('\\text{Fair die: } P(X = x)', -5.0, -1.45));
      await play(fadeIn(ttl, 0.4));
      await showDist(d);
      const r = keep(
        await row(
          [
            '\\mathbb{E}[X]',
            '=',
            ...sumOf(DIE, C.yellow),
            '\\cdot',
            { t: '1/6', k: 'p', c: C.teal },
            '=',
            { t: '21/6', k: 's', c: C.green },
            '=',
            { t: '7/2', k: 'f', c: C.green },
            '=',
            { t: '3.5', k: 'v', c: C.green },
          ],
          RX,
          3.35,
          { size: 26, maxW: 6.1 },
        ),
      );
      await fillRow(r, { p: d.plab[0] }, { last: ['s', 'f', 'v'] });
      S.e72 = r.byKey('f');
      const ml = keep(dline([d.at(3.5), -3.0, 0], [d.at(3.5), 2.9, 0], C.green, 2));
      S.mean = keep(tex('3.5', [d.at(3.5), -3.32, 0], { size: 20, color: C.green }));
      await play(create(ml, 0.5));
      await fly([[r.byKey('v'), S.mean]], 0.7);
    },
  },
  {
    cap: 'The variance measures how far $X$ lands from its expectation, on average: $\\mathrm{Var}(X) = \\mathbb{E}[(X - \\mathbb{E}[X])^2]$. First square each value’s distance from 3.5.',
    run: async () => {
      const h = keep(
        await row(['\\mathrm{Var}(X)', '=', '\\mathbb{E}[(X - \\mathbb{E}[X])^2]'], RX, 2.6, {
          size: 28,
          color: C.gold,
        }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      const sq = (S.sd = distPlot(DIE, [6.25, 2.25, 0.25, 0.25, 2.25, 6.25], SQ, -6.6, 0.35, 6, {
        scale: 0.36,
        bw: 0.6,
        color: C.gold,
        pcol: C.gold,
        psize: 18,
      }));
      const ttl = keep(ptitle('\\text{Squared deviation } (x - 3.5)^2', -3.6, 3.5));
      keep(sq.axis, sq.vlab);
      await play(
        fadeIn(ttl, 0.4),
        fadeIn(sq.axis, 0.4),
        sq.vlab.map((m) => fadeIn(m, 0.4)),
      );
      for (let k = 0; k < 6; k++) {
        const s = k < 2 ? 0.8 : 0.4;
        const r = keep(
          await row(
            [
              '(',
              { t: String(k + 1), k: 'x', c: C.yellow },
              '-',
              { t: '3.5', k: 'm', c: C.green },
              ')^2',
              '=',
              { t: SQ[k], k: 'v', c: C.gold },
            ],
            RX + (k % 2) * 3.1,
            1.95 - Math.floor(k / 2) * 0.5,
            { size: 22 },
          ),
        );
        await fillRow(r, { x: S.dd.vlab[k], m: S.mean }, { s, last: ['v'] });
        keep(sq.bars[k], sq.plab[k]);
        await play(grow(sq.bars[k], [0, -1, 0], s * 0.7));
        await fly([[r.byKey('v'), sq.plab[k]]], s);
      }
    },
  },
  {
    cap: 'The variance is the expectation of these squared deviations: weight each one by its probability 1/6 and add.',
    run: async () => {
      const pieces = ['\\mathrm{Var}(X)', '=', { t: '1/6', k: 'p', c: C.teal }, '\\cdot', '('];
      SQ.forEach((t, k) => pieces.push(...(k ? ['+'] : []), { t, k: 's' + k, c: C.gold }));
      pieces.push(')', '=', { t: '35/12', k: 'v', c: C.gold });
      const r = keep(await row(pieces, RX, 0.3, { size: 24, maxW: 6.0 }));
      const src = { p: S.dd.plab[0] };
      SQ.forEach((_, k) => (src['s' + k] = S.sd.plab[k]));
      await fillRow(r, src, { last: ['v'] });
      S.v1 = r.byKey('v');
    },
  },
  {
    cap: 'A shortcut gives the same answer: $\\mathrm{Var}(X) = \\mathbb{E}[X^2] - (\\mathbb{E}[X])^2$.',
    run: async () => {
      const h = keep(
        await row(['\\mathrm{Var}(X)', '=', '\\mathbb{E}[X^2] - (\\mathbb{E}[X])^2'], RX, -0.6, {
          size: 28,
          color: C.gold,
        }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      const e2 = keep(
        await row(
          [
            '\\mathbb{E}[X^2]',
            '=',
            ...sumOf(
              DIE.map((x) => `${x}^2`),
              C.yellow,
            ),
            '\\cdot',
            { t: '1/6', k: 'p', c: C.teal },
            '=',
            { t: '91/6', k: 'v', c: C.blue },
          ],
          RX,
          -1.35,
          { size: 24, maxW: 6.0 },
        ),
      );
      await fillRow(e2, { p: S.dd.plab[0] }, { last: ['v'] });
      // (E[X])^2 = (7/2)^2 = 49/4, then subtract
      const sq = keep(
        await row(
          [
            '(\\mathbb{E}[X])^2',
            '=',
            '(',
            { t: '7/2', k: 'b', c: C.green },
            ')^2',
            '=',
            { t: '49/4', k: 'v', c: C.green },
          ],
          RX,
          -2.05,
          { size: 24 },
        ),
      );
      await fillRow(sq, { b: S.e72 }, { last: ['v'] });
      const v = keep(
        await row(
          [
            '\\mathrm{Var}(X)',
            '=',
            { t: '91/6', k: 'a', c: C.blue },
            '-',
            { t: '49/4', k: 'b', c: C.green },
            '=',
            { t: '35/12', k: 'v', c: C.gold },
          ],
          RX,
          -2.75,
          { size: 24 },
        ),
      );
      await fillRow(v, { a: e2.byKey('v'), b: sq.byKey('v') }, { last: ['v'] });
      S.v2 = v.byKey('v');
    },
  },
  {
    cap: 'Both routes give $\\mathrm{Var}(X) = 35/12$. The standard deviation $\\mathrm{SD}(X)$ is its square root, in the same units as $X$.',
    run: async () => {
      await play(indicate(S.v1, C.gold), indicate(S.v2, C.gold));
      const r = keep(
        await row(
          [
            '\\mathrm{SD}(X)',
            '=',
            '\\sqrt{\\mathrm{Var}(X)}',
            '=',
            '(',
            { t: '35/12', k: 'a', c: C.gold },
            ')^{1/2}',
            '\\approx',
            { t: '1.71', k: 'v', c: C.pink },
          ],
          RX,
          -3.45,
          { size: 24 },
        ),
      );
      await fillRow(r, { a: S.v2 }, { last: ['v'] });
    },
  },
];

// ════════════════════════════ Sums ════════════════════════════
const S2 = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const sums = [
  {
    fresh: true,
    cap: 'Scaling $X$ by $a$ and shifting it by $b$ does the same to its expectation. The variance ignores the shift and scales by $a^2$.',
    sub: 'A shift moves the whole distribution without changing its spread. Scaling by $a$ multiplies every deviation by $a$, so every squared deviation by $a^2$.',
    run: async () => {
      resetState();
      const a = { t: 'a', c: C.gold },
        b = { t: 'b', c: C.teal };
      const r1 = keep(
        await row(['\\mathbb{E}[', a, 'X', '+', b, ']', '=', a, '\\mathbb{E}[X]', '+', b], -6.6, 3.3, { size: 30 }),
      );
      await fillRow(r1);
      const r2 = keep(
        await row(
          ['\\mathrm{Var}(', a, 'X', '+', b, ')', '=', { t: 'a^2', c: C.gold }, '\\mathrm{Var}(X)'],
          -6.6,
          2.65,
          {
            size: 30,
          },
        ),
      );
      await fillRow(r2);
    },
  },
  {
    cap: 'Now roll two fair dice, $X_1$ and $X_2$. They are i.i.d.: independent, each with the same distribution as one die. Compare doubling one die, $2X_1$, with adding two dice, $X_1 + X_2$.',
    sub: 'Both have expectation 7.',
    run: async () => {
      const g = (S.g = keep(
        await row(
          [
            '\\mathbb{E}[X_i]',
            '=',
            { t: '3.5', k: 'e', c: C.green },
            '\\quad\\text{and}\\quad',
            '\\mathrm{Var}(X_i)',
            '=',
            { t: '35/12', k: 'v', c: C.gold },
          ],
          0,
          1.9,
          { size: 26, align: 'center' },
        ),
      ));
      await fillRow(g);
      const L = keep(
        await row(
          [
            '\\mathbb{E}[2X_1]',
            '=',
            { t: '2', c: C.gold },
            '\\cdot',
            '\\mathbb{E}[X_1]',
            '=',
            { t: '2', c: C.gold },
            '\\cdot',
            { t: '3.5', k: 'e', c: C.green },
            '=',
            { t: '7', k: 'v', c: C.green },
          ],
          -6.6,
          1.2,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(L, { e: g.byKey('e') }, { last: ['v'] });
      const R = keep(
        await row(
          [
            '\\mathbb{E}[X_1 + X_2]',
            '=',
            '\\mathbb{E}[X_1] + \\mathbb{E}[X_2]',
            '=',
            { t: '3.5', k: 'a', c: C.green },
            '+',
            { t: '3.5', k: 'b', c: C.green },
            '=',
            { t: '7', k: 'v', c: C.green },
          ],
          0.4,
          1.2,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(R, { a: g.byKey('e'), b: g.byKey('e') }, { last: ['v'] });
    },
  },
  {
    cap: 'The variances differ. Doubling scales the variance by $2^2 = 4$. For two independent dice, the variances simply add.',
    sub: 'In general $\\mathrm{Var}(X_1 + X_2) = \\mathrm{Var}(X_1) + \\mathrm{Var}(X_2) + 2\\,\\mathrm{Cov}(X_1, X_2)$, and the covariance of independent variables is 0.',
    run: async () => {
      const v = S.g.byKey('v');
      const L = keep(
        await row(
          [
            '\\mathrm{Var}(2X_1)',
            '=',
            { t: '2^2', c: C.gold },
            '\\cdot',
            '\\mathrm{Var}(X_1)',
            '=',
            { t: '4', c: C.gold },
            '\\cdot',
            { t: '35/12', k: 'a', c: C.gold },
            '=',
            { t: '35/3', k: 'v', c: C.gold },
          ],
          -6.6,
          0.5,
          { size: 24, maxW: 6.4 },
        ),
      );
      await fillRow(L, { a: v }, { last: ['v'] });
      const R = keep(
        await row(
          [
            '\\mathrm{Var}(X_1 + X_2)',
            '=',
            '\\mathrm{Var}(X_1) + \\mathrm{Var}(X_2)',
            '=',
            { t: '35/12', k: 'a', c: C.gold },
            '+',
            { t: '35/12', k: 'b', c: C.gold },
            '=',
            { t: '35/6', k: 'v', c: C.gold },
          ],
          0.4,
          0.5,
          { size: 24, maxW: 6.1 },
        ),
      );
      await fillRow(R, { a: v, b: v }, { last: ['v'] });
    },
  },
  {
    cap: 'The exact distributions. $2X_1$ puts probability 1/6 on six far-apart values. $X_1 + X_2$ piles up near 7, because a high roll on one die is often balanced by a low roll on the other.',
    sub: 'Both balance at 7, but $X_1 + X_2$ has half the variance.',
    run: async () => {
      const cnt = (s) => 6 - Math.abs(s - 7); // pairs (x1, x2) with x1 + x2 = s
      const dL = distPlot(
        S2,
        S2.map((s) => (s % 2 ? 0 : 1 / 6)),
        S2.map((s) => (s % 2 ? null : '1/6')),
        -6.6,
        -3.25,
        6,
        { scale: 12, bw: 0.4, psize: 16 },
      );
      const dR = distPlot(
        S2,
        S2.map((s) => cnt(s) / 36),
        S2.map((s) => `${cnt(s)}/36`),
        0.4,
        -3.25,
        6,
        { scale: 12, bw: 0.4, psize: 15 },
      );
      const ttl = keep([
        ptitle('P(2X_1 = s) = 1/6 \\text{ for } s = 2, 4, \\ldots, 12', -3.6, -0.5),
        ptitle('P(X_1 + X_2 = s) = (6 - |s - 7|)/36', 3.4, -0.5),
      ]);
      await play(ttl.map((m) => fadeIn(m, 0.4)));
      await showDist(dL);
      await showDist(dR);
      // white, so the line shows over the yellow bar at 7
      const ml = keep([dL, dR].map((d) => dline([d.at(7), -3.25, 0], [d.at(7), -1.3, 0], C.white, 2.5)));
      await play(ml.map((m) => create(m, 0.5)));
    },
  },
];

// ════════════════════════════ Bernoulli & Binomial ════════════════════════════
const binomial = [
  {
    fresh: true,
    cap: 'A Bernoulli random variable is 1 with probability $p$ and 0 otherwise: $X \\sim \\mathrm{Bernoulli}(p)$. For example, $Z$ from the first tab (is Ann in the group?) has $p = 0.6$.',
    run: async () => {
      resetState();
      S.bd = distPlot([0, 1], [0.4, 0.6], ['0.4', '0.6'], -6.4, 0.3, 4.0, { bw: 1.2, color: C.pink });
      const ttl = keep(ptitle('X \\sim \\mathrm{Bernoulli}(p)', -4.4, 3.55));
      await play(fadeIn(ttl, 0.4));
      const p1 = keep(
        await row(['P(X = 1)', '=', 'p', '=', { t: '0.6', k: 'v', c: C.teal }], -1.4, 3.45, { size: 24 }),
      );
      await fillRow(p1);
      const p0 = keep(
        await row(
          [
            'P(X = 0)',
            '=',
            '1 - p',
            '=',
            '1',
            '-',
            { t: '0.6', k: 'a', c: C.teal },
            '=',
            { t: '0.4', k: 'v', c: C.teal },
          ],
          2.0,
          3.45,
          { size: 24 },
        ),
      );
      await fillRow(p0, { a: p1.byKey('v') }, { last: ['v'] });
      await showDist(S.bd, [p0.byKey('v'), p1.byKey('v')]);
    },
  },
  {
    cap: 'Its expectation is just $p$.',
    run: async () => {
      const d = S.bd;
      const r = keep(
        await row(
          [
            '\\mathbb{E}[X]',
            '=',
            { t: '0', k: 'x0', c: C.yellow },
            '\\cdot',
            { t: '0.4', k: 'p0', c: C.teal },
            '+',
            { t: '1', k: 'x1', c: C.yellow },
            '\\cdot',
            { t: '0.6', k: 'p1', c: C.teal },
            '=',
            { t: '0.6', k: 'v', c: C.green },
            '=',
            { t: 'p', k: 'g', c: C.green },
          ],
          -1.4,
          2.6,
          { size: 26 },
        ),
      );
      await fillRow(r, { x0: d.vlab[0], p0: d.plab[0], x1: d.vlab[1], p1: d.plab[1] }, { last: ['v', 'g'] });
      S.bE = r.byKey('v');
    },
  },
  {
    cap: 'Since $0^2 = 0$ and $1^2 = 1$, $X^2 = X$, so $\\mathbb{E}[X^2] = p$ too. The shortcut then gives $\\mathrm{Var}(X) = p - p^2 = p(1-p)$.',
    run: async () => {
      const d = S.bd;
      const r = keep(
        await row(
          [
            '\\mathbb{E}[X^2]',
            '=',
            { t: '0^2', c: C.yellow },
            '\\cdot',
            { t: '0.4', k: 'p0', c: C.teal },
            '+',
            { t: '1^2', c: C.yellow },
            '\\cdot',
            { t: '0.6', k: 'p1', c: C.teal },
            '=',
            { t: '0.6', k: 'v' },
          ],
          -1.4,
          1.85,
          { size: 26 },
        ),
      );
      await fillRow(r, { p0: d.plab[0], p1: d.plab[1] }, { last: ['v'] });
      const v = keep(
        await row(
          [
            '\\mathrm{Var}(X)',
            '=',
            '\\mathbb{E}[X^2] - (\\mathbb{E}[X])^2',
            '=',
            { t: '0.6', k: 'a' },
            '-',
            { t: '0.6', k: 'b', c: C.green },
            '\\cdot',
            { t: '0.6', k: 'c', c: C.green },
            '=',
            { t: '0.24', k: 'v', c: C.gold },
            '=',
            { t: 'p(1-p)', k: 'g', c: C.gold },
          ],
          -1.4,
          1.1,
          { size: 26, maxW: 8.2 },
        ),
      );
      await fillRow(v, { a: r.byKey('v'), b: S.bE, c: S.bE }, { last: ['v', 'g'] });
      S.bV = v.byKey('v');
    },
  },
  {
    cap: 'Now pick a student 3 times, with replacement. Let $X_i = 1$ if pick $i$ is a data science major: 3 of the 5 students are, so each $X_i \\sim \\mathrm{Bernoulli}(0.6)$. The picks are independent.',
    sub: 'Their sum $Y$ counts the data science majors: $Y \\sim \\mathrm{Binomial}(n, p)$ with $n = 3$, $p = 0.6$. (The first tab’s $Y$ picked without replacement, so its picks were not independent, and it is not binomial.)',
    run: async () => {
      const r = keep(
        await row(
          [
            'X_1, X_2, X_3 \\sim \\mathrm{Bernoulli}(0.6) \\text{, independent}',
            '\\Rightarrow',
            'Y = X_1 + X_2 + X_3 \\sim \\mathrm{Binomial}(3, 0.6)',
          ],
          -6.6,
          -0.5,
          { size: 26, maxW: 13.2 },
        ),
      );
      await fillRow(r);
    },
  },
  {
    cap: 'By linearity, the expectation of a sum is the sum of the expectations: $\\mathbb{E}[Y] = n p$.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathbb{E}[Y]',
            '=',
            '\\mathbb{E}[X_1] + \\mathbb{E}[X_2] + \\mathbb{E}[X_3]',
            '=',
            { t: '0.6', k: 'a', c: C.green },
            '+',
            { t: '0.6', k: 'b', c: C.green },
            '+',
            { t: '0.6', k: 'c', c: C.green },
            '=',
            { t: '1.8', k: 'v', c: C.green },
            '=',
            { t: 'n p', k: 'g', c: C.green },
          ],
          -6.6,
          -1.4,
          { size: 26, maxW: 13.2 },
        ),
      );
      await fillRow(r, { a: S.bE, b: S.bE, c: S.bE }, { last: ['v', 'g'] });
    },
  },
  {
    cap: 'Because the $X_i$ are independent, their variances add too: $\\mathrm{Var}(Y) = n p(1-p)$.',
    sub: 'Check: $n p = 3 \\cdot 0.6 = 1.8$ and $n p(1-p) = 3 \\cdot 0.6 \\cdot 0.4 = 0.72$.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathrm{Var}(Y)',
            '=',
            '\\mathrm{Var}(X_1) + \\mathrm{Var}(X_2) + \\mathrm{Var}(X_3)',
            '=',
            { t: '0.24', k: 'a', c: C.gold },
            '+',
            { t: '0.24', k: 'b', c: C.gold },
            '+',
            { t: '0.24', k: 'c', c: C.gold },
            '=',
            { t: '0.72', k: 'v', c: C.gold },
            '=',
            { t: 'n p(1-p)', k: 'g', c: C.gold },
          ],
          -6.6,
          -2.3,
          { size: 26, maxW: 13.2 },
        ),
      );
      await fillRow(r, { a: S.bV, b: S.bV, c: S.bV }, { last: ['v', 'g'] });
    },
  },
];

// ════════════════════════════ Covariance ════════════════════════════
const PC = (x, y) => [-6.0 + x * 1.15, -3.2 + y * 1.15, 0];
const CPTS = [
  [1, 1, '2.25'],
  [2, 3, '-0.25'],
  [3, 2, '-0.25'],
  [4, 4, '2.25'],
]; // x, y, (x - 2.5)(y - 2.5)
const P2 = (x, y) => [-4.0 + x * 1.8, -2.6 + y * 2.4, 0];
const CPTS2 = [
  [-1, 1, '-1/3'],
  [0, 0, '0'],
  [1, 1, '1/3'],
]; // x, y = x^2, (x - 0)(y - 2/3)
// the rectangle from the means (mx, my) to a point, green if the product is positive, red if negative
const covBox = (P, mx, my, x, y) =>
  box(P(mx, my)[0], P(mx, my)[1], P(x, y)[0], P(x, y)[1], (x - mx) * (y - my) > 0 ? C.green : C.red);

const covariance = [
  {
    fresh: true,
    cap: 'Two random variables at once. The pair $(X, Y)$ is one of these 4 points, each with probability 1/4.',
    run: async () => {
      resetState();
      const ax = keep([
        line(PC(0, 0), PC(4.7, 0), C.grey, 2),
        line(PC(0, 0), PC(0, 4.7), C.grey, 2),
        ...[1, 2, 3, 4].map((t) => tex(String(t), [PC(t, 0)[0], PC(t, 0)[1] - 0.3, 0], { size: 20, color: C.yellow })),
        ...[1, 2, 3, 4].map((t) => tex(String(t), [PC(0, t)[0] - 0.3, PC(0, t)[1], 0], { size: 20, color: C.blue })),
        tex('x', [PC(4.7, 0)[0] + 0.25, PC(0, 0)[1], 0], { size: 22, color: C.grey }),
        tex('y', [PC(0, 0)[0], PC(0, 4.7)[1] + 0.25, 0], { size: 22, color: C.grey }),
        ptitle('(X, Y) \\text{: 4 pairs, probability } 1/4 \\text{ each}', -3.7, 2.95),
      ]);
      await play(ax.map((m) => fadeIn(m, 0.4)));
      const pts = keep(CPTS.map(([x, y]) => dot(PC(x, y), C.white, 0.1)));
      await play(pts.map((m) => fadeIn(m, 0.4)));
      const mean = (lhs, vals, c, y) =>
        row(
          [lhs, '=', { t: '1/4', c: C.teal }, '\\cdot', ...sumOf(vals, c), '=', { t: '2.5', k: 'v', c: C.green }],
          RX,
          y,
          { size: 24 },
        );
      const ex = keep(await mean('\\mathbb{E}[X]', [1, 2, 3, 4], C.yellow, 3.3));
      await fillRow(ex, {}, { last: ['v'] });
      const ey = keep(await mean('\\mathbb{E}[Y]', [1, 3, 2, 4], C.blue, 2.75));
      await fillRow(ey, {}, { last: ['v'] });
      const ml = keep([dline(PC(2.5, 0), PC(2.5, 4.6), C.green, 2), dline(PC(0, 2.5), PC(4.6, 2.5), C.green, 2)]);
      const mx = keep(tex('2.5', [PC(2.5, 0)[0], PC(0, 0)[1] - 0.3, 0], { size: 20, color: C.green }));
      const my = keep(tex('2.5', [PC(0, 0)[0] - 0.3, PC(0, 2.5)[1], 0], { size: 20, color: C.green }));
      await play(ml.map((m) => create(m, 0.5)));
      await fly([
        [ex.byKey('v'), mx],
        [ey.byKey('v'), my],
      ]);
    },
  },
  {
    cap: 'Covariance multiplies the two deviations from the means: $\\mathrm{Cov}(X, Y) = \\mathbb{E}[(X - \\mathbb{E}[X])(Y - \\mathbb{E}[Y])]$. Each product is the signed area of a rectangle from the means to the point.',
    sub: 'Green: both deviations have the same sign, so the product is positive. Red: opposite signs, negative.',
    run: async () => {
      const h = keep(
        await row(['\\mathrm{Cov}(X, Y)', '=', '\\mathbb{E}[(X - \\mathbb{E}[X])(Y - \\mathbb{E}[Y])]'], RX, 1.95, {
          size: 24,
          maxW: 6.3,
        }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      S.clab = [];
      for (const [i, [x, y, v]] of CPTS.entries()) {
        const col = v[0] === '-' ? C.red : C.green;
        const r = keep(
          await row(
            [
              '(',
              { t: String(x), c: C.yellow },
              '-',
              { t: '2.5', c: C.green },
              ')(',
              { t: String(y), c: C.blue },
              '-',
              { t: '2.5', c: C.green },
              ')',
              '=',
              { t: v, k: 'v', c: col },
            ],
            RX + (i % 2) * 3.15,
            1.35 - Math.floor(i / 2) * 0.55,
            { size: 20, maxW: 3.0 },
          ),
        );
        await fillRow(r, {}, { last: ['v'] });
        const bx = keep(covBox(PC, 2.5, 2.5, x, y));
        const big = Math.abs(x - 2.5) > 1;
        const at = big
          ? [(PC(x, y)[0] + PC(2.5, 2.5)[0]) / 2, (PC(x, y)[1] + PC(2.5, 2.5)[1]) / 2, 0]
          : [PC(x, y)[0] + (x < 2.5 ? -0.45 : 0.45), PC(x, y)[1] + (y > 2.5 ? 0.22 : -0.22), 0];
        const lb = keep(tex(v, at, { size: big ? 20 : 17, color: col }));
        await play(create(bx, 0.5));
        await fly([[r.byKey('v'), lb]], 0.7);
        S.clab.push(lb);
      }
    },
  },
  {
    cap: 'Covariance is the expectation of these products. The big green rectangles win, so the covariance is positive: $X$ and $Y$ tend to be large together.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathrm{Cov}(X, Y)',
            '=',
            { t: '1/4', c: C.teal },
            '\\cdot',
            '(',
            { t: '2.25', k: 'a', c: C.green },
            '+',
            '(',
            { t: '-0.25', k: 'b', c: C.red },
            ')',
            '+',
            '(',
            { t: '-0.25', k: 'c', c: C.red },
            ')',
            '+',
            { t: '2.25', k: 'd', c: C.green },
            ')',
            '=',
            { t: '1', k: 'v', c: C.purple },
          ],
          RX,
          0.15,
          { size: 22, maxW: 6.3 },
        ),
      );
      await fillRow(r, { a: S.clab[0], b: S.clab[1], c: S.clab[2], d: S.clab[3] }, { last: ['v'] });
      S.cov = r.byKey('v');
    },
  },
  {
    cap: 'Correlation divides by both standard deviations: $r(X, Y) = \\mathrm{Cov}(X, Y) / (\\mathrm{SD}(X)\\,\\mathrm{SD}(Y))$. It has no units and is always between $-1$ and $1$.',
    sub: 'Here $\\mathrm{SD}(X)\\,\\mathrm{SD}(Y) = \\sqrt{1.25} \\cdot \\sqrt{1.25} = 1.25$, since $X$ and $Y$ have the same variance.',
    run: async () => {
      // X and Y take the same values 1..4, so they have the same variance; the sum is split over two lines
      const dev = (xs) =>
        xs.flatMap((x) => ['+', '(', { t: String(x), c: C.yellow }, '-', { t: '2.5', c: C.green }, ')^2']);
      const v1 = keep(
        await row(
          ['\\mathrm{Var}(X)', '=', { t: '1/4', c: C.teal }, '\\cdot', '(', ...dev([1, 2]).slice(1)],
          RX,
          -0.6,
          {
            size: 22,
          },
        ),
      );
      await fillRow(v1);
      const v = keep(
        await row([...dev([3, 4]), ')', '=', { t: '1.25', k: 'v', c: C.gold }], RX + 1.75, -1.15, { size: 22 }),
      );
      await fillRow(v, {}, { last: ['v'] });
      const r = keep(
        await row(
          [
            'r(X, Y)',
            '=',
            '\\frac{\\mathrm{Cov}(X, Y)}{\\mathrm{SD}(X)\\,\\mathrm{SD}(Y)}',
            '=',
            { t: '1', k: 'a', c: C.purple },
            '/',
            { t: '1.25', k: 'b', c: C.gold },
            '=',
            { t: '0.8', k: 'v', c: C.pink },
          ],
          RX,
          -2.0,
          { size: 26, maxW: 6.1 },
        ),
      );
      await fillRow(r, { a: S.cov, b: v.byKey('v') }, { last: ['v'] });
    },
  },
  {
    fresh: true,
    cap: 'Is covariance 0 the same as independence? Let $X$ be $-1$, $0$ or $1$, each with probability 1/3, and let $Y = X^2$.',
    run: async () => {
      await cleanSlate();
      const ax = keep([
        line(P2(-1.4, 0), P2(1.4, 0), C.grey, 2),
        line(P2(0, 0), P2(0, 1.45), C.grey, 2),
        ptitle('X = -1, 0, 1 \\text{ (probability } 1/3 \\text{ each)}, \\quad Y = X^2', -4.0, 1.6),
      ]);
      await play(ax.map((m) => fadeIn(m, 0.4)));
      const pts = keep(CPTS2.map(([x, y]) => dot(P2(x, y), C.white, 0.1)));
      const pl = keep(
        CPTS2.map(([x, y]) =>
          tex(`(${x}, ${y})`, [P2(x, y)[0] + (x ? 0 : 0.55), P2(x, y)[1] + 0.32, 0], { size: 18, color: C.grey }),
        ),
      );
      await play(
        pts.map((m) => fadeIn(m, 0.4)),
        pl.map((m) => fadeIn(m, 0.4)),
      );
      const mean = (lhs, vals, c, v, y) =>
        row(
          [lhs, '=', { t: '1/3', c: C.teal }, '\\cdot', ...sumOf(vals, c), '=', { t: v, k: 'v', c: C.green }],
          RX,
          y,
          {
            size: 24,
          },
        );
      const ex = keep(await mean('\\mathbb{E}[X]', [-1, 0, 1], C.yellow, '0', 3.3));
      await fillRow(ex, {}, { last: ['v'] });
      const ey = keep(await mean('\\mathbb{E}[Y]', [1, 0, 1], C.blue, '2/3', 2.75));
      await fillRow(ey, {}, { last: ['v'] });
      const ml = keep(dline(P2(-1.4, 2 / 3), P2(1.4, 2 / 3), C.green, 2));
      const my = keep(tex('2/3', [P2(1.4, 0)[0] + 0.3, P2(0, 2 / 3)[1], 0], { size: 20, color: C.green }));
      await play(create(ml, 0.5));
      await fly([[ey.byKey('v'), my]]);
    },
  },
  {
    cap: 'The red and green rectangles cancel, so $\\mathrm{Cov}(X, Y) = 0$: $X$ and $Y$ are uncorrelated. But they are not independent, since $Y = X^2$ is fixed once we know $X$.',
    sub: 'Independent variables always have covariance 0, but covariance 0 does not make variables independent.',
    run: async () => {
      const labs = [];
      for (const [i, [x, y, v]] of CPTS2.entries()) {
        const col = v[0] === '-' ? C.red : x ? C.green : C.grey;
        const r = keep(
          await row(
            [
              '(',
              { t: String(x), c: C.yellow },
              '-',
              { t: '0', c: C.green },
              ')(',
              { t: String(y), c: C.blue },
              '-',
              { t: '2/3', c: C.green },
              ')',
              '=',
              { t: v, k: 'v', c: col },
            ],
            RX,
            1.95 - i * 0.55,
            { size: 22 },
          ),
        );
        await fillRow(r, {}, { s: 0.6, last: ['v'] });
        if (!x) {
          labs.push(r.byKey('v')); // (0, 0) sits on the mean of X: its rectangle has no width, so no label
          continue;
        }
        const lb = keep(tex(v, [P2(x / 2, 0)[0], P2(0, 5 / 6)[1], 0], { size: 20, color: col }));
        const bx = keep(covBox(P2, 0, 2 / 3, x, y));
        await play(create(bx, 0.5));
        await fly([[r.byKey('v'), lb]], 0.6);
        labs.push(lb);
      }
      const c = keep(
        await row(
          [
            '\\mathrm{Cov}(X, Y)',
            '=',
            { t: '1/3', c: C.teal },
            '\\cdot',
            '(',
            '(',
            { t: '-1/3', k: 'a', c: C.red },
            ')',
            '+',
            { t: '0', k: 'b', c: C.grey },
            '+',
            { t: '1/3', k: 'c', c: C.green },
            ')',
            '=',
            { t: '0', k: 'v', c: C.purple },
          ],
          RX,
          0.25,
          { size: 24 },
        ),
      );
      await fillRow(c, { a: labs[0], b: labs[1], c: labs[2] }, { last: ['v'] });
      const st = keep([
        await row(['\\text{independent}', '\\Rightarrow', '\\mathrm{Cov}(X, Y) = 0'], RX, -0.75, { size: 24 }),
        await row(['\\mathrm{Cov}(X, Y) = 0', '\\nRightarrow', '\\text{independent}'], RX, -1.35, { size: 24 }),
      ]);
      await play(st.flat().map((m) => fadeIn(m, 0.5)));
    },
  },
];

// ════════════════════════════ Playground ════════════════════════════
const slider = (id, label, min, max, step, val) =>
  `<label>${label} <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="val" id="${id}-v"></span></label>`;
const hc = (c, s) => `<span style="color:${c}">${s}</span>`;
function dynSet(objs) {
  (S.dyn || []).forEach((m) => scene.remove(m));
  S.dyn = objs.flat(Infinity).filter(Boolean);
  scene.add(...S.dyn);
  scene.render();
}

const PB = (p, v) => [0.9 + p * 5.4, -2.6 + v * 14, 0]; // the p(1-p) plot
const BX = (k) => -6.2 + (k + 0.5) * 2.2; // bars for 0 and 1
const BH = 3.8; // bar height per unit probability
function pgBernRedraw() {
  const p = S.pb.p,
    q = 1 - p,
    v = p * q;
  dynSet([
    q > 0 ? rect(BX(0), -2.6 + (q * BH) / 2, 1.3, q * BH, C.pink, 0.75) : null,
    p > 0 ? rect(BX(1), -2.6 + (p * BH) / 2, 1.3, p * BH, C.pink, 0.75) : null,
    dline(PB(p, 0), PB(p, v), C.white, 1.5),
    dot(PB(p, v), C.gold, 0.11),
  ]);
  const t = (s) => hc(C.teal, `$${s}$`);
  hud([
    { x: -6.4, y: 3.3, html: `$P(X = 1) = p = $ ${t(f2(p))}`, size: 17 },
    { x: -6.4, y: 2.75, html: `$P(X = 0) = 1 - p = 1 - $ ${t(f2(p))} $=$ ${t(f2(q))}`, size: 17 },
    { x: 0.9, y: 3.3, html: `$\\mathbb{E}[X] = p = $ ${t(f2(p))}`, size: 17 },
    {
      x: 0.9,
      y: 2.75,
      html: `$\\mathrm{Var}(X) = p(1-p) = $ ${t(f2(p))} $\\cdot$ ${t(f2(q))} $=$ ${hc(C.gold, `$${+v.toFixed(4)}$`)}`,
      size: 17,
    },
    { x: BX(0), y: -2.6 + q * BH + 0.3, align: 'c', html: t(f2(q)), size: 16 },
    { x: BX(1), y: -2.6 + p * BH + 0.3, align: 'c', html: t(f2(p)), size: 16 },
  ]);
  const e = $('pb-p-v');
  if (e) e.textContent = f2(p);
}
const PG_BERN = {
  id: 'pg-bernoulli',
  name: 'Bernoulli variance',
  group: 'Playgrounds',
  steps: [
    {
      cap: 'Move $p$. The variance $p(1-p)$ is 0 when $X$ is certain, and largest at $p = 0.5$.',
      controls: `<div class="ctl">${slider('pb-p', '$p$', 0, 1, 0.01, 0.3)}</div>`,
      run: async () => {
        resetState();
        scene.add(
          line([-6.2, -2.6, 0], [-1.8, -2.6, 0], C.grey, 2),
          tex('0', [BX(0), -2.9, 0], { size: 22, color: C.yellow }),
          tex('1', [BX(1), -2.9, 0], { size: 22, color: C.yellow }),
          ptitle('X \\sim \\mathrm{Bernoulli}(p)', -4.0, 1.95),
          line(PB(0, 0), PB(1.05, 0), C.grey, 2),
          line(PB(0, 0), PB(0, 0.28), C.grey, 2),
          ...[0, 0.5, 1].map((x) => tex(String(x), [PB(x, 0)[0], -2.9, 0], { size: 20 })),
          tex('p', [PB(1.05, 0)[0] + 0.25, -2.6, 0], { size: 22, color: C.grey }),
          tex('0.25', [PB(0, 0.25)[0] - 0.4, PB(0, 0.25)[1], 0], { size: 20 }),
          graph(
            (x) => x * (1 - x),
            0,
            1,
            (x, y) => PB(x, y),
            C.gold,
          ),
          dline(PB(0.5, 0), PB(0.5, 0.25), C.grey, 1.5),
          dline(PB(0, 0.25), PB(0.5, 0.25), C.grey, 1.5),
          ptitle('\\mathrm{Var}(X) = p(1-p)', PB(0.5, 0)[0], 1.95),
          ...(await row(
            [
              '\\text{largest at } p = 0.5\\text{: }',
              { t: '0.5', c: C.teal },
              '\\cdot',
              { t: '0.5', c: C.teal },
              '=',
              { t: '0.25', c: C.gold },
            ],
            PB(0.5, 0)[0],
            PB(0, 0.25)[1] + 0.35,
            { size: 20, align: 'center' },
          )),
        );
        S.pb = { p: 0.3 };
        S.redraw = pgBernRedraw;
      },
      bind: () => {
        $('pb-p').oninput = (e) => {
          S.pb.p = +e.target.value;
          pgBernRedraw();
        };
        renderMathInElement($('ctl'), KOPTS);
      },
    },
  ],
};

const SECTIONS = [
  { id: 'rv', name: 'Random variables', group: 'Step by step', steps: rv },
  { id: 'expectation', name: 'Expectation', group: 'Step by step', steps: expectation },
  { id: 'variance', name: 'Variance', group: 'Step by step', steps: variance },
  { id: 'sums', name: 'Sums of random variables', group: 'Step by step', steps: sums },
  { id: 'binomial', name: 'Bernoulli & Binomial', group: 'Step by step', steps: binomial },
  { id: 'covariance', name: 'Covariance & correlation', group: 'Step by step', steps: covariance },
  PG_BERN,
];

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
