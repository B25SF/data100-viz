import {
  Scene,
  Dot,
  MathTex,
  Line,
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

const SECTIONS = [{ id: 'rv', name: 'Random variables', group: 'Step by step', steps: rv }];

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
