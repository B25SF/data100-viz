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
// rectangle with corners (x0, y0) and (x1, y1)
const box = (x0, y0, x1, y1, color, op = 0.3) =>
  rect((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), color, op, 2);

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
    '\\sim',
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

const BAR_H = 4.0; // world units per probability 1
// histogram of Y or Z on the right: the bars grow one by one, and each label flies in from src[k]
async function rvHist(name, vals, probs, x0, w, color, src) {
  const v = name.toLowerCase(),
    y0 = -3.55;
  const d = distPlot(
    vals,
    probs,
    probs.map((q) => `${Math.round(q * 10)}/10`),
    x0,
    y0,
    w,
    { color, vcol: C.white, psize: 22, ticks: [0.2, 0.4, 0.6], ylab: `P(${name} = ${v})` },
  );
  d.yaxis.push(tex(v, [x0 + w + 0.3, y0, 0], { size: 22, color: C.grey }));
  await showAxes(d);
  for (let k = 0; k < vals.length; k++) {
    keep(d.bars[k], d.plab[k]);
    await play(grow(d.bars[k], [0, -1, 0], 0.6));
    await fly([[src[k], d.plab[k]]], 0.7);
  }
}
// row i of the group table: the 3 names, then Y. The first rows fly in from the student list.
async function groupRow(i) {
  const g = GROUPS[i];
  const pieces = [];
  g.forEach((s, j) => {
    if (j) pieces.push(',');
    pieces.push({ t: `\\text{${STU[s][0]}}`, k: 's' + j, c: NAMECOL(s) });
  });
  const r = keep(await row(pieces, GX.name, GY(i), { size: 22, gap: 0.12 }));
  const yv = keep(tex(String(YOF(g)), [GX.y, GY(i), 0], { size: 24, color: C.yellow }));
  if (i < 3 && !FAST) {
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

const rv = [
  {
    fresh: true,
    cap: 'A random variable assigns a number to each outcome of a random event. We toss one coin and call the random variable $X$.',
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
    cap: 'The distribution of $X$ lists each value $X$ can take and its probability. Each side of a fair coin has probability 1/2. The probabilities add up to 1.',
    run: async () => {
      const { outs, vals } = S.coin;
      // "P = 1/2" in pieces, so only the 1/2 flies into the table
      const pl = keep(
        await Promise.all(
          outs.map((o) =>
            row(['P', '=', { t: '1/2', k: 'p' }], o.box.getCenter()[0], o.box.getCenter()[1] - 0.65, {
              size: 20,
              color: C.teal,
              align: 'center',
            }),
          ),
        ),
      );
      await play(pl.map((r) => r.map((m) => fadeIn(m, 0.5))));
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
            [pl[k].byKey('p'), pv],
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
    cap: 'Suppose there are 5 students. The 3 in blue are data science majors.',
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
    cap: 'We pick a group of 3 of these students at random. Every group of 3 is equally likely.',
    sub: 'Let $Y$ be the number of data science majors in the group.',
    run: async () => {
      const hdr = keep([
        tex('\\text{group of 3}', [GX.name + 1.3, 3.55, 0], { size: 22, color: C.grey }),
        tex('Y', [GX.y, 3.55, 0], { size: 24, color: C.yellow }),
      ]);
      await play(hdr.map((m) => fadeIn(m, 0.4)));
      S.grows = [];
      await groupRow(0);
    },
  },
  {
    cap: 'For each of the 10 possible groups, $Y$ counts the blue names. This rule from groups to numbers is the random variable $Y$.',
    run: async () => {
      for (let i = 1; i < GROUPS.length; i++) await groupRow(i);
    },
  },
  {
    cap: 'Each group has probability 1/10. To get the distribution of $Y$, add the probabilities of all groups with the same value of $Y$.',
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
    cap: 'The histogram shows the distribution of $Y$. Each bar’s area is a probability, so the total area is 1.',
    run: async () => {
      await play(S.ysum.map((m) => fadeOut(m, 0.3)));
      S.ysum.forEach((m) => scene.remove(m));
      S.work = S.work.filter((m) => !S.ysum.includes(m));
      await rvHist(
        'Y',
        [1, 2, 3],
        [0.3, 0.6, 0.1],
        RX + 0.6,
        5.2,
        C.yellow,
        [1, 2, 3].map((y) => S.ydist[y].byKey('v')),
      );
    },
  },
  {
    cap: 'Let $Z = 1$ if Ann is in the group and $Z = 0$ otherwise. $Z$ is a different function of the same 10 groups, so it is a different random variable with its own distribution.',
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
      await rvHist('Z', [0, 1], [0.4, 0.6], RX + 1.2, 4.0, C.pink, [zd[0].byKey('v'), zd[1].byKey('v')]);
    },
  },
];

// A distribution drawn as bars on a number line: value vals[k] sits at X(k), a value v at at(v).
// Histograms give `ticks` (probabilities marked on a y-axis) and `ylab`; their bars are one unit wide and touch.
// Returns the pieces, so a step can show them in any order.
function distPlot(vals, probs, plabs, x0, y0, w, opt = {}) {
  const u = w / vals.length;
  const { scale = BAR_H, bw = u, color = C.yellow, vcol = C.yellow, pcol = C.teal, psize = 20, ticks, ylab } = opt;
  const X = (k) => x0 + (k + 0.5) * u,
    top = (k) => y0 + probs[k] * scale;
  const yTop = ticks ? y0 + ticks[ticks.length - 1] * scale + 0.3 : y0;
  // the outline keeps touching bars of equal height apart
  const bar = (k, q) => rect(X(k), y0 + (q * scale) / 2, bw, q * scale, color, 0.75, 2);
  return {
    X,
    top,
    at: (v) => X(0) + (v - vals[0]) * u,
    axis: line([x0, y0, 0], [x0 + w, y0, 0], C.grey, 2),
    yaxis: ticks
      ? [
          line([x0, y0, 0], [x0, yTop, 0], C.grey, 2),
          ...ticks.flatMap((t) => [
            line([x0 - 0.08, y0 + t * scale, 0], [x0, y0 + t * scale, 0], C.grey, 2),
            tex(String(t), [x0 - 0.42, y0 + t * scale, 0], { size: 22, color: C.grey }),
          ]),
          tex(ylab, [x0, yTop + 0.28, 0], { size: 21, color: C.grey }),
        ]
      : [],
    vlab: vals.map((v, k) => tex(String(v), [X(k), y0 - 0.3, 0], { size: 22, color: vcol })),
    bars: probs.map((q, k) => (q ? bar(k, q) : null)),
    plab: plabs.map((t, k) => (t ? tex(t, [X(k), top(k) + 0.28, 0], { size: psize, color: pcol }) : null)),
  };
}
// the axes and value labels of a distPlot
async function showAxes(d) {
  keep(d.axis, d.yaxis, d.vlab);
  await play([d.axis, ...d.yaxis, ...d.vlab].map((m) => fadeIn(m, 0.4)));
}
// from: optional sources that the probability labels fly in from (otherwise they fade in)
async function showDist(d, from) {
  keep(d.bars, d.plab);
  await showAxes(d);
  await play(d.bars.map((b) => b && grow(b, [0, -1, 0], 0.6)));
  if (from) await fly(d.plab.map((m, k) => [from[k], m]));
  else await play(d.plab.map((m) => m && fadeIn(m, 0.4)));
}

// ════════════════════════════ Expectation ════════════════════════════
// The course notes' example: X is 3, 4, 6 or 8. The number line runs 3..8, so 5 and 7 get no bar.
const EV = [3, 4, 5, 6, 7, 8];
const EP = [0.1, 0.2, 0, 0.4, 0, 0.3];
const EK = [0, 1, 3, 5]; // slots that hold a value of X
const ETERM = ['0.3', '0.8', '2.4', '2.4']; // x · P(X = x)

const expectation = [
  {
    fresh: true,
    cap: '$X$ is a random variable with this distribution.',
    run: async () => {
      resetState();
      const x0 = -6.0,
        y0 = -2.0;
      const d = (S.xd = distPlot(
        EV,
        EP,
        EP.map((q) => (q ? String(q) : null)),
        x0,
        y0,
        6.0,
        { scale: 5, ticks: [0.1, 0.2, 0.3, 0.4], ylab: 'P(X = x)' },
      ));
      // values sit a little lower than usual; 5 and 7 are just ticks
      d.vlab = EV.map((v, k) => tex(String(v), [d.X(k), y0 - 0.55, 0], { size: 22, color: EP[k] ? C.yellow : C.grey }));
      const ttl = keep(ptitle('\\text{Distribution of } X', -3.0, 2.9));
      await play(fadeIn(ttl, 0.4));
      await showDist(d);
    },
  },
  {
    cap: 'The expectation $\\mathbb{E}[X]$ is the average of the values of $X$, weighted by their probabilities. First multiply each value $x$ by its probability.',
    run: async () => {
      const f = keep(await row(['\\mathbb{E}[X]', '=', '\\sum_x x \\cdot P(X = x)'], RX, 2.9, { size: 30 }));
      await play(f.map((m) => fadeIn(m, 0.5)));
      const d = S.xd;
      S.terms = [];
      for (const [i, k] of EK.entries()) {
        const t = keep(
          await row(
            [
              { t: String(EV[k]), k: 'x', c: C.yellow },
              '\\cdot',
              { t: String(EP[k]), k: 'p', c: C.teal },
              '=',
              { t: ETERM[i], k: 'v' },
            ],
            RX + 0.4,
            2.05 - i * 0.6,
            { size: 24 },
          ),
        );
        await fillRow(t, { x: d.vlab[k], p: d.plab[k] }, { last: ['v'] });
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
            '\\mathbb{E}[X]',
            '=',
            { t: '0.3', k: 'a' },
            '+',
            { t: '0.8', k: 'b' },
            '+',
            { t: '2.4', k: 'c' },
            '+',
            { t: '2.4', k: 'd' },
            '=',
            { t: '5.9', k: 'v', c: C.green },
          ],
          RX,
          -0.6,
          { size: 30, maxW: 6.1 },
        ),
      );
      await fillRow(r, { a: S.terms[0], b: S.terms[1], c: S.terms[2], d: S.terms[3] }, { last: ['v'] });
      S.ex = r.byKey('v');
    },
  },
  {
    cap: '$\\mathbb{E}[X]$ is a fixed number. It need not be a possible value of $X$. Here $\\mathbb{E}[X] = 5.9$.',
    sub: 'The coin from the first tab is the same. $X$ is 0 or 1, and $\\mathbb{E}[X] = 1/2$.',
    run: async () => {
      await play(EK.map((k) => indicate(S.xd.vlab[k], C.yellow)));
      await play(indicate(S.ex, C.green));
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
          -1.75,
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

// two made-up distributions on 1..5 with the same mean 3, one concentrated and one spread out
const SPREAD = [
  ['X', [0, 0.2, 0.6, 0.2, 0], -5.6],
  ['Y', [0.2, 0.2, 0.2, 0.2, 0.2], 1.4],
];

const variance = [
  {
    fresh: true,
    cap: 'Suppose two random variables have the same mean. The values on the right are more spread out. Variance measures this spread.',
    run: async () => {
      resetState();
      for (const [v, probs, x0] of SPREAD) {
        const d = distPlot([1, 2, 3, 4, 5], probs, [], x0, -1.9, 5, {
          ticks: [0.2, 0.4, 0.6],
          ylab: `P(${v} = ${v.toLowerCase()})`,
        });
        await showDist(d);
        // white, so the line shows over the yellow bar
        const ml = keep(dline([d.at(3), -1.9, 0], [d.at(3), 1.05, 0], C.white, 2.5));
        const lab = keep(tex(`\\mathbb{E}[${v}]`, [d.at(3), 1.35, 0], { size: 24, color: C.green }));
        await play(create(ml, 0.5), fadeIn(lab, 0.5));
      }
    },
  },
  {
    fresh: true,
    cap: 'Roll a fair die and let $X$ be the number that comes up. Each value has probability 1/6.',
    run: async () => {
      await cleanSlate();
      const d = (S.dd = distPlot(
        DIE,
        DIE.map(() => 1 / 6),
        DIE.map(() => '1/6'),
        -6.0,
        -3.0,
        6,
        { scale: 7, ticks: [0.1, 0.2], ylab: 'P(X = x)' },
      ));
      const ttl = keep(ptitle('\\text{Fair die}', -1.5, -0.95));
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
    cap: 'The variance is the expected squared distance from the expectation, $\\mathrm{Var}(X) = \\mathbb{E}[(X - \\mathbb{E}[X])^2]$. First square each value’s distance from 3.5.',
    run: async () => {
      const h = keep(
        await row(['\\mathrm{Var}(X)', '=', '\\mathbb{E}[(X - \\mathbb{E}[X])^2]'], RX, 2.6, {
          size: 28,
          color: C.gold,
        }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      const sq = (S.sd = distPlot(DIE, [6.25, 2.25, 0.25, 0.25, 2.25, 6.25], SQ, -6.0, 0.35, 6, {
        scale: 0.36,
        color: C.gold,
        pcol: C.gold,
        psize: 18,
      }));
      const ttl = keep(ptitle('\\text{Squared deviation } (x - 3.5)^2', -3.0, 3.5));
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
    cap: 'Weight each squared deviation by its probability 1/6 and add. The result is the variance.',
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
    cap: 'The shortcut $\\mathrm{Var}(X) = \\mathbb{E}[X^2] - (\\mathbb{E}[X])^2$ gives the same answer.',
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
    cap: 'Both ways give $\\mathrm{Var}(X) = 35/12$. The standard deviation $\\mathrm{SD}(X)$ is the square root of the variance. It has the same units as $X$.',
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
    cap: 'Scaling $X$ by $a$ and shifting it by $b$ scales and shifts its expectation the same way. The shift does not change the variance, and the scaling multiplies it by $a^2$.',
    sub: 'A shift moves the whole distribution without changing its spread. Scaling by $a$ multiplies every deviation by $a$, so it multiplies every squared deviation by $a^2$.',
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
    cap: 'Roll two fair dice, $X_1$ and $X_2$. They are i.i.d., meaning independent and with the same distribution. We compare $2X_1$ with $X_1 + X_2$.',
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
    cap: 'The variances are different. Doubling multiplies the variance by $2^2 = 4$. The dice are independent, so the variances of $X_1$ and $X_2$ add.',
    sub: 'In general $\\mathrm{Var}(X_1 + X_2) = \\mathrm{Var}(X_1) + \\mathrm{Var}(X_2) + 2\\,\\mathrm{Cov}(X_1, X_2)$. Independent variables have covariance 0.',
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
    cap: '$2X_1$ has probability 1/6 on each of 2, 4, …, 12. $X_1 + X_2$ is 12 only when both dice show 6, so values far from 7 are less likely.',
    run: async () => {
      const cnt = (s) => 6 - Math.abs(s - 7); // pairs (x1, x2) with x1 + x2 = s
      const dL = distPlot(
        S2,
        S2.map((s) => (s % 2 ? 0 : 1 / 6)),
        S2.map((s) => (s % 2 ? null : '1/6')),
        -6.25,
        -3.25,
        5.8,
        { scale: 10, psize: 16, ticks: [0.05, 0.1, 0.15, 0.2], ylab: 'P(2X_1 = s)' },
      );
      const dR = distPlot(
        S2,
        S2.map((s) => cnt(s) / 36),
        S2.map((s) => `${cnt(s)}/36`),
        0.65,
        -3.25,
        5.8,
        { scale: 10, psize: 15, ticks: [0.05, 0.1, 0.15, 0.2], ylab: 'P(X_1 + X_2 = s)' },
      );
      const ttl = keep([
        ptitle('P(2X_1 = s) = 1/6 \\text{ for } s = 2, 4, \\ldots, 12', -3.35, -0.2),
        ptitle('P(X_1 + X_2 = s) = (6 - |s - 7|)/36', 3.55, -0.2),
      ]);
      await play(ttl.map((m) => fadeIn(m, 0.4)));
      await showDist(dL);
      await showDist(dR);
      // white, so the line shows over the yellow bar at 7
      const ml = keep([dL, dR].map((d) => dline([d.at(7), -3.25, 0], [d.at(7), -1.65, 0], C.white, 2.5)));
      await play(ml.map((m) => create(m, 0.5)));
    },
  },
];

// ════════════════════════════ Bernoulli & Binomial ════════════════════════════
const binomial = [
  {
    fresh: true,
    cap: 'A Bernoulli random variable is 1 with probability $p$ and 0 otherwise. We write $X \\sim \\mathrm{Bernoulli}(p)$. For example, $Z$ from the first tab (is Ann in the group?) has $p = 0.6$.',
    run: async () => {
      resetState();
      S.bd = distPlot([0, 1], [0.4, 0.6], ['0.4', '0.6'], -6.0, 0.3, 4.0, {
        color: C.pink,
        ticks: [0.2, 0.4, 0.6],
        ylab: 'P(X = x)',
      });
      const ttl = keep(ptitle('X \\sim \\mathrm{Bernoulli}(p)', -3.9, 3.55));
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
      S.bp = p1.byKey('v');
    },
  },
  {
    cap: 'The expectation of a Bernoulli random variable is $p$.',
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
    cap: 'Since $0^2 = 0$ and $1^2 = 1$, $X^2 = X$, so $\\mathbb{E}[X^2] = p$. The shortcut gives $\\mathrm{Var}(X) = p - p^2 = p(1-p)$.',
    sub: '$\\mathrm{Var}(X) = p(1-p)$ is 0 when $p = 0$ or $p = 1$, and largest when $p = 0.5$, where it is $0.5 \\cdot 0.5 = 0.25$.',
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
    cap: 'Suppose we pick one of the 5 students 3 times, with replacement. Let $X_i = 1$ if pick $i$ is a data science major, and $X_i = 0$ otherwise. The picks are independent.',
    run: async () => {
      // the Bernoulli results move to one line at the top; the rest of the Bernoulli work is cleared
      const old = S.work;
      S.work = [];
      const top = keep(
        await row(
          [
            'X \\sim \\mathrm{Bernoulli}(',
            { t: '0.6', k: 'p', c: C.teal },
            ')',
            '\\quad\\text{has}\\quad',
            '\\mathbb{E}[X]',
            '=',
            { t: '0.6', k: 'e', c: C.green },
            '\\quad\\text{and}\\quad',
            '\\mathrm{Var}(X)',
            '=',
            { t: '0.24', k: 'v', c: C.gold },
          ],
          -6.6,
          3.35,
          { size: 24 },
        ),
      );
      await fillRow(top, { p: S.bp, e: S.bE, v: S.bV });
      await play(old.map((m) => fadeOut(m, 0.4)));
      old.forEach((m) => scene.remove(m));
      S.bE = top.byKey('e');
      S.bV = top.byKey('v');
      // the three picks
      const picks = [-3.5, 0, 3.5].map((x, i) => ({
        box: rect(x, 2.2, 1.8, 0.65, C.white, 0, 2),
        lab: tex(`\\text{pick } ${i + 1}`, [x, 2.2, 0], { size: 24 }),
        x: tex(`X_${i + 1}`, [x, 1.45, 0], { size: 30, color: C.yellow }),
      }));
      keep(picks.map((o) => [o.box, o.lab, o.x]));
      await play(picks.map((o) => [create(o.box, 0.5), fadeIn(o.lab, 0.5)]));
      await play(picks.map((o) => fadeIn(o.x, 0.5)));
      S.picks = picks;
      const pr = keep(
        await row(['P(X_i = 1)', '=', { t: '3/5', c: C.teal }, '=', { t: '0.6', k: 'p', c: C.teal }], -6.6, 0.55, {
          size: 26,
        }),
      );
      await fillRow(pr, {}, { last: ['p'] });
      const br = keep(
        await row(
          [
            'X_1, X_2, X_3',
            '\\sim',
            '\\mathrm{Bernoulli}(',
            { t: '0.6', k: 'p', c: C.teal },
            ')',
            '\\text{, independent}',
          ],
          -2.2,
          0.55,
          { size: 26 },
        ),
      );
      await fillRow(br, { p: pr.byKey('p') });
      S.bp = br.byKey('p');
    },
  },
  {
    cap: 'We now study a new random variable $W = X_1 + X_2 + X_3$, the number of data science majors in the 3 picks.',
    sub: 'A sum of $n$ independent $\\mathrm{Bernoulli}(p)$ random variables has the binomial distribution $\\mathrm{Binomial}(n, p)$.',
    run: async () => {
      const r = keep(
        await row(
          [
            'W',
            '=',
            { t: 'X_1', k: 'a', c: C.yellow },
            '+',
            { t: 'X_2', k: 'b', c: C.yellow },
            '+',
            { t: 'X_3', k: 'c', c: C.yellow },
            '\\sim',
            '\\mathrm{Binomial}(',
            { t: '3', k: 'n' },
            ',',
            { t: '0.6', k: 'p', c: C.teal },
            ')',
          ],
          -6.6,
          -0.45,
          { size: 30 },
        ),
      );
      const [a, b, c] = S.picks.map((o) => o.x);
      await fillRow(r, { a, b, c, p: S.bp });
      await play(indicate(r[0], C.yellow));
    },
  },
  {
    cap: 'The expectation of a sum is the sum of the expectations, so $\\mathbb{E}[W] = n p$.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathbb{E}[W]',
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
    cap: 'The $X_i$ are independent, so their variances add too, and $\\mathrm{Var}(W) = n p(1-p)$.',
    sub: 'Here $n p = 3 \\cdot 0.6 = 1.8$ and $n p(1-p) = 3 \\cdot 0.6 \\cdot 0.4 = 0.72$.',
    run: async () => {
      const r = keep(
        await row(
          [
            '\\mathrm{Var}(W)',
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
  [1, 1],
  [2, 3],
  [3, 2],
  [4, 4],
];
const CPTS_DOWN = CPTS.map(([x, y]) => [x, 5 - y]); // mirrored: (1, 4), (2, 2), (3, 3), (4, 1)
const num = (v) => String(+v.toFixed(2)); // -1.5, 0.5, 2.25
const P2 = (x, y) => [-4.0 + x * 1.8, -2.6 + y * 2.4, 0];
const CPTS2 = [
  [-1, 1, '-1/3'],
  [0, 0, '0'],
  [1, 1, '1/3'],
]; // x, y = x^2, (x - 0)(y - 2/3)
// the rectangle from the means (mx, my) to a point, green if the product is positive, red if negative
const covBox = (P, mx, my, x, y) =>
  box(P(mx, my)[0], P(mx, my)[1], P(x, y)[0], P(x, y)[1], (x - mx) * (y - my) > 0 ? C.green : C.red);

// axes, the 4 points, both means (2.5 for every example here) and the dashed lines through them
async function covSetup(pts) {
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
  const dots = keep(pts.map(([x, y]) => dot(PC(x, y), C.white, 0.1)));
  await play(dots.map((m) => fadeIn(m, 0.4)));
  const mean = (lhs, vals, c, y) =>
    row(
      [lhs, '=', { t: '1/4', c: C.teal }, '\\cdot', ...sumOf(vals, c), '=', { t: '2.5', k: 'v', c: C.green }],
      RX,
      y,
      { size: 24 },
    );
  const ex = keep(
    await mean(
      '\\mathbb{E}[X]',
      pts.map((p) => p[0]),
      C.yellow,
      3.3,
    ),
  );
  await fillRow(ex, {}, { last: ['v'] });
  const ey = keep(
    await mean(
      '\\mathbb{E}[Y]',
      pts.map((p) => p[1]),
      C.blue,
      2.75,
    ),
  );
  await fillRow(ey, {}, { last: ['v'] });
  const ml = keep([dline(PC(2.5, 0), PC(2.5, 4.6), C.green, 2), dline(PC(0, 2.5), PC(4.6, 2.5), C.green, 2)]);
  const mx = keep(tex('2.5', [PC(2.5, 0)[0], PC(0, 0)[1] - 0.3, 0], { size: 20, color: C.green }));
  const my = keep(tex('2.5', [PC(0, 0)[0] - 0.3, PC(0, 2.5)[1], 0], { size: 20, color: C.green }));
  await play(ml.map((m) => create(m, 0.5)));
  await fly([
    [ex.byKey('v'), mx],
    [ey.byKey('v'), my],
  ]);
}

// tint the 4 quadrants around the means: + where both deviations have the same sign, − where they differ
async function covQuadrants() {
  const [x0, y0] = PC(2.5, 2.5);
  const tint = [],
    sign = [];
  for (const [sx, sy, lx, ly] of [
    [1, 1, 3.3, 4.3],
    [-1, 1, 0.8, 4.3],
    [-1, -1, 1.7, 0.5],
    [1, -1, 4.2, 0.5],
  ]) {
    const [x1, y1] = PC(sx > 0 ? 4.6 : 0, sy > 0 ? 4.6 : 0);
    const col = sx * sy > 0 ? C.green : C.red;
    tint.push(rect((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), col, 0.1, 0));
    sign.push(tex(sx * sy > 0 ? '+' : '-', PC(lx, ly), { size: 40, color: col }));
  }
  keep(tint, sign);
  await play(tint.map((m) => fadeIn(m, 0.5)));
  await play(sign.map((m) => fadeIn(m, 0.4)));
}

// one row per point: (x − 2.5)(y − 2.5) = (dx)(dy) = product; the product then flies onto its rectangle
async function covProducts(pts, y0) {
  const labs = [];
  for (const [i, [x, y]] of pts.entries()) {
    const dx = x - 2.5,
      dy = y - 2.5,
      v = num(dx * dy),
      col = dx * dy > 0 ? C.green : C.red;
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
          '(',
          { t: num(dx), k: 'dx', c: C.yellow },
          ')(',
          { t: num(dy), k: 'dy', c: C.blue },
          ')',
          '=',
          { t: v, k: 'v', c: col },
        ],
        RX,
        y0 - i * 0.5,
        { size: 22, maxW: 6.2 },
      ),
    );
    await fillRow(r, {}, { last: ['dx', 'dy', 'v'] });
    const bx = keep(covBox(PC, 2.5, 2.5, x, y));
    const big = Math.abs(dx) > 1;
    const at = big
      ? [(PC(x, y)[0] + PC(2.5, 2.5)[0]) / 2, (PC(x, y)[1] + PC(2.5, 2.5)[1]) / 2, 0]
      : [PC(x, y)[0] + (dx < 0 ? -0.45 : 0.45), PC(x, y)[1] + (dy > 0 ? 0.22 : -0.22), 0];
    const lb = keep(tex(v, at, { size: big ? 20 : 17, color: col }));
    await play(create(bx, 0.5));
    await fly([[r.byKey('v'), lb]], 0.7);
    labs.push(lb);
  }
  return labs;
}

// Cov(X, Y) = 1/4 · (sum of the products), each product flown in from its rectangle
async function covSum(pts, labs, y) {
  const ps = pts.map(([x, y]) => (x - 2.5) * (y - 2.5));
  const terms = ps.flatMap((p, i) => {
    const t = { t: num(p), k: 't' + i, c: p > 0 ? C.green : C.red };
    return [...(i ? ['+'] : []), ...(p < 0 ? ['(', t, ')'] : [t])];
  });
  const r = keep(
    await row(
      [
        '\\mathrm{Cov}(X, Y)',
        '=',
        { t: '1/4', c: C.teal },
        '\\cdot',
        '(',
        ...terms,
        ')',
        '=',
        { t: num(ps.reduce((s, p) => s + p, 0) / 4), k: 'v', c: C.purple },
      ],
      RX,
      y,
      { size: 22, maxW: 6.3 },
    ),
  );
  await fillRow(r, Object.fromEntries(labs.map((l, i) => ['t' + i, l])), { last: ['v'] });
  return r.byKey('v');
}

const covariance = [
  {
    fresh: true,
    cap: 'Suppose the pair $(X, Y)$ is one of these 4 points, each with probability 1/4.',
    run: async () => {
      resetState();
      await covSetup(CPTS);
    },
  },
  {
    cap: 'Suppose $x$ and $y$ are both above their means, or both below. Then the product $(x - \\mathbb{E}[X])(y - \\mathbb{E}[Y])$ is positive. If one is above and the other is below, the product is negative.',
    run: async () => {
      await covQuadrants();
    },
  },
  {
    cap: 'Suppose we multiply the two deviations of each point. The product is the signed area of the rectangle from the means to the point.',
    sub: 'Covariance is the expectation of this product: $\\mathrm{Cov}(X, Y) = \\mathbb{E}[(X - \\mathbb{E}[X])(Y - \\mathbb{E}[Y])]$.',
    run: async () => {
      const h = keep(
        await row(['\\mathrm{Cov}(X, Y)', '=', '\\mathbb{E}[(X - \\mathbb{E}[X])(Y - \\mathbb{E}[Y])]'], RX, 1.95, {
          size: 24,
          maxW: 6.3,
        }),
      );
      await play(h.map((m) => fadeIn(m, 0.4)));
      S.clab = await covProducts(CPTS, 1.35);
    },
  },
  {
    cap: 'Suppose we average the four products, each with probability 1/4. The result is $\\mathrm{Cov}(X, Y) = 1$. It is positive because the two large products are positive.',
    run: async () => {
      S.cov = await covSum(CPTS, S.clab, -0.75);
    },
  },
  {
    cap: 'Suppose we divide the covariance by both standard deviations. The result is the correlation $r(X, Y)$. It has no units and is always between $-1$ and $1$.',
    sub: 'Here $\\mathrm{SD}(X)\\,\\mathrm{SD}(Y) = \\sqrt{1.25} \\cdot \\sqrt{1.25} = 1.25$, since $X$ and $Y$ have the same variance.',
    run: async () => {
      // X and Y take the same values 1..4, so they have the same variance; the sum is split over two lines
      const dev = (xs) =>
        xs.flatMap((x) => ['+', '(', { t: String(x), c: C.yellow }, '-', { t: '2.5', c: C.green }, ')^2']);
      const v1 = keep(
        await row(
          ['\\mathrm{Var}(X)', '=', { t: '1/4', c: C.teal }, '\\cdot', '(', ...dev([1, 2]).slice(1)],
          RX,
          -1.45,
          { size: 22 },
        ),
      );
      await fillRow(v1);
      const v = keep(
        await row([...dev([3, 4]), ')', '=', { t: '1.25', k: 'v', c: C.gold }], RX + 1.75, -2.0, { size: 22 }),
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
          -2.8,
          { size: 26, maxW: 6.1 },
        ),
      );
      await fillRow(r, { a: S.cov, b: v.byKey('v') }, { last: ['v'] });
    },
  },
  {
    fresh: true,
    cap: 'Suppose instead the points are (1, 4), (2, 2), (3, 3) and (4, 1). They trend downward, so the large products are negative and the covariance is negative.',
    sub: '$X$ and $Y$ take the values 1 to 4 as before, so $\\mathrm{SD}(X)\\,\\mathrm{SD}(Y) = 1.25$ again.',
    run: async () => {
      await cleanSlate();
      await covSetup(CPTS_DOWN);
      await covQuadrants();
      const labs = await covProducts(CPTS_DOWN, 1.95);
      const cov = await covSum(CPTS_DOWN, labs, -0.2);
      const r = keep(
        await row(
          [
            'r(X, Y)',
            '=',
            '\\frac{\\mathrm{Cov}(X, Y)}{\\mathrm{SD}(X)\\,\\mathrm{SD}(Y)}',
            '=',
            { t: '-1', k: 'a', c: C.purple },
            '/',
            { t: '1.25', c: C.gold },
            '=',
            { t: '-0.8', k: 'v', c: C.pink },
          ],
          RX,
          -1.3,
          { size: 26, maxW: 6.1 },
        ),
      );
      await fillRow(r, { a: cov }, { last: ['v'] });
    },
  },
  {
    fresh: true,
    cap: 'Suppose $X$ is $-1$, $0$ or $1$, each with probability 1/3, and $Y = X^2$. We check whether covariance 0 means independence.',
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
    cap: 'Suppose we add up the three products. The red and green rectangles cancel, so $\\mathrm{Cov}(X, Y) = 0$. $X$ and $Y$ are still dependent, because $Y = X^2$ is determined by $X$.',
    sub: 'If $X$ and $Y$ are independent, then $\\mathrm{Cov}(X, Y) = 0$. The converse does not hold.',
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

const SECTIONS = [
  { id: 'rv', name: 'Random variables', group: 'Step by step', steps: rv },
  { id: 'expectation', name: 'Expectation', group: 'Step by step', steps: expectation },
  { id: 'variance', name: 'Variance', group: 'Step by step', steps: variance },
  { id: 'sums', name: 'Sums of random variables', group: 'Step by step', steps: sums },
  { id: 'binomial', name: 'Bernoulli & Binomial', group: 'Step by step', steps: binomial },
  // hidden for now: { id: 'covariance', name: 'Covariance & correlation', group: 'Step by step', steps: covariance },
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
