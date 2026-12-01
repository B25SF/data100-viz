import {
  Scene,
  Dot,
  MathTex,
  Line,
  DashedLine,
  Square,
  Circle,
  Polygon,
  Rectangle,
  Create,
  FadeIn,
  FadeOut,
  Indicate,
  Flash,
  Write,
  Rotate,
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
const CL_COL = [C.blue, C.red];

// ════════════════════════════ data ════════════════════════════
const PTS = { A: [7, 9], B: [4, 4], C: [0, 3], D: [9, 9], E: [3, 4], F: [5, 5] };
const NAMES = Object.keys(PTS);
// K-Means playground: two pairs on a wide rectangle, so different starts give different stable clusterings
const KP_PTS = { A: [2, 4], B: [2, 6], C: [8, 4], D: [8, 6] };
const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
const fmt = (x, k = 2) => (Math.round(x * 10 ** k) / 10 ** k).toString();
const sqTex = (n) => (Number.isInteger(Math.sqrt(n)) ? `${Math.sqrt(n)}` : `\\sqrt{${n}}`);
const sqHtml = (n) => (Number.isInteger(Math.sqrt(n)) ? `${Math.sqrt(n)}` : `√${n} ≈ ${fmt(Math.sqrt(n))}`);
const mean = (ns, pts = PTS) => [
  ns.reduce((s, n) => s + pts[n][0], 0) / ns.length,
  ns.reduce((s, n) => s + pts[n][1], 0) / ns.length,
];

// ════════════════════════════ scene ════════════════════════════
const host = document.getElementById('stage');
const scene = new Scene(host, { width: 1120, height: 640, backgroundColor: '#000000' });
const canvas = host.querySelector('canvas');
const LO = -0.5,
  HI = 10.5;
// plot transform (changes per section)
let PT = { ox: -6.54, oy: -3.64, s: 0.68, label: 28, tick: 18 };
const X = (x) => PT.ox + (x - LO) * PT.s;
const Y = (y) => PT.oy + (y - LO) * PT.s;
const W = (p) => [X(p[0]), Y(p[1]), 0];
const LAYOUT_BIG = { ox: -6.54, oy: -3.64, s: 0.68, label: 28, tick: 18 };
const LAYOUT_SMALL = { ox: -6.55, oy: -0.95, s: 0.39, label: 22, tick: 14 };

// ════════════════════════════ animation helpers ════════════════════════════
let FAST = false;
const SPEED = 0.75;
let SLOW = 1; // per-section slow-down (Initialization plays at 50% speed)
const T = (s) => (FAST ? 0.001 : s * SPEED * SLOW);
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
  if (!FAST) await scene.wait(s * SPEED * SLOW);
}
// In FAST mode no Animation object is built at all (constructing one can already alter the mobject);
// play() just adds / removes the object.
const fadeIn = (m, s = 0.5) => (FAST ? { __add: m } : new FadeIn(m, { duration: T(s) }));
const fadeOut = (m, s = 0.4) => (FAST ? { __remove: m } : new FadeOut(m, { duration: T(s) }));
const create = (m, s = 0.6) => (FAST ? { __add: m } : new Create(m, { duration: T(s) }));
const write = (m, s = 0.6) => (FAST ? { __add: m } : new Write(m, { duration: T(s) }));
// in FAST mode apply the change directly instead of animating it
const moveTo = (m, p, s = 0.8) => (FAST ? (m.moveTo(p), null) : m.animate.moveTo(p).withDuration(T(s)));
const recolor = (m, c, s = 0.4) => (FAST ? (m.setColor(c), null) : m.animate.setColor(c).withDuration(T(s)));
const indicate = (m, c = C.yellow) => (FAST ? null : new Indicate(m, { duration: T(0.6), color: c }));

// manim-web's TeX renderer chokes on raw < and >, so always use \lt / \gt
const safeTex = (l) => l.replace(/</g, '\\lt ').replace(/>/g, '\\gt ');
const tex = (latex, p, { size = 30, color = C.white } = {}) => {
  const t = new MathTex({ latex: safeTex(latex), fontSize: size, color });
  t.moveTo(p);
  return t;
};
const line = (a, b, color = C.grey, w = 2) => new Line({ start: a, end: b, color, strokeWidth: w });
const dline = (a, b, color = C.grey, w = 2) =>
  new DashedLine({ start: a, end: b, color, strokeWidth: w, dashLength: 0.12 });

// Lay out a row of separately-animatable TeX pieces, left-aligned at x.
// pieces: string | {t, c}. Returns the array of MathTex pieces (not yet added to the scene).
async function row(pieces, x, y, { size = 24, color = C.white, gap = 0.07, maxW = 99, align = 'left' } = {}) {
  const ms = pieces.map((p) => {
    const o = typeof p === 'string' ? { t: p } : p;
    const m = new MathTex({ latex: safeTex(o.t), fontSize: size, color: o.c || color });
    m._key = o.k;
    return m;
  });
  await Promise.all(ms.map((m) => m.waitForRender()));
  // getWidth() can come back NaN for some glyph runs; fall back to an estimate rather than poisoning the layout
  let ws = ms.map((m) => {
    const w = m.getWidth();
    return Number.isFinite(w) && w > 0
      ? w
      : Math.max(0.15, (m.getLatex().replace(/\\[a-z]+|[{}^_\s]/g, '').length * 0.15 * size) / 28);
  });
  let total = ws.reduce((s, w) => s + w, 0) + gap * (ms.length - 1);
  if (total > maxW) {
    const f = maxW / total;
    ms.forEach((m) => m.scale(f));
    ws = ws.map((w) => w * f);
    total = maxW;
  }
  let cx = align === 'center' ? x - total / 2 : x;
  // commas sit on the baseline, so nudge them down instead of centering them
  ms.forEach((m, i) => {
    const comma = m.getLatex && m.getLatex().trim() === ',';
    m.moveTo([cx + ws[i] / 2, y - (comma ? (0.1 * size) / 28 : 0), 0]);
    cx += ws[i] + gap;
  });
  ms.byKey = (k) => ms.find((m) => m._key === k);
  return ms;
}
// horizontal center of a column made of rows of pieces (from the leftmost left edge to the rightmost right edge)
function colCenter(rows) {
  let lo = Infinity,
    hi = -Infinity;
  for (const r of rows) {
    const a = r[0],
      b = r[r.length - 1];
    lo = Math.min(lo, a.getCenter()[0] - (a.getWidth() || 0) / 2);
    hi = Math.max(hi, b.getCenter()[0] + (b.getWidth() || 0) / 2);
  }
  return (lo + hi) / 2;
}
async function texL(latex, x, y, o = {}) {
  return (await row([latex], x, y, o))[0];
}

// A copy of `src` flies to `dst`'s spot, then `dst` appears.
function flyAnims(pairs, s = 0.8) {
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

// ════════════════════════════ state ════════════════════════════
let S;
let hoverItems = [];
const setHover = (items) => {
  hoverItems = items;
};
function resetState(layout = LAYOUT_BIG) {
  scene.clear();
  PT = layout;
  S = { pts: {}, centers: null, regions: null, bisector: null, work: [], draggables: null, redraw: null };
  setHover([]);
  live(null);
  hud(null);
}
function front(...extra) {
  const ms = [];
  if (S.bisector) ms.push(S.bisector);
  for (const n of NAMES) if (S.pts[n]) ms.push(S.pts[n].dot, S.pts[n].label);
  if (S.centers) for (const c of S.centers) ms.push(c.shape, c.label);
  ms.push(...extra);
  for (const m of ms) {
    scene.remove(m);
    scene.add(m);
  }
}
async function clearWork() {
  if (S.work.length) await play(S.work.map((m) => fadeOut(m, 0.35)));
  S.work.forEach((m) => scene.remove(m));
  S.work = [];
}
const keep = (...ms) => {
  const f = ms.flat();
  S.work.push(...f);
  return ms.length === 1 && Array.isArray(ms[0]) ? ms[0] : f;
};

// ════════════════════════════ plane + points ════════════════════════════
function buildAxes() {
  const items = [];
  for (let i = 0; i <= 10; i++) {
    const g1 = line([X(i), Y(LO), 0], [X(i), Y(HI), 0], C.grid, 1);
    g1.setStrokeOpacity(0.3);
    const g2 = line([X(LO), Y(i), 0], [X(HI), Y(i), 0], C.grid, 1);
    g2.setStrokeOpacity(0.3);
    items.push(g1, g2);
    if (i % 2 === 0) {
      items.push(tex(String(i), [X(i), Y(LO) - 0.22, 0], { size: PT.tick }));
      items.push(tex(String(i), [X(LO) - 0.22, Y(i), 0], { size: PT.tick }));
    }
  }
  items.push(
    line([X(LO), Y(LO), 0], [X(HI), Y(LO), 0], C.white, 2),
    line([X(LO), Y(LO), 0], [X(LO), Y(HI), 0], C.white, 2),
  );
  return items;
}
const LOFF = { E: [-0.3, 0.24], B: [0.3, 0.24], C: [0.3, 0.24], F: [0.3, 0.24], A: [-0.3, 0.26], D: [0.3, 0.26] };
async function showPlot(animate = true, pts = PTS) {
  const ax = buildAxes();
  if (animate && !FAST) await play(ax.map((m) => create(m, 0.7)));
  else scene.add(...ax);
  const anims = [];
  for (const n of Object.keys(pts)) {
    const dot = new Dot({ point: W(pts[n]), radius: PT.s > 0.5 ? 0.1 : 0.08, color: C.white });
    const label = tex(n, labelPos2(n, pts[n]), { size: PT.label });
    S.pts[n] = { dot, label };
    anims.push(fadeIn(dot, 0.4), fadeIn(label, 0.4));
  }
  await play(anims);
}
const colorPoint = (n, c, s = 0.4) => [recolor(S.pts[n].dot, c, s), recolor(S.pts[n].label, c, s)];
function distHover(extra) {
  setHover(
    NAMES.map((n) => ({
      w: W(PTS[n]),
      html: () =>
        `<b>${n}</b> = (${PTS[n]})${extra ? extra(n) : ''}<table class="tt-tab">` +
        NAMES.filter((m) => m !== n)
          .map((m) => `<tr><td>→ ${m}</td><td>${sqHtml(d2(PTS[n], PTS[m]))}</td></tr>`)
          .join('') +
        '</table>',
    })),
  );
}

// ════════════════════════════ K-Means ════════════════════════════
const cLabelPos = (p) => [X(p[0]) + 0.42, Y(p[1]) - 0.32, 0];
function makeCenter(p, color, name) {
  const shape = new Square({ sideLength: 0.3, color, fillOpacity: 1, strokeWidth: 3 });
  shape.rotate(Math.PI / 4);
  shape.moveTo(W(p));
  return { shape, label: tex(name, cLabelPos(p), { size: 26, color }), p: [...p], color };
}
function halfBox(c1, c2) {
  const poly = [
    [LO, LO],
    [HI, LO],
    [HI, HI],
    [LO, HI],
  ];
  const f = (p) => d2(p, c2) - d2(p, c1);
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      fa = f(a),
      fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}
function bisectorSeg(c1, c2) {
  const m = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2],
    d = [-(c2[1] - c1[1]), c2[0] - c1[0]];
  let t0 = -1e9,
    t1 = 1e9;
  for (const k of [0, 1]) {
    if (Math.abs(d[k]) < 1e-12) continue;
    const a = (LO - m[k]) / d[k],
      b = (HI - m[k]) / d[k];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return [
    [m[0] + d[0] * t0, m[1] + d[1] * t0],
    [m[0] + d[0] * t1, m[1] + d[1] * t1],
  ];
}
function makeRegions(cs) {
  return [0, 1]
    .map((k) => {
      const v = halfBox(cs[k], cs[1 - k]);
      return v.length < 3
        ? null
        : new Polygon({ vertices: v.map((p) => W(p)), color: CL_COL[k], fillOpacity: 0.15, strokeWidth: 0 });
    })
    .filter(Boolean);
}
const makeBisector = (cs) => {
  const [a, b] = bisectorSeg(cs[0], cs[1]);
  return dline(W(a), W(b), C.white, 2);
};
function assign(cs, pts = PTS) {
  const o = {};
  for (const n of Object.keys(pts)) o[n] = d2(pts[n], cs[0]) <= d2(pts[n], cs[1]) ? 0 : 1;
  return o;
}
const groups = (a) => [0, 1].map((k) => Object.keys(a).filter((n) => a[n] === k));
function kmeansHover(pts = PTS) {
  setHover(
    Object.keys(pts).map((n) => ({
      w: W(pts[n]),
      html: () => {
        let h = `<b>${n}</b> = (${pts[n]})`;
        if (S.centers) {
          const ds = S.centers.map((c) => d2(pts[n], c.p));
          h += ds
            .map(
              (d, i) =>
                `<div style="color:${CL_COL[i]}">d²(${n}, c<sub>${i ? 'red' : 'blue'}</sub>) = ${fmt(d)}${d === Math.min(...ds) ? ' ✓' : ''}</div>`,
            )
            .join('');
        }
        return h;
      },
    })),
  );
}
// right-hand point table: rows "A = (7, 9)" whose numbers can fly
const TAB_X = [1.45, 4.3],
  TAB_Y = [3.5, 2.95, 2.4];
async function buildTable() {
  S.tab = {};
  const all = [];
  for (let i = 0; i < 6; i++) {
    const n = NAMES[i];
    const r = await row(
      [n, '=', '(', { t: String(PTS[n][0]), k: 'x' }, ',', { t: String(PTS[n][1]), k: 'y' }, ')'],
      TAB_X[Math.floor(i / 3)],
      TAB_Y[i % 3],
      { size: 28, gap: 0.06 },
    );
    S.tab[n] = r;
    all.push(...r);
  }
  return all;
}
const tabColor = (n, c, s = 0.4) => S.tab[n].map((m) => recolor(m, c, s));
async function buildReadout(cs) {
  const r = [];
  for (let k = 0; k < 2; k++) {
    const [a, b] = cs[k].map((v) => fmt(v));
    r.push(
      await row(
        [k ? 'c_{\\text{red}}' : 'c_{\\text{blue}}', '=', '(', { t: a, k: 'x' }, ',', { t: b, k: 'y' }, ')'],
        TAB_X[k],
        1.7,
        { size: 28, color: CL_COL[k], gap: 0.06 },
      ),
    );
  }
  return r;
}
async function regionsBeat() {
  const cs = S.centers.map((c) => c.p);
  const regs = makeRegions(cs),
    bis = makeBisector(cs);
  const old = [...(S.regions || []), ...(S.bisector ? [S.bisector] : [])];
  scene.add(...regs);
  await play(
    old.map((m) => fadeOut(m, 0.4)),
    regs.map((r) => fadeIn(r, 0.6)),
    create(bis, 0.6),
  );
  S.regions = regs;
  S.bisector = bis;
  front();
}

// distance table for an assignment step (rows appear one by one; points recolor as they go)
async function assignTable(cs, y0) {
  const a = assign(cs);
  const cols = { n: 1.55, L: 3.05, R: 4.75, to: 6.25 };
  const hdr = [
    tex('\\text{point}', [cols.n, y0, 0], { size: 22, color: C.grey }),
    tex('d^2(\\cdot,\\,c_{\\text{blue}})', [cols.L, y0, 0], { size: 24, color: C.blue }),
    tex('d^2(\\cdot,\\,c_{\\text{red}})', [cols.R, y0, 0], { size: 24, color: C.red }),
    tex('\\to', [cols.to, y0, 0], { size: 24, color: C.grey }),
  ];
  await play(keep(hdr).map((m) => fadeIn(m, 0.4)));
  for (let i = 0; i < 6; i++) {
    const n = NAMES[i],
      y = y0 - 0.5 - i * 0.46;
    const dl = d2(PTS[n], cs[0]),
      dr = d2(PTS[n], cs[1]),
      w = a[n];
    const cells = keep([
      tex(n, [cols.n, y, 0], { size: 26 }),
      tex(fmt(dl), [cols.L, y, 0], { size: 26, color: w === 0 ? C.blue : C.dim }),
      tex(fmt(dr), [cols.R, y, 0], { size: 26, color: w === 1 ? C.red : C.dim }),
      tex(w ? '\\text{red}' : '\\text{blue}', [cols.to, y, 0], { size: 24, color: CL_COL[w] }),
    ]);
    const spokes = [0, 1].map((k) => dline(W(PTS[n]), W(cs[k]), CL_COL[k], k === w ? 3 : 1.5));
    await play(
      spokes.map((s) => create(s, 0.6)),
      cells.map((m) => fadeIn(m, 0.6)),
    );
    front();
    await play(
      colorPoint(n, CL_COL[w], 0.5),
      tabColor(n, CL_COL[w], 0.5),
      spokes.map((s) => fadeOut(s, 0.5)),
    );
  }
  return a;
}

// ════════════════════════════ HAC (sorted distance list) ════════════════════════════
const LEAF_ORDER = ['C', 'E', 'B', 'F', 'A', 'D'];
const DX = (i) => 3.45 + i * 0.64;
const DH = (h) => -2.25 + h * 1.22;
const LIST_X = -1.95,
  LIST_Y0 = 3.45,
  LIST_DY = 0.43;
const cid = (ms) => ms.slice().sort().join('');
const disp = (id) => (id.length === 1 ? id : `\\{${id.split('').join(',')}\\}`);
const pairKey = (p, q) => [p, q].sort().join('|');
async function makeListRow(p, q, v, y) {
  const r = await row(
    [
      { t: `d(${disp(p)},\\,${disp(q)})\\;=`, k: 'lhs' },
      { t: sqTex(v), k: 'val' },
    ],
    LIST_X,
    y,
    { size: 22, gap: 0.08 },
  );
  return { p, q, v, lhs: r[0], val: r[1], ms: r };
}
const rowSort = (a, b) => a.v - b.v || pairKey(a.p, a.q).localeCompare(pairKey(b.p, b.q));
function rowMove(r, y, s = 0.6) {
  return r.ms.map((m) => moveTo(m, [m.getCenter()[0], y, 0], s));
}
async function resortList(s = 0.7) {
  S.rows.sort(rowSort);
  await play(S.rows.map((r, i) => rowMove(r, LIST_Y0 - i * LIST_DY, s)));
}
const findRow = (p, q) => S.rows.find((r) => pairKey(r.p, r.q) === pairKey(p, q));
async function legend() {
  const ids = Object.keys(S.cl).sort((a, b) => b.length - a.length || a.localeCompare(b));
  const pieces = [{ t: '\\text{clusters:}', c: C.grey }, ...ids.map((id) => ({ t: disp(id), c: S.cl[id].col }))];
  const r = await row(pieces, -6.8, -1.75, { size: 24, gap: 0.22, maxW: 4.3 });
  const old = S.legend || [];
  S.legend = r;
  await play(
    old.map((m) => fadeOut(m, 0.3)),
    r.map((m) => fadeIn(m, 0.4)),
  );
}
// pick the smallest row: draw the link, build the dendrogram U, send the number to the dendrogram
async function hacMerge(col) {
  const top = S.rows[0];
  const A = S.cl[top.p],
    B = S.cl[top.q];
  // which actual point pair realises this distance (single linkage)
  let best = null;
  for (const a of top.p)
    for (const b of top.q) {
      const d = d2(PTS[a], PTS[b]);
      if (!best || d < best[2]) best = [a, b, d];
    }
  const h = Math.sqrt(top.v);
  const hl = new Rectangle({
    width: top.lhs.getWidth() + top.val.getWidth() + 0.3,
    height: 0.38,
    color: C.yellow,
    fillOpacity: 0,
    strokeWidth: 2,
  });
  hl.moveTo([LIST_X + (top.lhs.getWidth() + top.val.getWidth() + 0.08) / 2, top.lhs.getCenter()[1], 0]);
  const edge = line(W(PTS[best[0]]), W(PTS[best[1]]), C.yellow, 4);
  await play(
    create(hl, 0.4),
    top.ms.map((m) => recolor(m, C.yellow, 0.3)),
    create(edge, 0.5),
  );
  // dendrogram
  const segs = [
    line([A.x, DH(A.h), 0], [A.x, DH(h), 0], col, 3),
    line([B.x, DH(B.h), 0], [B.x, DH(h), 0], col, 3),
    line([A.x, DH(h), 0], [B.x, DH(h), 0], col, 3),
  ];
  const lab = tex(sqTex(top.v), [(A.x + B.x) / 2 + 0.28, DH(h) + 0.2, 0], { size: 20, color: col });
  const members = (top.p + top.q).split('');
  await play(
    segs.slice(0, 2).map((s) => create(s, 0.45)),
    members.flatMap((n) => colorPoint(n, col, 0.4)),
    members.map((n) => recolor(S.leaves[n], col, 0.4)),
    [...(A.parts || []), ...(B.parts || [])].map((m) => recolor(m, col, 0.4)),
  );
  await fly([[top.val, lab]], 0.7, [create(segs[2], 0.5)]);
  // retire the top row
  await play(
    top.ms.map((m) => fadeOut(m, 0.35)),
    fadeOut(hl, 0.35),
    fadeOut(edge, 0.4),
  );
  S.rows.shift();
  const id = cid(members);
  delete S.cl[top.p];
  delete S.cl[top.q];
  S.cl[id] = { x: (A.x + B.x) / 2, h, col, parts: [...(A.parts || []), ...(B.parts || []), ...segs, lab] };
  S.lastMerge = { id, p: top.p, q: top.q };
  front();
  await resortList(0.5);
  await legend();
}
// recompute d(new cluster, X) = min(d(P,X), d(Q,X)) for every other cluster X, through a work line
async function hacUpdate() {
  const { id, p, q } = S.lastMerge;
  const others = Object.keys(S.cl)
    .filter((k) => k !== id)
    .sort((a, b) => Math.min(findRow(p, a).v, findRow(q, a).v) - Math.min(findRow(p, b).v, findRow(q, b).v));
  for (const x of others) {
    const r1 = findRow(p, x),
      r2 = findRow(q, x);
    const v = Math.min(r1.v, r2.v);
    const work = await row(
      [
        `d(${disp(id)},\\,${disp(x)})`,
        '=',
        '\\min\\big(',
        { t: sqTex(r1.v), k: 'a', c: C.yellow },
        ',',
        { t: sqTex(r2.v), k: 'b', c: C.yellow },
        '\\big)',
        '=',
        { t: sqTex(v), k: 'v', c: C.yellow },
      ],
      -6.8,
      -3.45,
      { size: 26, gap: 0.08 },
    );
    const slots = [work.byKey('a'), work.byKey('b')],
      res = work.byKey('v');
    const skel = work.filter((m) => !slots.includes(m) && m !== res);
    await play(
      skel.map((m) => fadeIn(m, 0.3)),
      [r1, r2].flatMap((r) => r.ms.map((m) => recolor(m, C.yellow, 0.3))),
    );
    await fly(
      [
        [r1.val, slots[0]],
        [r2.val, slots[1]],
      ],
      0.6,
    );
    await play(write(res, 0.4));
    // new compact row replaces the two old ones (sits where the smaller one was)
    const keepRow = r1.v <= r2.v ? r1 : r2;
    const nr = await makeListRow(id, x, v, keepRow.lhs.getCenter()[1]);
    const nrSkel = nr.lhs;
    await play(
      r1.ms.map((m) => fadeOut(m, 0.35)),
      r2.ms.map((m) => fadeOut(m, 0.35)),
      fadeIn(nrSkel, 0.4),
    );
    await fly([[res, nr.val]], 0.6);
    S.rows = S.rows.filter((r) => r !== r1 && r !== r2);
    S.rows.push(nr);
    await play(work.map((m) => fadeOut(m, 0.3)));
    work.forEach((m) => scene.remove(m));
  }
  await resortList(0.7);
  setListHover();
}
function setListHover() {
  distHover((n) => {
    const id = Object.keys(S.cl).find((k) => k.includes(n));
    return id && id.length > 1
      ? `<div class="tt-sub">in cluster ${disp(id).replace(/\\\{|\\\}/g, (s) => (s === '\\{' ? '{' : '}'))}</div>`
      : '';
  });
}

// ════════════════════════════ 1-D (Q3c) ════════════════════════════
const X1 = (x) => -5.5 + x * 1.1;
async function oneD(init, yb, caseTex, beats) {
  SLOW = 2;
  try {
    return await oneDInner(init, yb, caseTex, beats);
  } finally {
    SLOW = 1;
  }
}
async function oneDInner(init, yb, caseTex, beats) {
  const tag = tex(caseTex, [-4.6, yb + 1.25, 0], { size: 28, color: C.grey });
  const axis = line([X1(-1), yb, 0], [X1(11), yb, 0], C.white, 2);
  const ticks = [];
  for (let i = 0; i <= 10; i++)
    ticks.push(
      line([X1(i), yb - 0.1, 0], [X1(i), yb + 0.1, 0], C.white, 2),
      tex(String(i), [X1(i), yb - 0.38, 0], { size: 22 }),
    );
  const vals = [0, 4, 10];
  const dots = vals.map((v) => new Dot({ point: [X1(v), yb, 0], radius: 0.13, color: C.white }));
  let cs = [...init];
  const cen = cs.map((c, i) => {
    const s = new Square({ sideLength: 0.28, color: CL_COL[i], fillOpacity: 1, strokeWidth: 3 });
    s.rotate(Math.PI / 4);
    s.moveTo([X1(c), yb + 0.55, 0]);
    return s;
  });
  await play(
    write(tag, 0.5),
    create(axis, 0.5),
    ticks.map((t) => fadeIn(t, 0.4)),
    dots.map((d) => fadeIn(d, 0.4)),
    cen.map((c) => fadeIn(c, 0.4)),
  );
  let note = null;
  const say = async (latex, col = C.white) => {
    const t = tex(latex, [2.3, yb + 1.25, 0], { size: 28, color: col });
    await play(note ? fadeOut(note, 0.3) : null, write(t, 0.6));
    note = t;
    await pause(0.6);
  };
  for (const b of beats) {
    if (b.say) await say(b.say, b.col);
    if (b.assign) await play(dots.map((d, i) => recolor(d, CL_COL[b.assign[i]], 0.4)));
    if (b.move) {
      await play(cen.map((c, k) => moveTo(c, [X1(b.move[k]), yb + 0.55, 0], 0.7)));
      cs = b.move;
    }
  }
  setHover([
    ...hoverItems,
    ...vals.map((v) => ({
      w: [X1(v), yb, 0],
      html: () =>
        `x = ${v}<br>distance to centers: ${cs.map((c, k) => `<span style="color:${CL_COL[k]}">${Math.abs(v - c)}</span>`).join(' / ')}`,
    })),
  ]);
}

// ════════════════════════════ sections ════════════════════════════
// The clustering tabs (the PCA tabs come later, after their helpers).
const CLUSTERING_SECTIONS = [
  {
    id: 'kmeans',
    name: 'K-Means',
    group: 'Clustering',
    steps: [
      {
        cap: 'Six points, $K = 2$ clusters.',
        run: async () => {
          resetState();
          await showPlot();
          const t = await buildTable();
          await play(t.map((m) => fadeIn(m, 0.5)));
          await play(create(line([1.25, 1.25, 0], [6.85, 1.25, 0], C.dim, 1), 0.4));
          kmeansHover();
        },
      },
      {
        cap: 'Start the two centers at $(3, 3)$ and $(10, 10)$.',
        run: async () => {
          S.centers = [makeCenter([3, 3], C.blue, 'c_{\\text{blue}}'), makeCenter([10, 10], C.red, 'c_{\\text{red}}')];
          S.readout = await buildReadout([
            [3, 3],
            [10, 10],
          ]);
          await play(
            S.centers.flatMap((c) => [fadeIn(c.shape, 0.5), write(c.label, 0.5)]),
            S.readout.flat().map((m) => fadeIn(m, 0.5)),
          );
          if (!FAST) await play(S.centers.map((c) => new Flash(c.shape, { color: c.color, duration: 0.5 })));
          kmeansHover();
        },
      },
      {
        cap: '<b>Assign</b>: find whether B is closer to $c_{\\text{blue}}$ or $c_{\\text{red}}$.',
        run: async () => {
          const hdr = keep(await texL('d^2 = (x_1 - c_1)^2 + (x_2 - c_2)^2', 1.4, 0.8, { size: 26, color: C.grey }));
          await play(write(hdr[0], 0.6));
          const lines = [];
          for (let k = 0; k < 2; k++) {
            const c = S.centers[k].p,
              col = CL_COL[k];
            const r = await row(
              [
                { t: `d^2(B, c_{\\text{${k ? 'red' : 'blue'}}})`, c: col },
                '=',
                '(',
                { t: '4', k: 'bx' },
                '-',
                { t: String(c[0]), k: 'cx' },
                ')^2',
                '+',
                '(',
                { t: '4', k: 'by' },
                '-',
                { t: String(c[1]), k: 'cy' },
                ')^2',
                '=',
                { t: String(d2(PTS.B, c)), k: 'v', c: col },
              ],
              1.4,
              0.05 - k * 0.7,
              { size: 28, gap: 0.05, maxW: 5.5 },
            );
            keep(r);
            const slots = ['bx', 'by', 'cx', 'cy'].map((kk) => r.byKey(kk));
            const skel = r.filter((m) => !slots.includes(m) && m !== r.byKey('v'));
            // dashed spoke from B to the center, labelled with its length d = sqrt(d^2)
            const spoke = dline(W(PTS.B), W(c), col, 3);
            const d = Math.sqrt(d2(PTS.B, c)),
              mid = [(PTS.B[0] + c[0]) / 2, (PTS.B[1] + c[1]) / 2];
            const dl = tex(
              `d = \\sqrt{${d2(PTS.B, c)}} \\approx ${f2(d)}`,
              [W(mid)[0] + (k ? 0.95 : 0.75), W(mid)[1] - (k ? 0.3 : 0.35), 0],
              { size: 20, color: col },
            );
            keep(spoke, dl);
            S.spokes = S.spokes || [];
            S.spokes[k] = spoke;
            S.spokeLab = S.spokeLab || [];
            S.spokeLab[k] = dl;
            await play(
              skel.map((m) => fadeIn(m, 0.3)),
              create(spoke, 0.5),
              fadeIn(dl, 0.5),
            );
            front();
            await fly(
              [
                [S.tab.B.byKey('x'), slots[0]],
                [S.tab.B.byKey('y'), slots[1]],
                [S.readout[k].byKey('x'), slots[2]],
                [S.readout[k].byKey('y'), slots[3]],
              ],
              0.7,
            );
            await play(write(r.byKey('v'), 0.4));
            lines.push(r);
          }
          const concl = keep(
            await texL('2 < 72 \\;\\Rightarrow\\; B \\text{ joins blue}', 1.4, -1.5, { size: 28, color: C.blue }),
          );
          // the losing spoke fades; B takes the winning center's color
          await play(write(concl[0], 0.6), recolor(S.spokes[1], C.dim, 0.5), recolor(S.spokeLab[1], C.grey, 0.5));
          await play(colorPoint('B', C.blue), tabColor('B', C.blue));
          if (!FAST) await play(new Flash(S.pts.B.dot, { color: C.blue, duration: 0.6 }));
          kmeansHover();
        },
      },
      {
        cap: '<b>Assign</b> every point the same way.',
        sub: 'The smaller distance is in color; the larger one is greyed out.',
        run: async () => {
          await clearWork();
          const hdr = keep(await texL('d^2 = (x_1 - c_1)^2 + (x_2 - c_2)^2', 1.4, 0.8, { size: 26, color: C.grey }));
          scene.add(hdr[0]);
          await assignTable(
            S.centers.map((c) => c.p),
            0.25,
          );
          const sum = keep(
            await row(
              [
                { t: '\\text{blue} = \\{B, C, E, F\\}', c: C.blue },
                { t: '\\text{red} = \\{A, D\\}', c: C.red },
              ],
              1.4,
              -3.55,
              { size: 26, gap: 0.5 },
            ),
          );
          await play(sum.map((m) => write(m, 0.5)));
          await regionsBeat();
          kmeansHover();
        },
      },
      {
        cap: '<b>Update</b>: each center moves to the average of its points.',
        ans: 'New centers: $c_{\\text{blue}} = (3, 4)$, $c_{\\text{red}} = (8, 9)$',
        run: async () => {
          await clearWork();
          const g = groups(assign(S.centers.map((c) => c.p)));
          const nc = g.map((ns) => mean(ns));
          let y = 0.8;
          const results = [];
          for (let k = 0; k < 2; k++) {
            const ns = g[k],
              col = CL_COL[k],
              nm = k ? 'c_{\\text{red}}' : 'c_{\\text{blue}}';
            const head = keep(
              await texL(`${nm} = \\text{average of } ${ns.join(', ')}`, 1.4, y, { size: 26, color: col }),
            );
            await play(write(head[0], 0.5));
            y -= 0.62;
            const res = [];
            for (const ax of ['x', 'y']) {
              const pieces = [{ t: ax === 'x' ? 'x_1:' : 'x_2:', c: C.grey }, `\\tfrac{1}{${ns.length}}\\big(`];
              ns.forEach((n, i) => {
                if (i) pieces.push('+');
                pieces.push({ t: String(PTS[n][ax === 'x' ? 0 : 1]), k: n, c: col });
              });
              pieces.push('\\big)', '=', { t: fmt(nc[k][ax === 'x' ? 0 : 1]), k: 'v', c: C.yellow });
              const r = keep(await row(pieces, 1.4, y, { size: 28, gap: 0.07 }));
              const slots = ns.map((n) => r.byKey(n));
              await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
              await fly(
                ns.map((n) => [S.tab[n].byKey(ax), r.byKey(n)]),
                0.8,
              );
              await play(write(r.byKey('v'), 0.4));
              res.push(r.byKey('v'));
              y -= 0.6;
            }
            results.push(res);
            y -= 0.15;
          }
          // results fly up into the center readout while the diamonds move
          const newRO = await buildReadout(nc);
          if (S.regions)
            await play(
              S.regions.map((r) => fadeOut(r, 0.4)),
              fadeOut(S.bisector, 0.4),
            );
          S.regions = null;
          S.bisector = null;
          const pairs = [];
          for (let k = 0; k < 2; k++) {
            pairs.push([results[k][0], newRO[k].byKey('x')], [results[k][1], newRO[k].byKey('y')]);
          }
          const f = flyAnims(pairs, 0.9);
          await play(
            f.anims,
            S.readout.flat().map((m) => fadeOut(m, 0.4)),
            S.centers.flatMap((c, k) => [moveTo(c.shape, W(nc[k]), 0.9), moveTo(c.label, cLabelPos(nc[k]), 0.9)]),
          );
          f.done();
          scene.add(...newRO.flat());
          S.readout = newRO;
          S.centers.forEach((c, k) => {
            c.p = nc[k];
          });
          kmeansHover();
        },
      },
      {
        cap: '<b>Assign</b> again with the new centers.',
        ans: 'Blue cluster is still B, C, E, F, so 0 points change: converged',
        run: async () => {
          await clearWork();
          const hdr = keep(await texL('d^2 = (x_1 - c_1)^2 + (x_2 - c_2)^2', 1.4, 0.8, { size: 26, color: C.grey }));
          scene.add(hdr[0]);
          await assignTable(
            S.centers.map((c) => c.p),
            0.25,
          );
          const sum = keep(
            await texL('\\text{no point changed} \\;\\Rightarrow\\; \\text{converged}', 1.4, -3.55, {
              size: 28,
              color: C.green,
            }),
          );
          await play(write(sum[0], 0.6));
          await regionsBeat();
          kmeansHover();
        },
      },
    ],
  },
  {
    id: 'init',
    name: 'Initialization',
    group: 'Clustering',
    steps: [
      {
        cap: 'Data $\\{0, 4, 10\\}$, $K=2$. Start the centers at 0 and 10.',
        ans: '→ {0, 4} and {10}',
        run: async () => {
          resetState();
          await play(write(tex('\\{0,\\ 4,\\ 10\\},\\quad K = 2', [0, 3.5, 0], { size: 38 }), 0.6));
          await oneD([0, 10], 1.35, '\\text{start at } 0,\\ 10', [
            { say: '|4-0| = 4 \\;<\\; |4-10| = 6 \\;\\Rightarrow\\; 4 \\to \\text{blue}', assign: [0, 0, 1] },
            {
              say: 'c_{\\text{blue}} = \\tfrac{0+4}{2} = 2, \\quad c_{\\text{red}} = \\tfrac{10}{1} = 10',
              move: [2, 10],
            },
            { say: '|4-2| = 2 \\;<\\; |4-10| = 6 \\;\\Rightarrow\\; \\text{no change}' },
            { say: '\\text{result: } \\{0, 4\\},\\ \\{10\\}', col: C.yellow },
          ]);
        },
      },
      {
        cap: 'Same data, start at 0 and 4. The result differs.',
        sub: 'K-Means depends on where it starts. Hierarchical clustering has no random start, so it always gives the same result.',
        ans: '→ {0} and {4, 10}',
        run: async () => {
          await oneD([0, 4], -2.1, '\\text{start at } 0,\\ 4', [
            { say: '|10-4| = 6 \\;<\\; |10-0| = 10 \\;\\Rightarrow\\; 10 \\to \\text{red}', assign: [0, 1, 1] },
            {
              say: 'c_{\\text{blue}} = \\tfrac{0}{1} = 0, \\quad c_{\\text{red}} = \\tfrac{4+10}{2} = 7',
              move: [0, 7],
            },
            { say: '|4-7| = 3 \\;<\\; |4-0| = 4 \\;\\Rightarrow\\; \\text{no change}' },
            { say: '\\text{result: } \\{0\\},\\ \\{4, 10\\}', col: C.yellow },
          ]);
        },
      },
    ],
  },
  {
    id: 'hierarchical',
    name: 'Hierarchical clustering',
    group: 'Clustering',
    steps: [
      {
        cap: 'Write down all 15 pairwise distances…',
        sub: 'Start: every point is its own cluster.',
        run: async () => {
          resetState(LAYOUT_SMALL);
          await showPlot();
          // dendrogram frame
          const x0 = 3.0,
            dax = [line([x0, DH(0), 0], [x0, DH(4.6), 0], C.white, 2)];
          for (let h = 0; h <= 4; h++)
            dax.push(
              line([x0 - 0.07, DH(h), 0], [x0 + 0.07, DH(h), 0], C.white, 2),
              tex(String(h), [x0 - 0.25, DH(h), 0], { size: 16 }),
            );
          dax.push(tex('\\text{dendrogram}', [3.0, 3.7, 0], { size: 22, color: C.grey }));
          S.leaves = {};
          LEAF_ORDER.forEach((n, i) => {
            S.leaves[n] = tex(n, [DX(i), DH(0) - 0.25, 0], { size: 22 });
          });
          await play(
            dax.map((m) => fadeIn(m, 0.4)),
            Object.values(S.leaves).map((t) => fadeIn(t, 0.4)),
          );
          S.cl = {};
          LEAF_ORDER.forEach((n, i) => {
            S.cl[n] = { x: DX(i), h: 0, col: C.white };
          });
          // all pairs, in alphabetical order first
          S.rows = [];
          const pairs = [];
          for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) pairs.push([NAMES[i], NAMES[j]]);
          for (let i = 0; i < pairs.length; i++)
            S.rows.push(
              await makeListRow(
                pairs[i][0],
                pairs[i][1],
                d2(PTS[pairs[i][0]], PTS[pairs[i][1]]),
                LIST_Y0 - i * LIST_DY,
              ),
            );
          await play(S.rows.map((r) => r.ms.map((m) => fadeIn(m, 0.5))));
          await legend();
          setListHover();
        },
      },
      {
        cap: '…and <b>sort</b> them, smallest first.',
        sub: 'Single linkage always merges whatever is at the top of this list.',
        run: async () => {
          await resortList(1.1);
        },
      },
      {
        cap: 'Merge 1: the top row is E–B, so merge E and B.',
        run: async () => {
          await hacMerge(C.green);
        },
      },
      {
        cap: 'Update: distance from {B,E} to each other cluster.',
        sub: 'Single linkage: take the <i>smaller</i> of the two old distances. Then re-sort.',
        run: async () => {
          await hacUpdate();
        },
      },
      {
        cap: 'Merge 2: top row is {B,E}–F.',
        run: async () => {
          await hacMerge(C.green);
        },
      },
      {
        cap: 'Update distances to {B,E,F}, re-sort.',
        run: async () => {
          await hacUpdate();
        },
      },
      {
        cap: 'Merge 3: top row is A–D (2), ahead of {B,E,F}–C ($\\sqrt{10}$).',
        ans: 'After 3 merges: 3 clusters {B, E, F}, {C}, {A, D}',
        run: async () => {
          await hacMerge(C.purple);
        },
      },
      {
        cap: 'Update distances to {A,D}, re-sort.',
        run: async () => {
          await hacUpdate();
        },
      },
      {
        cap: 'Merge 4: C joins {B,E,F} at $\\sqrt{10}$. Update.',
        run: async () => {
          await hacMerge(C.green);
          await hacUpdate();
        },
      },
      {
        cap: 'Merge 5, then <b>cut</b> the dendrogram to choose $K$.',
        sub: 'Cutting at height 2.5 gives 3 clusters.',
        run: async () => {
          await hacMerge(C.teal);
          const cut = dline([3.0, DH(2.5), 0], [DX(5) + 0.3, DH(2.5), 0], C.yellow, 3);
          const lab = tex('K = 3', [DX(3.5), DH(2.5) + 0.22, 0], { size: 22, color: C.yellow });
          await play(create(cut, 0.6), write(lab, 0.5));
          const parts = [
            [['B', 'E', 'F'], C.green],
            [['C'], C.gold],
            [['A', 'D'], C.purple],
          ];
          await play(
            parts.map(([ns, col]) => ns.flatMap((n) => [...colorPoint(n, col, 0.5), recolor(S.leaves[n], col, 0.5)])),
          );
        },
      },
    ],
  },
  {
    id: 'linkage',
    name: 'Linkage & silhouette',
    group: 'Clustering',
    steps: [
      {
        cap: 'To get the distance between two clusters, list the distance between every pair of points across them. <b>Complete linkage</b> uses the largest one.',
        run: async () => {
          resetState();
          await showPlot(false);
          const g1 = ['B', 'C', 'E'],
            g2 = ['A', 'D', 'F'];
          await play(
            g1.flatMap((n) => colorPoint(n, C.blue)),
            g2.flatMap((n) => colorPoint(n, C.red)),
          );
          const cx = { A: 3.0, D: 4.5, F: 6.0 },
            ry = { B: 2.75, C: 2.05, E: 1.35 };
          const hdr = keep([
            tex('d', [1.7, 3.45, 0], { size: 26, color: C.grey }),
            ...g2.map((q) => tex(q, [cx[q], 3.45, 0], { size: 28, color: C.red })),
            ...g1.map((p) => tex(p, [1.7, ry[p], 0], { size: 28, color: C.blue })),
          ]);
          await play(hdr.map((m) => fadeIn(m, 0.4)));
          S.cells = {};
          for (const p of g1) {
            const ls = g2.map((q) => line(W(PTS[p]), W(PTS[q]), C.grey, 1.5));
            S.xl = S.xl || {};
            g2.forEach((q, j) => {
              S.xl[p + q] = ls[j];
            });
            const cells = g2.map((q) => {
              const t = tex(sqTex(d2(PTS[p], PTS[q])), [cx[q], ry[p], 0], { size: 28 });
              S.cells[p + q] = t;
              return t;
            });
            keep(ls, cells);
            await play(
              ls.map((l) => create(l, 0.45)),
              cells.map((m) => fadeIn(m, 0.45)),
            );
            front();
          }
          // the max
          const box = new Rectangle({ width: 0.95, height: 0.5, color: C.yellow, fillOpacity: 0, strokeWidth: 3 });
          box.moveTo(S.cells.CD.getCenter());
          const far = line(W(PTS.C), W(PTS.D), C.yellow, 5);
          keep(box, far);
          await play(create(box, 0.5), recolor(S.cells.CD, C.yellow), create(far, 0.6));
          front();
          const r = keep(
            await row(
              [
                '\\text{complete linkage}',
                '=',
                '\\max',
                '=',
                { t: '\\sqrt{117}', k: 'v', c: C.yellow },
                '\\approx',
                { t: '10.82', c: C.yellow },
              ],
              1.4,
              0.35,
              { size: 30 },
            ),
          );
          await play(r.filter((m) => m !== r.byKey('v')).map((m) => fadeIn(m, 0.4)));
          await fly([[S.cells.CD, r.byKey('v')]], 0.8);
          distHover();
        },
      },
      {
        cap: '<b>Single linkage</b> uses the smallest of these distances. <b>Average linkage</b> uses the average of all of them. <b>Complete linkage</b> uses the largest.',
        run: async () => {
          const order = ['BA', 'BD', 'BF', 'CA', 'CD', 'CF', 'EA', 'ED', 'EF'];
          const val = (k) => Math.sqrt(d2(PTS[k[0]], PTS[k[1]]));
          // single: the smallest cell
          const box2 = new Rectangle({ width: 0.75, height: 0.5, color: C.green, fillOpacity: 0, strokeWidth: 3 });
          box2.moveTo(S.cells.BF.getCenter());
          const near = line(W(PTS.B), W(PTS.F), C.green, 5);
          keep(box2, near);
          await play(create(box2, 0.5), recolor(S.cells.BF, C.green), create(near, 0.6));
          front();
          const r2 = keep(
            await row(
              [
                { t: '\\text{single linkage}', c: C.green },
                '=',
                '\\min',
                '=',
                { t: '\\sqrt{2}', k: 'v', c: C.green },
                '\\approx',
                { t: '1.41', k: 'n', c: C.green },
              ],
              1.4,
              -0.5,
              { size: 30 },
            ),
          );
          await play(r2.filter((m) => m !== r2.byKey('v')).map((m) => fadeIn(m, 0.4)));
          await fly([[S.cells.BF, r2.byKey('v')]], 0.8);
          // average: every cell counts once
          // two lines, so all nine terms stay readable
          const avg = order.reduce((t, k) => t + val(k), 0) / 9;
          const pa = [{ t: '\\text{average linkage}', c: C.gold }, '=', '\\tfrac19\\big('],
            pb = ['+'];
          order.forEach((k, i) => {
            const P = i < 4 ? pa : pb;
            if (i && i !== 4) P.push('+');
            P.push({ t: sqTex(d2(PTS[k[0]], PTS[k[1]])), k });
          });
          pb.push('\\big)', '\\approx', { t: f2(avg), k: 'v', c: C.gold });
          const ra = await row(pa, 1.4, -1.3, { size: 28, gap: 0.05, maxW: 5.7 }),
            rb = await row(pb, 1.9, -1.95, { size: 28, gap: 0.05, maxW: 4.9 });
          const r3 = keep([...ra, ...rb]);
          r3.byKey = (k) => r3.find((m) => m._key === k);
          const sl = order.map((k) => r3.byKey(k));
          await play(
            r3.filter((m) => !sl.includes(m) && m !== r3.byKey('v')).map((m) => fadeIn(m, 0.3)),
            order.map((k) => recolor(S.xl[k], C.gold, 0.6)),
          );
          await fly(
            order.map((k, i) => [S.cells[k], sl[i]]),
            1.0,
          );
          await play(
            write(r3.byKey('v'), 0.4),
            order.map((k) => recolor(S.xl[k], C.grey, 0.6)),
          );
          front();
          // the three summaries always come in this order
          const cmp = keep(
            await row(
              [
                { t: '1.41', k: 'a', c: C.green },
                '\\le',
                { t: f2(avg), k: 'b', c: C.gold },
                '\\le',
                { t: '10.82', k: 'c', c: C.yellow },
              ],
              1.4,
              -2.85,
              { size: 30, gap: 0.12 },
            ),
          );
          await play(cmp.filter((m) => !['a', 'b', 'c'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
          const cRow = S.work.find((m) => m.getLatex && m.getLatex().trim() === '10.82');
          await fly(
            [
              [r2.byKey('n'), cmp.byKey('a')],
              [r3.byKey('v'), cmp.byKey('b')],
              ...(cRow ? [[cRow, cmp.byKey('c')]] : []),
            ],
            0.8,
          );
          if (!cRow) scene.add(cmp.byKey('c'));
          distHover();
        },
      },
      {
        cap: 'Silhouette of F: average distance to its own cluster ($a$) vs. to the other cluster ($b$).',
        ans: '$S \\approx -0.41 < 0$ → F is closer to the other cluster; probably misassigned',
        run: async () => {
          await clearWork();
          const own = ['A', 'D'],
            other = ['B', 'C', 'E'];
          const segLab = (n, col, off) => {
            const m = [(PTS.F[0] + PTS[n][0]) / 2, (PTS.F[1] + PTS[n][1]) / 2];
            return tex(sqTex(d2(PTS.F, PTS[n])), [X(m[0]) + off[0], Y(m[1]) + off[1], 0], { size: 26, color: col });
          };
          const offs = { A: [-0.45, 0.05], D: [0.38, -0.25], B: [0.4, -0.12], C: [-0.6, 0.48], E: [-0.25, 0.36] };
          // A
          const lsA = own.map((n) => line(W(PTS.F), W(PTS[n]), C.red, 3)),
            labA = own.map((n) => segLab(n, C.red, offs[n]));
          keep(lsA, labA);
          await play(
            lsA.map((l) => create(l, 0.5)),
            labA.map((l) => write(l, 0.5)),
          );
          front();
          const rA = keep(
            await row(
              [
                { t: 'a', c: C.red },
                '=',
                '\\tfrac12\\big(',
                { t: '\\sqrt{20}', k: 'A', c: C.red },
                '+',
                { t: '\\sqrt{32}', k: 'D', c: C.red },
                '\\big)',
                '\\approx',
                { t: '5.06', k: 'v', c: C.red },
              ],
              1.4,
              2.9,
              { size: 30 },
            ),
          );
          await play(rA.filter((m) => !['A', 'D', 'v'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
          await fly(
            [
              [labA[0], rA.byKey('A')],
              [labA[1], rA.byKey('D')],
            ],
            0.8,
          );
          await play(write(rA.byKey('v'), 0.4));
          // B
          const lsB = other.map((n) => line(W(PTS.F), W(PTS[n]), C.blue, 3)),
            labB = other.map((n) => segLab(n, C.blue, offs[n]));
          keep(lsB, labB);
          await play(
            lsB.map((l) => create(l, 0.5)),
            labB.map((l) => write(l, 0.5)),
          );
          front();
          const rB = keep(
            await row(
              [
                { t: 'b', c: C.blue },
                '=',
                '\\tfrac13\\big(',
                { t: '\\sqrt{2}', k: 'B', c: C.blue },
                '+',
                { t: '\\sqrt{29}', k: 'C', c: C.blue },
                '+',
                { t: '\\sqrt{5}', k: 'E', c: C.blue },
                '\\big)',
                '\\approx',
                { t: '3.01', k: 'v', c: C.blue },
              ],
              1.4,
              1.9,
              { size: 30 },
            ),
          );
          await play(rB.filter((m) => !['B', 'C', 'E', 'v'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
          await fly(
            [
              [labB[0], rB.byKey('B')],
              [labB[1], rB.byKey('C')],
              [labB[2], rB.byKey('E')],
            ],
            0.8,
          );
          await play(write(rB.byKey('v'), 0.4));
          // S
          const def = keep(await texL('S = \\dfrac{b - a}{\\max(a,\\,b)}', 1.4, 0.65, { size: 30 }));
          await play(write(def[0], 0.6));
          const rS = keep(
            await row(
              [
                'S',
                '=',
                '\\big(',
                { t: '3.01', k: 'b', c: C.blue },
                '-',
                { t: '5.06', k: 'a', c: C.red },
                '\\big)',
                '/',
                { t: '5.06', k: 'm', c: C.red },
                '\\approx',
                { t: '-0.41', k: 'v', c: C.yellow },
              ],
              1.4,
              -0.45,
              { size: 32 },
            ),
          );
          await play(rS.filter((m) => !['a', 'b', 'm', 'v'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
          await fly(
            [
              [rB.byKey('v'), rS.byKey('b')],
              [rA.byKey('v'), rS.byKey('a')],
              [rA.byKey('v'), rS.byKey('m')],
            ],
            0.8,
          );
          await play(write(rS.byKey('v'), 0.5));
          const note = keep(await texL('b < a \\;\\Rightarrow\\; S < 0', 1.4, -1.45, { size: 30, color: C.yellow }));
          await play(write(note[0], 0.5), indicate(S.pts.F.dot));
          S.silF = { a: rA.byKey('v'), b: rB.byKey('v'), s: rS.byKey('v') };
        },
      },
      {
        cap: 'Repeat the same recipe for <b>every</b> point.',
        run: async () => {
          const groups = [
            ['B', 'C', 'E'],
            ['A', 'D', 'F'],
          ];
          await silTable(groups, true);
        },
      },
      {
        cap: 'Build the <b>silhouette plot</b>: one bar per point, grouped by cluster.',
        sub: 'The red dotted line is the average silhouette score.',
        ans: 'F is the only negative bar: the plot flags it as probably misassigned',
        run: async () => {
          await silPlot(
            [
              ['B', 'C', 'E'],
              ['A', 'D', 'F'],
            ],
            [C.blue, C.red],
          );
        },
      },
      {
        cap: 'Compare: move F to the blue cluster (the K-Means result).',
        sub: 'A higher average silhouette score means a better clustering.',
        run: async () => {
          const before = S.silMean;
          await clearWork();
          resetState();
          await showPlot(false);
          const groups = [
            ['B', 'C', 'E', 'F'],
            ['A', 'D'],
          ];
          await play(
            groups[0].flatMap((n) => colorPoint(n, C.blue)),
            groups[1].flatMap((n) => colorPoint(n, C.red)),
          );
          await silTable(groups, false);
          await silPlot(groups, [C.blue, C.red], before);
        },
      },
    ],
  },
  {
    id: 'playground',
    name: 'K-Means playground',
    group: 'Clustering',
    steps: [
      {
        cap: 'Drag the centers or the points, then press <b>Iterate</b> until it converges.',
        sub: 'Try different starting centers and compare the inertia of the results.',
        sandbox: true,
        run: async () => {
          resetState();
          S.kp = JSON.parse(JSON.stringify(KP_PTS));
          await showPlot(!FAST, S.kp);
          S.centers = [makeCenter([3, 3], C.blue, 'c_{\\text{blue}}'), makeCenter([10, 10], C.red, 'c_{\\text{red}}')];
          scene.add(...S.centers.flatMap((c) => [c.shape, c.label]));
          S.draggables = Object.keys(S.kp).map((n) => ({
            w: () => W(S.kp[n]),
            move: (wx, wy) => {
              S.kp[n] = toGrid(wx, wy);
              S.pts[n].dot.moveTo(W(S.kp[n]));
              S.pts[n].label.moveTo(labelPos2(n, S.kp[n]));
              sandboxRedraw();
              setStatus('');
            },
          }));
          S.sandbox = true;
          sandboxRedraw();
        },
      },
    ],
  },
];

// ════════════════════════════ shared: live HTML overlay + generic dragging ════════════════════════════
const liveEl = document.getElementById('live');
function live(html, box = { left: '59%', top: '3%', width: '39%' }) {
  if (!liveEl) return;
  if (html == null) {
    liveEl.style.display = 'none';
    liveEl.innerHTML = '';
    return;
  }
  Object.assign(liveEl.style, {
    display: 'block',
    left: box.left,
    top: box.top,
    width: box.width,
    right: 'auto',
    bottom: 'auto',
  });
  liveEl.innerHTML = html;
  try {
    renderMathInElement(liveEl, KOPTS);
  } catch (e) {
    /* ignore */
  }
}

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
    for (let i = 0; i < clusters.length; i++)
      for (let j = i + 1; j < clusters.length; j++) {
        const r = cd(clusters[i], clusters[j]);
        if (!best || r.d < best.d - 1e-12) best = { i, j, ...r };
      }
    const A = clusters[best.i],
      B = clusters[best.j];
    const M = { id: A.id + B.id, members: [...A.members, ...B.members], h: best.d, kids: [A, B], via: best.via };
    merges.push(M);
    clusters = clusters.filter((c) => c !== A && c !== B);
    clusters.push(M);
  }
  const root = clusters[0];
  const order = [];
  const walk = (c) => {
    if (!c.kids) order.push(c.id);
    else c.kids.forEach(walk);
  };
  walk(root);
  return { merges, root, order };
}
function hpRedraw() {
  const st = S.hp;
  const { merges, root, order } = hacCompute(st.pts, st.linkage);
  // scatter
  for (const n of NAMES) {
    S.pts[n].dot.moveTo(W(st.pts[n]));
    S.pts[n].label.moveTo(labelPos2(n, st.pts[n]));
  }
  // dendrogram geometry
  if (st.lines) scene.remove(...st.lines);
  st.lines = [];
  const maxH = Math.max(...merges.map((m) => m.h), 1e-6);
  const hs = maxH <= 5.3 ? 1 : 5.3 / maxH;
  if (hs !== st.hs || !st.ticks) {
    if (st.ticks) scene.remove(...st.ticks);
    st.hs = hs;
    const step = hs < 0.5 ? 4 : hs < 1 ? 2 : 1;
    st.ticks = [];
    for (let h = 0; -2.25 + h * hs <= 3.4; h += step)
      st.ticks.push(
        line([2.93, -2.25 + h * hs, 0], [3.07, -2.25 + h * hs, 0], C.white, 2),
        tex(String(h), [2.72, -2.25 + h * hs, 0], { size: 16 }),
      );
    scene.add(...st.ticks);
  }
  const H = (h) => -2.25 + h * st.hs;
  const xs = {};
  order.forEach((n, i) => {
    xs[n] = 3.45 + i * 0.64;
    S.leaves[n].moveTo([xs[n], -2.5, 0]);
  });
  // clusters at the cut
  const groupsAtCut = [];
  const collect = (c) => {
    if (c.h <= st.cut + 1e-9 || !c.kids) groupsAtCut.push(c);
    else c.kids.forEach(collect);
  };
  collect(root);
  const colOf = {};
  groupsAtCut.forEach((g, k) =>
    g.members.forEach((n) => {
      colOf[n] = HP_COLORS[k % HP_COLORS.length];
    }),
  );
  const pos = {};
  const place = (c) => {
    if (!c.kids) {
      pos[c.id] = { x: xs[c.id], h: 0 };
      return;
    }
    c.kids.forEach(place);
    const [a, b] = c.kids.map((k) => pos[k.id]);
    const inside = c.h <= st.cut + 1e-9;
    const col = inside ? colOf[c.members[0]] : C.grey;
    st.lines.push(
      line([a.x, H(a.h), 0], [a.x, H(c.h), 0], col, 3),
      line([b.x, H(b.h), 0], [b.x, H(c.h), 0], col, 3),
      line([a.x, H(c.h), 0], [b.x, H(c.h), 0], col, 3),
    );
    pos[c.id] = { x: (a.x + b.x) / 2, h: c.h };
  };
  place(root);
  // linkage edges in the scatter for merges below the cut (single/complete have a realising pair)
  for (const m of merges)
    if (m.via && m.h <= st.cut + 1e-9)
      st.lines.push(line(W(st.pts[m.via.a]), W(st.pts[m.via.b]), colOf[m.members[0]], 2.5));
  // cut line
  const cy = H(st.cut);
  st.lines.push(dline([3.0, cy, 0], [7.0, cy, 0], C.yellow, 2));
  scene.add(...st.lines);
  for (const n of NAMES) {
    S.pts[n].dot.setColor(colOf[n]);
    S.pts[n].label.setColor(colOf[n]);
    S.leaves[n].setColor(colOf[n]);
  }
  front(...Object.values(S.leaves));
  scene.render();
  // merge table: where every merge height comes from
  const disp2 = (ms) => (ms.length === 1 ? ms[0] : `\\{${ms.slice().sort().join(',')}\\}`);
  const rule = { single: '\\min', complete: '\\max', average: '\\text{avg}' }[st.linkage];
  const rows = merges
    .map((m, i) => {
      const [A, B] = m.kids;
      const via = m.via ? `$d(${m.via.a},${m.via.b})$` : `avg of ${A.members.length * B.members.length} pairs`;
      const below = m.h <= st.cut + 1e-9;
      return `<tr class="${below ? '' : 'above'}"><td>${i + 1}</td><td>$${disp2(A.members)} + ${disp2(B.members)}$</td><td>${via}</td><td><b>${fmt(m.h)}</b></td><td>${NAMES.length - i - 1}</td></tr>`;
    })
    .join('');
  live(
    `<div class="lv-h">Each row joins the two closest clusters. Linkage distance $= ${rule}$ over all point pairs (${st.linkage} linkage).</div>
    <table class="lv-t"><tr><th>merge</th><th>clusters joined</th><th>computed from</th><th>linkage distance</th><th>clusters left</th></tr>${rows}</table>
    <div class="lv-h">cut at ${st.cut.toFixed(2)} → <b style="color:${C.yellow}">K = ${groupsAtCut.length}</b></div>`,
    { left: '35%', top: '6%', width: '33.5%' },
  );
  st.groups = groupsAtCut.length;
  setHover(
    NAMES.map((n) => ({
      w: W(st.pts[n]),
      html: () => `<b>${n}</b> = (${st.pts[n]})<br><span class="tt-sub">drag me</span>`,
    })),
  );
}
function labelPos2(n, p) {
  const k = PT.s / 0.68;
  return [X(p[0]) + LOFF[n][0] * k, Y(p[1]) + LOFF[n][1] * k, 0];
}
// a dragged point, in data coordinates, kept on the plot and snapped to the 0.5 grid
const toGrid = (wx, wy) =>
  [Math.min(HI, Math.max(LO, (wx - PT.ox) / PT.s + LO)), Math.min(HI, Math.max(LO, (wy - PT.oy) / PT.s + LO))].map(
    (v) => Math.round(v * 2) / 2,
  );

const HIER_PLAY = {
  id: 'hier-playground',
  name: 'Hierarchical playground',
  group: 'Clustering',
  steps: [
    {
      cap: 'Drag the points, switch the linkage, move the cut.',
      controls: `<div class="ctl">
      <label>linkage <select id="hp-link"><option value="single">single</option><option value="complete">complete</option><option value="average">average</option></select></label>
      <label>cut height <input id="hp-cut" type="range" min="0" max="12" step="0.01" value="2.5"><span id="hp-cutv">2.50</span></label>
      <button id="hp-reset">Reset points</button></div>`,
      run: async () => {
        resetState(LAYOUT_SMALL);
        await showPlot(!FAST);
        const x0 = 3.0,
          dax = [
            line([x0, -2.25, 0], [x0, 3.4, 0], C.white, 2),
            tex('\\text{dendrogram}', [3.0, 3.7, 0], { size: 22, color: C.grey }),
          ];
        scene.add(...dax);
        S.leaves = {};
        NAMES.forEach((n) => {
          S.leaves[n] = tex(n, [0, 0, 0], { size: 22 });
          scene.add(S.leaves[n]);
        });
        S.hp = { pts: JSON.parse(JSON.stringify(PTS)), linkage: 'single', cut: 2.5, lines: null };
        S.redraw = hpRedraw;
        S.draggables = NAMES.map((n) => ({
          w: () => W(S.hp.pts[n]),
          move: (wx, wy) => {
            S.hp.pts[n] = toGrid(wx, wy);
            hpRedraw();
          },
        }));
        setHover(
          NAMES.map((n) => ({
            w: W(PTS[n]),
            html: () => `<b>${n}</b> = (${S.hp.pts[n]})<br><span class="tt-sub">drag me</span>`,
          })),
        );
        hpRedraw();
      },
      bind: () => {
        const link = $('hp-link'),
          cut = $('hp-cut'),
          cv = $('hp-cutv');
        link.value = S.hp.linkage;
        cut.value = S.hp.cut;
        link.onchange = () => {
          S.hp.linkage = link.value;
          hpRedraw();
        };
        cut.oninput = () => {
          S.hp.cut = +cut.value;
          cv.textContent = S.hp.cut.toFixed(2);
          hpRedraw();
        };
        $('hp-reset').onclick = () => {
          S.hp.pts = JSON.parse(JSON.stringify(PTS));
          hpRedraw();
        };
      },
    },
  ],
};

// ════════════════════════════ PCA ════════════════════════════
const P_PTS = [
  [1, 2],
  [2, 3],
  [3, 3],
  [4, 5],
  [5, 6],
  [6, 5],
];
const P_N = P_PTS.length;
const P_MEAN = [P_PTS.reduce((s, p) => s + p[0], 0) / P_N, P_PTS.reduce((s, p) => s + p[1], 0) / P_N];
const P_CEN = P_PTS.map((p) => [p[0] - P_MEAN[0], p[1] - P_MEAN[1]]);
const varOf = (vals) => vals.reduce((s, v) => s + v * v, 0) / vals.length; // centered data, 1/n
const VAR1 = varOf(P_CEN.map((p) => p[0])),
  VAR2 = varOf(P_CEN.map((p) => p[1]));
const TOTAL = VAR1 + VAR2;
const COV = P_CEN.reduce((s, p) => s + p[0] * p[1], 0) / P_N;
const PC1_ANG = 0.5 * Math.atan2(2 * COV, VAR1 - VAR2);
const unit = (a) => [Math.cos(a), Math.sin(a)];
const zOf = (p, v) => p[0] * v[0] + p[1] * v[1];
const capVar = (v, pts = P_CEN) => varOf(pts.map((p) => zOf(p, v)));
const f3 = (x) => (Math.abs(x) < 5e-4 ? '0' : x.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));
const f2 = (x) => {
  const s = (Math.round(x * 100) / 100).toString();
  return s === '-0' ? '0' : s;
};
const sgn = (x) => (x < 0 ? `(${f2(x)})` : f2(x)); // wrap negatives in parentheses inside products

// PCA plane: data range [-4, 7] on both axes, axes through the origin
const PLO = -4,
  PHI = 7;
const PX = (x) => -6.54 + (x - PLO) * 0.68;
const PY = (y) => -3.64 + (y - PLO) * 0.68;
const PW = (p) => [PX(p[0]), PY(p[1]), 0];
function pcaAxes() {
  const items = [];
  for (let i = PLO; i <= PHI; i++) {
    const g1 = line([PX(i), PY(PLO), 0], [PX(i), PY(PHI), 0], C.grid, 1);
    g1.setStrokeOpacity(0.25);
    const g2 = line([PX(PLO), PY(i), 0], [PX(PHI), PY(i), 0], C.grid, 1);
    g2.setStrokeOpacity(0.25);
    g1._grid = g2._grid = true;
    items.push(g1, g2);
    if (i % 2 === 0 && i !== 0) {
      items.push(tex(String(i), [PX(i), PY(0) - 0.22, 0], { size: 16, color: C.grey }));
      items.push(tex(String(i), [PX(0) - 0.24, PY(i), 0], { size: 16, color: C.grey }));
    }
  }
  items.push(
    line([PX(PLO), PY(0), 0], [PX(PHI), PY(0), 0], C.white, 2),
    line([PX(0), PY(PLO), 0], [PX(0), PY(PHI), 0], C.white, 2),
  );
  items.push(
    tex('x_1', [PX(PHI) - 0.15, PY(0) - 0.3, 0], { size: 22 }),
    tex('x_2', [PX(0) + 0.3, PY(PHI) - 0.2, 0], { size: 22 }),
  );
  return items;
}
// full line through the origin with direction v, clipped to the plane box
function dirSeg(v, through = [0, 0]) {
  let t0 = -1e9,
    t1 = 1e9;
  for (const k of [0, 1]) {
    if (Math.abs(v[k]) < 1e-12) continue;
    const a = (PLO - through[k]) / v[k],
      b = (PHI - through[k]) / v[k];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return [
    [through[0] + v[0] * t0, through[1] + v[1] * t0],
    [through[0] + v[0] * t1, through[1] + v[1] * t1],
  ];
}
const dirLine = (v, col = C.teal, w = 3, through) => {
  const [a, b] = dirSeg(v, through);
  return line(PW(a), PW(b), col, w);
};

// right-hand table: row i: "i  (x1, x2)"  and later the centered column "(x̃1, x̃2)" and z
const PT_Y = (i) => 3.15 - i * 0.48;
const PCOL = { idx: 1.4, raw: 1.75, cen: 3.55, z: 5.95 };
async function pcaTable(withRaw = true) {
  S.ptab = [];
  const hdr = [tex('\\mathbf{x}', [PCOL.raw + 0.75, 3.68, 0], { size: 24, color: C.grey })];
  S.ptabHdr = hdr[0];
  for (let i = 0; i < P_N; i++) {
    const r = await row(
      [
        { t: String(i + 1), c: C.grey },
        '(',
        { t: String(P_PTS[i][0]), k: 'x' },
        ',',
        { t: String(P_PTS[i][1]), k: 'y' },
        ')',
      ],
      PCOL.idx,
      PT_Y(i),
      { size: 26, gap: 0.06 },
    );
    // index sits left, the pair a bit further right
    r[0].moveTo([PCOL.idx, PT_Y(i), 0]);
    S.ptab.push(r);
  }
  hdr[0].moveTo([colCenter(S.ptab.map((r) => r.slice(1))), 3.68, 0]);
  const all = [...hdr, ...S.ptab.flat()];
  if (withRaw) await play(all.map((m) => fadeIn(m, 0.5)));
  return all;
}
async function pcaCenteredCol(animate = true) {
  S.pcen = [];
  const hdr = tex('\\tilde{\\mathbf{x}} = \\mathbf{x} - \\bar{\\mathbf{x}}', [PCOL.cen + 0.8, 3.68, 0], {
    size: 24,
    color: C.yellow,
  });
  for (let i = 0; i < P_N; i++) {
    const r = await row(
      ['(', { t: f2(P_CEN[i][0]), k: 'x' }, ',', { t: f2(P_CEN[i][1]), k: 'y' }, ')'],
      PCOL.cen,
      PT_Y(i),
      { size: 26, gap: 0.06, color: C.yellow },
    );
    S.pcen.push(r);
  }
  hdr.moveTo([colCenter(S.pcen), 3.68, 0]);
  S.pcenHdr = hdr;
  const all = [hdr, ...S.pcen.flat()];
  if (animate) await play(all.map((m) => fadeIn(m, 0.4)));
  else scene.add(...all);
  return all;
}
async function pcaPlot(centered) {
  const ax = pcaAxes();
  S.paxes = ax;
  if (!FAST) await play(ax.map((m) => create(m, 0.6)));
  else scene.add(...ax);
  S.pdots = P_PTS.map((p, i) => {
    const q = centered ? P_CEN[i] : p;
    const dot = new Dot({ point: PW(q), radius: 0.09, color: C.blue });
    const lab = tex(String(i + 1), [PX(q[0]) + 0.2, PY(q[1]) + 0.2, 0], { size: 18, color: C.blue });
    return { dot, lab };
  });
  await play(S.pdots.flatMap((d) => [fadeIn(d.dot, 0.4), fadeIn(d.lab, 0.4)]));
  setHover(
    P_PTS.map((p, i) => ({
      w: PW(S.centered ? P_CEN[i] : p),
      html: () =>
        `<b>point ${i + 1}</b><br>x = (${p})${S.centered ? `<br>x̃ = (${P_CEN[i].map(f2)})` : ''}${S.v ? `<br>z = x̃·v = ${f2(zOf(P_CEN[i], S.v))}` : ''}`,
    })),
  );
}
function pfront() {
  for (const d of S.pdots || []) {
    scene.remove(d.dot, d.lab);
    scene.add(d.dot, d.lab);
  }
}
async function pcaCenteredBase(withTable = true) {
  resetState();
  S.centered = true;
  await pcaPlot(true);
  if (withTable) {
    await pcaTable();
    await pcaCenteredCol(false);
  }
  const cross = tex('\\times', PW([0, 0]), { size: 30, color: C.red });
  scene.add(cross);
  S.crossC = cross;
  hideAxes(false);
}

// ════════ PCA: projection animation, flattening, squares, HUD labels ════════
const ORIGIN_W = () => PW([0, 0]);
// Rotate a mobject about a world point (animated arc; applied directly in FAST mode)
const rotAbout = (m, ang, about, s = 1.2) =>
  FAST
    ? (m.rotate(ang, { aboutPoint: about }), null)
    : new Rotate(m, { angle: ang, aboutPoint: about, duration: T(s) });

// HTML labels pinned to canvas coordinates (cheap to update every frame, unlike TeX)
const hudEl = document.getElementById('hud');
const LIVE_BAR = { x0: 1.55, y: -2.15, w: 5.2, h: 0.42 };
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

// Slide a yellow copy of every point along its perpendicular onto the line through `origin` with direction v.
// pts/cen are in plane (data) coordinates; returns { feet, perps }.
async function projectAnim(pts, cen, origin, v, s = 1.0) {
  const feet = [],
    perps = [];
  pts.forEach((p, i) => {
    const z = zOf(cen[i], v),
      foot = [origin[0] + z * v[0], origin[1] + z * v[1]];
    const d = new Dot({ point: PW(p), radius: 0.075, color: C.yellow });
    feet.push(d);
    perps.push(dline(PW(p), PW(foot), C.grey, 1.5));
  });
  scene.add(...feet);
  await play(
    perps.map((l) => create(l, s * 0.7)),
    feet.map((d, i) => {
      const z = zOf(cen[i], v);
      return moveTo(d, PW([origin[0] + z * v[0], origin[1] + z * v[1]]), s);
    }),
  );
  return { feet, perps };
}
// Squares with one side on the (horizontal) axis from 0 to z: positive z above, negative below.
function zSquares(zs, col = C.teal) {
  return zs.map((z) => {
    const a = Math.abs(z) * 0.68;
    const r = new Rectangle({
      width: Math.max(0.01, a),
      height: Math.max(0.01, a),
      color: col,
      fillOpacity: 0.1,
      strokeWidth: 1.5,
    });
    r.moveTo([PX(z / 2), PY(0) + (z >= 0 ? a / 2 : -a / 2), 0]);
    return r;
  });
}
// z labels under / over the flattened axis, staggered so neighbours never collide
function zLabels(zs) {
  const order = zs.map((z, i) => [z, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(zs.length);
  let lastX = { up: -99, dn: -99 },
    lastD = { up: 0, dn: 0 };
  for (const [z, i] of order) {
    const side = z >= 0 ? 'dn' : 'up';
    const x = PX(z);
    const depth = x - lastX[side] < 0.55 ? (lastD[side] === 0 ? 1 : 0) : 0;
    lastX[side] = x;
    lastD[side] = depth;
    const y = PY(0) + (side === 'dn' ? -0.3 - depth * 0.3 : 0.3 + depth * 0.3);
    out[i] = tex(f2(z), [x, y, 0], { size: 20, color: C.yellow });
  }
  return out;
}
// stacked bar: whole length = total variance; segments = [[value, color], ...]; optional dashed tick at `tick`
function capBar(segs, total, { x0 = 1.55, y = -2.0, w = 5.2, h = 0.42, tick = null } = {}) {
  const objs = [];
  let x = x0;
  for (const [v, col] of segs) {
    const sw = Math.max(0.01, (v / total) * w);
    const r = new Rectangle({ width: sw, height: h, color: col, fillOpacity: 0.85, strokeWidth: 0 });
    r.moveTo([x + sw / 2, y, 0]);
    objs.push(r);
    x += sw;
  }
  const fr = new Rectangle({ width: w, height: h, color: C.white, fillOpacity: 0, strokeWidth: 1.5 });
  fr.moveTo([x0 + w / 2, y, 0]);
  objs.push(fr);
  if (tick != null) {
    const tx = x0 + (tick / total) * w;
    objs.push(dline([tx, y - h / 2 - 0.15, 0], [tx, y + h / 2 + 0.15, 0], C.yellow, 2.5));
    objs.tickX = tx;
  }
  return objs;
}

// ---- "how we measure spread": variance of one column, before any projection
function hideAxes(animate = true) {
  if (S.axesHidden) return [];
  S.axesHidden = true;
  const ax = S.paxes || [];
  if (!animate) {
    ax.forEach((m) => scene.remove(m));
    return [];
  }
  return ax.map((m) => fadeOut(m, 0.6));
}
async function varianceIntro() {
  await clearWork();
  await play(hideAxes(true));
  // a plain number line for the first centered column
  const nl = line(PW([PLO, 0]), PW([PHI, 0]), C.white, 2);
  const ticks = [];
  for (let t = -3; t <= 3; t++) ticks.push(line([PX(t), PY(0) - 0.07, 0], [PX(t), PY(0) + 0.07, 0], C.white, 2));
  const zero = tex('\\text{mean} = 0', [PX(0), PY(0) + 2.75, 0], { size: 20, color: C.red });
  const zl0 = dline([PX(0), PY(0), 0], [PX(0), PY(0) + 2.5, 0], C.red, 2);
  keep(nl, ticks, zero, zl0);
  await play(
    create(nl, 0.6),
    ticks.map((m) => fadeIn(m, 0.4)),
    fadeIn(zero, 0.4),
    create(zl0, 0.5),
  );
  // each point drops straight down onto the line: its position is its x̃1 value
  const { feet, perps } = await projectAnim(P_CEN, P_CEN, [0, 0], [1, 0], 1.0);
  keep(feet, perps);
  await play(perps.map((l) => fadeOut(l, 0.4)));
  const xs = P_CEN.map((p) => p[0]);
  const lab = zLabels(xs);
  keep(lab);
  scene.remove(...lab);
  await fly(
    lab.map((m, i) => [S.pcen[i].byKey('x'), m]),
    0.9,
  );
  // squares: side = distance to the mean, area = squared distance
  const sq = zSquares(xs);
  keep(sq);
  await play(sq.map((m) => fadeIn(m, 0.7)));
  const pieces = [{ t: '\\mathrm{Var}(x_1)', c: C.teal }, '=', '\\tfrac{1}{6}\\big('];
  xs.forEach((x, i) => {
    if (i) pieces.push('+');
    pieces.push({ t: `${sgn(x)}^2`, k: 'x' + i });
  });
  pieces.push('\\big)', '=', { t: f3(VAR1), k: 'v', c: C.teal });
  const r1 = keep(await row(pieces, 1.4, 0.15, { size: 26, gap: 0.05, maxW: 5.3 }));
  const sl = xs.map((_, i) => r1.byKey('x' + i));
  await play(r1.filter((m) => !sl.includes(m) && m !== r1.byKey('v')).map((m) => fadeIn(m, 0.3)));
  await fly(
    lab.map((m, i) => [m, sl[i]]),
    0.8,
  );
  await play(write(r1.byKey('v'), 0.4));
  // same recipe for the second column, then the total
  const ys = P_CEN.map((p) => p[1]);
  const p2 = [{ t: '\\mathrm{Var}(x_2)', c: C.teal }, '=', '\\tfrac{1}{6}\\big('];
  ys.forEach((y, i) => {
    if (i) p2.push('+');
    p2.push({ t: `${sgn(y)}^2`, k: 'y' + i });
  });
  p2.push('\\big)', '=', { t: f3(VAR2), k: 'v', c: C.teal });
  const r2 = keep(await row(p2, 1.4, -0.75, { size: 26, gap: 0.05, maxW: 5.3 }));
  const sl2 = ys.map((_, i) => r2.byKey('y' + i));
  await play(r2.filter((m) => !sl2.includes(m) && m !== r2.byKey('v')).map((m) => fadeIn(m, 0.3)));
  await fly(
    ys.map((_, i) => [S.pcen[i].byKey('y'), sl2[i]]),
    0.8,
  );
  await play(write(r2.byKey('v'), 0.4));
  const tot = keep(
    await row(
      [
        { t: '\\text{total variance}', c: C.white },
        '=',
        { t: f3(VAR1), k: 'a', c: C.teal },
        '+',
        { t: f3(VAR2), k: 'b', c: C.teal },
        '=',
        { t: f3(TOTAL), k: 'v' },
      ],
      1.4,
      -1.6,
      { size: 28, gap: 0.08 },
    ),
  );
  await play(tot.filter((m) => !['a', 'b', 'v'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
  await fly(
    [
      [r1.byKey('v'), tot.byKey('a')],
      [r2.byKey('v'), tot.byKey('b')],
    ],
    0.7,
  );
  await play(write(tot.byKey('v'), 0.4));
  S.vi = { nl, r1, r2, tot, feet, sq };
}
// the horizontal line read as a direction: v = (1, 0) captures Var(x1)
async function capturedIntro() {
  const { nl, r1, r2, tot } = S.vi;
  await play(
    r2.map((m) => fadeOut(m, 0.4)),
    recolor(nl, C.teal, 0.6),
  );
  const vr = keep(
    await row(
      [{ t: '\\mathbf{v}', c: C.teal }, '=(', { t: '1', k: 'a', c: C.teal }, ',', { t: '0', k: 'b', c: C.teal }, ')'],
      PX(3.0),
      PY(0) + 0.45,
      { size: 26, gap: 0.04 },
    ),
  );
  await play(vr.map((m) => fadeIn(m, 0.5)));
  // worked projection for point 1: the second coordinate is multiplied by 0
  const p = P_CEN[0];
  const r = keep(
    await row(
      [
        { t: 'z_1', c: C.yellow },
        '=',
        { t: sgn(p[0]), k: 'x' },
        '\\cdot',
        { t: '1', k: 'a', c: C.teal },
        '+',
        { t: sgn(p[1]), k: 'y' },
        '\\cdot',
        { t: '0', k: 'b', c: C.teal },
        '=',
        { t: f2(p[0]), k: 'v', c: C.yellow },
        '=\\tilde{x}_{11}',
      ],
      1.4,
      -0.75,
      { size: 26, gap: 0.05, maxW: 5.4 },
    ),
  );
  const slots = ['x', 'a', 'y', 'b'].map((k) => r.byKey(k));
  await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
  await fly(
    [
      [S.pcen[0].byKey('x'), slots[0]],
      [vr.byKey('a'), slots[1]],
      [S.pcen[0].byKey('y'), slots[2]],
      [vr.byKey('b'), slots[3]],
    ],
    0.8,
  );
  await play(write(r.byKey('v'), 0.4));
  // so the projections are the x̃1 values, and their variance is Var(x1)
  const c = keep(
    await row(
      [
        { t: '\\text{captured by } \\mathbf{v}', c: C.teal },
        '=',
        '\\mathrm{Var}(z)',
        '=',
        { t: f3(VAR1), k: 'v', c: C.teal },
      ],
      1.4,
      -2.4,
      { size: 26, gap: 0.07 },
    ),
  );
  await play(c.filter((m) => m._key !== 'v').map((m) => fadeIn(m, 0.3)));
  await fly([[r1.byKey('v'), c.byKey('v')]], 0.7);
  const n = keep(
    await row(
      [
        { t: '\\text{not captured}', c: C.purple },
        '=',
        { t: f3(TOTAL), k: 't' },
        '-',
        { t: f3(VAR1), k: 'c' },
        '=',
        { t: f3(TOTAL - VAR1), k: 'v', c: C.purple },
      ],
      1.4,
      -3.1,
      { size: 26, gap: 0.07 },
    ),
  );
  await play(n.filter((m) => !['t', 'c', 'v'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
  await fly(
    [
      [tot.byKey('v'), n.byKey('t')],
      [c.byKey('v'), n.byKey('c')],
    ],
    0.7,
  );
  await play(write(n.byKey('v'), 0.4));
  const sqp = capBar(
    [
      [VAR1, C.teal],
      [TOTAL - VAR1, C.purple],
    ],
    TOTAL,
    { x0: 1.45, y: -3.7, w: 5.2, h: 0.36 },
  );
  keep(sqp);
  S.vi.sqp = sqp;
  await play(create(sqp[2], 0.4));
  await play(FAST ? { __add: sqp[0] } : new GrowFromEdge(sqp[0], { edge: [-1, 0, 0], duration: T(0.7) }));
  await play(FAST ? { __add: sqp[1] } : new GrowFromEdge(sqp[1], { edge: [-1, 0, 0], duration: T(0.5) }));
}
// page 4 -> page 5: keep the line, dots and squares; the small square panel grows into the live one;
// the projections fly onto the live number line. Then the live view replaces everything in place.
async function toLiveTransition() {
  if (FAST || !S.vi || !S.vi.sqp) {
    await clearWork();
    return;
  }
  const { nl, feet, sq, sqp } = S.vi;
  const stay = new Set([nl, ...feet, ...sq, ...sqp]);
  const go = S.work.filter((m) => !stay.has(m));
  const nlY = 2.35,
    NS = 0.36,
    nx = (z) => 4.1 + Math.max(-5.5, Math.min(5.5, z)) * NS;
  const nLine = [line([nx(-5.5), nlY, 0], [nx(5.5), nlY, 0], C.white, 1.5)];
  for (let t = -5; t <= 5; t++) nLine.push(line([nx(t), nlY - 0.06, 0], [nx(t), nlY + 0.06, 0], C.white, 1.5));
  const zs = P_CEN.map((c) => c[0]);
  const nsq = zs.map((z) => {
    const a = Math.min(1.25, Math.abs(z) * NS);
    const r = new Rectangle({
      width: Math.max(0.01, a),
      height: Math.max(0.01, a),
      color: C.teal,
      fillOpacity: 0.08,
      strokeWidth: 1,
    });
    r.moveTo([nx(z / 2), nlY + (z >= 0 ? a / 2 : -a / 2), 0]);
    return r;
  });
  const big = capBar(
    [
      [VAR1, C.teal],
      [TOTAL - VAR1, C.purple],
    ],
    TOTAL,
    { ...LIVE_BAR, tick: capVar(unit(PC1_ANG)) },
  );
  const dots = zs.map((z) => new Dot({ point: [nx(z), nlY, 0], radius: 0.08, color: C.yellow }));
  await play(go.map((m) => fadeOut(m, 0.5)));
  go.forEach((m) => scene.remove(m));
  const fl = flyAnims(
    feet.map((f, i) => [f, dots[i]]),
    0.9,
  );
  await play(
    nLine.map((m) => create(m, 0.6)),
    [0, 1, 2].map((i) => new ReplacementTransform(sqp[i], big[i], { duration: T(0.9) })),
    fl.anims,
  );
  fl.done();
  await play(
    nsq.map((m) => fadeIn(m, 0.5)),
    big.slice(3).map((m) => create(m, 0.5)),
  );
  scene.remove(nl, ...feet, ...sq, ...sqp, ...big, ...nLine, ...nsq, ...dots);
  S.work = [];
}
function fadeHud() {
  if (FAST || !hudEl) return;
  hudEl.classList.remove('fadein');
  void hudEl.offsetWidth;
  hudEl.classList.add('fadein');
  setTimeout(() => hudEl.classList.remove('fadein'), 700);
}
// short segment through the origin (so it stays inside the plane when rotated)
const segLine = (u, col, w = 3, R = 3.9) => line(PW([-u[0] * R, -u[1] * R]), PW([u[0] * R, u[1] * R]), col, w);

// ---- live direction view: used by the guided "rotate" step and by the playground
// st: { pts (plane coords), ang, drag (bool), sq, pcs, objs }
function liveStats(pts) {
  const n = pts.length;
  const m = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  const cen = pts.map((p) => [p[0] - m[0], p[1] - m[1]]);
  const v1 = varOf(cen.map((p) => p[0])),
    v2 = varOf(cen.map((p) => p[1]));
  const cov = cen.reduce((s, p) => s + p[0] * p[1], 0) / n;
  let a1 = 0.5 * Math.atan2(2 * cov, v1 - v2);
  if (a1 < 0) a1 += Math.PI;
  return { m, cen, v1, v2, a1, total: v1 + v2 };
}
const normAng = (a) => {
  a %= Math.PI;
  return a < 0 ? a + Math.PI : a;
};
const angGap = (a, b) => {
  const d = Math.abs(normAng(a) - normAng(b));
  return Math.min(d, Math.PI - d);
};
function liveRedraw() {
  const st = S.lv;
  if (!st) return;
  const k = liveStats(st.pts);
  const v = unit(st.ang);
  const atPC1 = angGap(st.ang, k.a1) < (0.6 * Math.PI) / 180;
  if (st.objs) scene.remove(...st.objs);
  const objs = [];
  if (st.sq) {
    // squares drawn along v from the mean (rotated rectangles)
    k.cen.forEach((c) => {
      const z = zOf(c, v),
        a = Math.abs(z) * 0.68,
        sideN = z >= 0 ? 1 : -1;
      const mid = [
        k.m[0] + (v[0] * z) / 2 - (v[1] * sideN * Math.abs(z)) / 2,
        k.m[1] + (v[1] * z) / 2 + (v[0] * sideN * Math.abs(z)) / 2,
      ];
      const r = new Rectangle({
        width: Math.max(0.01, a),
        height: Math.max(0.01, a),
        color: C.teal,
        fillOpacity: 0.08,
        strokeWidth: 1.2,
      });
      r.rotate(st.ang);
      r.moveTo(PW(mid));
      objs.push(r);
    });
  }
  if (st.pcs) {
    objs.push(dashedDir(unit(k.a1), k.m, C.yellow), dashedDir(unit(k.a1 + Math.PI / 2), k.m, C.pink));
  }
  objs.push(dirLine(v, atPC1 ? C.yellow : C.teal, atPC1 ? 4 : 3, k.m));
  k.cen.forEach((c, i) => {
    const z = zOf(c, v),
      foot = [k.m[0] + z * v[0], k.m[1] + z * v[1]];
    objs.push(dline(PW(st.pts[i]), PW(foot), C.grey, 1), new Dot({ point: PW(foot), radius: 0.06, color: C.yellow }));
  });
  objs.push(tex('\\times', PW(k.m), { size: 30, color: C.red }));
  // handle on the v line
  const R = 3.3,
    hp = [k.m[0] + v[0] * R, k.m[1] + v[1] * R];
  const handle = new Circle({ center: PW(hp), radius: 0.16, color: C.white, fillOpacity: 0.15, strokeWidth: 2.5 });
  objs.push(handle);
  st.handleAt = hp;
  // right side: number line of z values + stacked bar
  const nlY = 2.35,
    NS = 0.36,
    nx = (z) => 4.1 + Math.max(-5.5, Math.min(5.5, z)) * NS;
  objs.push(line([nx(-5.5), nlY, 0], [nx(5.5), nlY, 0], C.white, 1.5));
  for (let t = -5; t <= 5; t++) objs.push(line([nx(t), nlY - 0.06, 0], [nx(t), nlY + 0.06, 0], C.white, 1.5));
  const zs = k.cen.map((c) => zOf(c, v));
  zs.forEach((z) => objs.push(new Dot({ point: [nx(z), nlY, 0], radius: 0.08, color: C.yellow })));
  if (st.sq)
    zs.forEach((z) => {
      const a = Math.min(1.25, Math.abs(z) * NS);
      const r = new Rectangle({
        width: Math.max(0.01, a),
        height: Math.max(0.01, a),
        color: C.teal,
        fillOpacity: 0.08,
        strokeWidth: 1,
      });
      r.moveTo([nx(z / 2), nlY + (z >= 0 ? a / 2 : -a / 2), 0]);
      objs.push(r);
    });
  const cap = capVar(v, k.cen),
    c1 = capVar(unit(k.a1), k.cen);
  const bar = capBar(
    [
      [cap, C.teal],
      [Math.max(0, k.total - cap), C.purple],
    ],
    k.total,
    { ...LIVE_BAR, tick: c1 },
  );
  objs.push(...bar);
  st.objs = objs;
  scene.add(...objs);
  pfront();
  scene.remove(handle);
  scene.add(handle);
  scene.render();
  hud([
    {
      x: 1.45,
      y: 3.72,
      html: 'projections $z_i = \\tilde{\\mathbf{x}}_i \\cdot \\mathbf{v}$ on a number line',
      color: '#9a9a9a',
      size: 14,
    },
    { x: nx(0), y: nlY - 0.32, html: '0', align: 'c', color: '#777', size: 12 },
    { x: 1.45, y: 0.75, html: `$\\mathbf{v} = (${f2(v[0])},\\ ${f2(v[1])})$`, color: C.teal, size: 16 },
    ...(() => {
      const t = zs.map((z) => (z < 0 ? `(${f2(z)})` : f2(z)) + '^2'),
        h = Math.ceil(t.length / 2);
      return [
        {
          x: 1.45,
          y: 0.2,
          html: `$\\mathrm{Var}(z) = \\tfrac{1}{${zs.length}}\\big(${t.slice(0, h).join('+')}$`,
          color: '#ddd',
          size: 14,
        },
        {
          x: 2.35,
          y: -0.3,
          html: `$+\\,${t.slice(h).join('+')}\\big) = $ <b style="color:${C.teal}">${f3(cap)}</b>`,
          color: '#ddd',
          size: 14,
        },
      ];
    })(),
    {
      x: 1.45,
      y: -0.95,
      html: atPC1
        ? `<b style="color:${C.yellow}">This is PC1: no direction captures more.</b>`
        : `${(Math.floor((cap / c1) * 1000) / 10).toFixed(1)}% of what PC1 captures`,
      color: '#9a9a9a',
      size: 15,
    },
    {
      x: LIVE_BAR.x0,
      y: LIVE_BAR.y + 0.5,
      html: `<span style="color:${C.teal}">■</span> captured by $\\mathbf{v}$: <b style="color:${C.teal}">${f3(cap)}</b>`,
      size: 15,
    },
    {
      x: LIVE_BAR.x0 + LIVE_BAR.w,
      y: LIVE_BAR.y + 0.5,
      align: 'r',
      html: `<span style="color:${C.purple}">■</span> not captured: <b style="color:${C.purple}">${f3(k.total - cap)}</b>`,
      size: 15,
    },
    {
      x: Math.min(bar.tickX, LIVE_BAR.x0 + LIVE_BAR.w - 0.9),
      y: LIVE_BAR.y - 0.55,
      align: 'c',
      html: `PC1, the max: ${f3(c1)}`,
      color: C.yellow,
      size: 14,
    },
    {
      x: LIVE_BAR.x0,
      y: LIVE_BAR.y - 1.15,
      html: `whole bar = total variance $= ${f3(k.v1)} + ${f3(k.v2)} = ${f3(k.total)}$`,
      color: '#9a9a9a',
      size: 14,
    },
  ]);
}
function dashedDir(u, through, col) {
  const [a, b] = dirSeg(u, through);
  return dline(PW(a), PW(b), col, 2);
}
function liveSetup({ pts, ang, dragPts, sq = true, pcs = false }) {
  S.lv = { pts: pts.map((p) => [...p]), ang, sq, pcs, objs: null };
  S.redraw = liveRedraw;
  let raf = 0;
  const schedule = () => {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        liveRedraw();
      });
  };
  const handle = {
    w: () => PW(S.lv.handleAt || [0, 0]),
    move: (wx, wy) => {
      const k = liveStats(S.lv.pts);
      const dx = (wx + 6.54) / 0.68 + PLO - k.m[0],
        dy = (wy + 3.64) / 0.68 + PLO - k.m[1];
      let a = Math.atan2(dy, dx);
      if (angGap(a, k.a1) < (1.5 * Math.PI) / 180) a = k.a1;
      S.lv.ang = a;
      schedule();
    },
  };
  S.draggables = [handle];
  if (dragPts) {
    S.lv.pts.forEach((_, i) =>
      S.draggables.push({
        w: () => PW(S.lv.pts[i]),
        move: (wx, wy) => {
          const x = Math.round(Math.min(PHI, Math.max(PLO, (wx + 6.54) / 0.68 + PLO)));
          const y = Math.round(Math.min(PHI, Math.max(PLO, (wy + 3.64) / 0.68 + PLO)));
          S.lv.pts[i] = [x, y];
          const d = S.pdots[i];
          d.dot.moveTo(PW([x, y]));
          d.lab.moveTo([PX(x) + 0.2, PY(y) + 0.2, 0]);
          schedule();
        },
      }),
    );
  }
  liveRedraw();
}
function liveBind(prefix) {
  const sq = $(prefix + '-sq'),
    pcs = $(prefix + '-pcs'),
    snapB = $(prefix + '-snap'),
    reset = $(prefix + '-reset');
  if (sq) {
    sq.checked = S.lv.sq;
    sq.onchange = () => {
      S.lv.sq = sq.checked;
      liveRedraw();
    };
  }
  if (pcs) {
    pcs.checked = S.lv.pcs;
    pcs.onchange = () => {
      S.lv.pcs = pcs.checked;
      liveRedraw();
    };
  }
  if (snapB)
    snapB.onclick = () => {
      S.lv.ang = liveStats(S.lv.pts).a1;
      liveRedraw();
    };
  if (reset)
    reset.onclick = () => {
      S.lv.pts = P_PTS.map((p) => [...p]);
      S.lv.pts.forEach((p, i) => {
        S.pdots[i].dot.moveTo(PW(p));
        S.pdots[i].lab.moveTo([PX(p[0]) + 0.2, PY(p[1]) + 0.2, 0]);
      });
      liveRedraw();
    };
}
const liveControls = (prefix, withReset) => `<div class="ctl">
  <label><input type="checkbox" id="${prefix}-sq"> squares</label>
  <label><input type="checkbox" id="${prefix}-pcs"> show PC1 &amp; PC2</label>
  <button id="${prefix}-snap">Snap v to PC1</button>${withReset ? `<button id="${prefix}-reset">Reset points</button>` : ''}</div>`;

// ---- PCA: latent-feature columns z1, z2 (Z = X̃V), shared by several chapters
const ZC1 = 5.5,
  ZC2 = 6.45;
async function pcZCols(animate) {
  const v1 = unit(PC1_ANG),
    v2 = [-v1[1], v1[0]];
  const v1r = v1.map((x) => +f2(x)),
    v2r = v2.map((x) => +f2(x));
  Object.assign(S, { v1, v2, v1r, v2r });
  const l1 = segLine(v1, C.yellow),
    l2 = segLine(v2, C.pink);
  S.l1 = l1;
  S.l2 = l2;
  const r1 = await row(
    [
      { t: '\\mathbf{v}_1\\,(\\text{PC1})', c: C.yellow },
      '=(',
      { t: f2(v1[0]), k: 'a', c: C.yellow },
      ',',
      { t: f2(v1[1]), k: 'b', c: C.yellow },
      ')',
    ],
    1.4,
    0.15,
    { size: 24, gap: 0.04 },
  );
  const r2 = await row(
    [
      { t: '\\mathbf{v}_2\\,(\\text{PC2})', c: C.pink },
      '=(',
      { t: f2(v2[0]), k: 'a', c: C.pink },
      ',',
      { t: f2(v2[1]), k: 'b', c: C.pink },
      ')',
    ],
    4.3,
    0.15,
    { size: 24, gap: 0.04 },
  );
  S.r1 = r1;
  S.r2 = r2;
  S.Z = P_CEN.map((p) => [zOf(p, v1), zOf(p, v2)]); // exact; the worked rows show rounded weights, hence ≈
  const hz = [
    tex('z_1', [ZC1, 3.68, 0], { size: 26, color: C.yellow }),
    tex('z_2', [ZC2, 3.68, 0], { size: 26, color: C.pink }),
  ];
  S.zc1 = S.Z.map((z, i) => tex(f2(z[0]), [ZC1, PT_Y(i), 0], { size: 26, color: C.yellow }));
  S.zc2 = S.Z.map((z, i) => tex(f2(z[1]), [ZC2, PT_Y(i), 0], { size: 26, color: C.pink }));
  S.zHdr = hz;
  if (!animate) {
    scene.add(l1, l2, ...r1, ...r2, ...hz, ...S.zc1, ...S.zc2);
    pfront();
    return;
  }
  await play(
    create(l1, 0.6),
    create(l2, 0.6),
    [...r1, ...r2].map((m) => fadeIn(m, 0.4)),
    hz.map((m) => fadeIn(m, 0.4)),
  );
  pfront();
  const p = P_CEN[0];
  for (const [k, vr, vrow, col, cell] of [
    [1, v1r, r1, C.yellow, S.zc1[0]],
    [2, v2r, r2, C.pink, S.zc2[0]],
  ]) {
    const r = keep(
      await row(
        [
          { t: `z_${k}`, c: col },
          '=',
          { t: sgn(p[0]), k: 'x' },
          '\\cdot',
          { t: sgn(vr[0]), k: 'a', c: col },
          '+',
          { t: sgn(p[1]), k: 'y' },
          '\\cdot',
          { t: sgn(vr[1]), k: 'b', c: col },
          '\\approx',
          { t: f2(S.Z[0][k - 1]), k: 'v', c: col },
        ],
        1.4,
        -0.55 - (k - 1) * 0.7,
        { size: 28, gap: 0.05, maxW: 5.4 },
      ),
    );
    const slots = ['x', 'a', 'y', 'b'].map((kk) => r.byKey(kk));
    await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
    await fly(
      [
        [S.pcen[0].byKey('x'), slots[0]],
        [vrow.byKey('a'), slots[1]],
        [S.pcen[0].byKey('y'), slots[2]],
        [vrow.byKey('b'), slots[3]],
      ],
      0.8,
    );
    await play(write(r.byKey('v'), 0.4));
    await fly([[r.byKey('v'), cell]], 0.6);
  }
  for (let i = 1; i < P_N; i++) await play(fadeIn(S.zc1[i], 0.25), fadeIn(S.zc2[i], 0.25));
  const zf = keep(
    await texL('Z = \\tilde{X} V:\\ \\text{one row per point, one column per PC}', 1.4, -2.05, {
      size: 24,
      color: C.grey,
      maxW: 5.4,
    }),
  );
  await play(write(zf[0], 0.6));
}

// ════════════════════════════ PCA tabs ════════════════════════════
// Label every step with its chapter; the chapter names show under the step dots.
function withChapters(chapters) {
  return chapters.flatMap(([chapter, steps], i) =>
    steps.map((st) => ({ ...st, chapter, chapterNo: i + 1, chapters: chapters.length })),
  );
}

const PCA_INTUITION = {
  id: 'pca-intuition',
  name: 'PCA: visual intuition',
  group: 'PCA',
  steps: withChapters([
    [
      'Center & project',
      [
        {
          cap: 'PCA starts by centering the data.',
          run: async () => {
            resetState();
            S.centered = false;
            await pcaPlot(false);
            await pcaTable();
            await pause(0.3);
            // the mean of each feature; each value flies in from the table
            let y = -0.1;
            S.meanRes = [];
            for (const ax of ['x', 'y']) {
              const k = ax === 'x' ? 0 : 1;
              const pieces = [{ t: `\\bar{x}_${k + 1}`, c: C.red }, '=', '\\tfrac{1}{6}\\big('];
              P_PTS.forEach((p, i) => {
                if (i) pieces.push('+');
                pieces.push({ t: String(p[k]), k: 'n' + i });
              });
              pieces.push('\\big)', '=', { t: f2(P_MEAN[k]), k: 'v', c: C.red });
              const r = keep(await row(pieces, 1.4, y, { size: 28, gap: 0.06 }));
              const slots = P_PTS.map((_, i) => r.byKey('n' + i));
              await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
              await fly(
                P_PTS.map((_, i) => [S.ptab[i].byKey(ax), slots[i]]),
                0.8,
              );
              await play(write(r.byKey('v'), 0.4));
              S.meanRes.push(r.byKey('v'));
              y -= 0.7;
            }
            // the mean becomes a point on the plot
            const cross = tex('\\times', PW(P_MEAN), { size: 34, color: C.red });
            const lab = await row(
              ['\\bar{\\mathbf{x}}=(', { t: f2(P_MEAN[0]), k: 'a' }, ',', { t: f2(P_MEAN[1]), k: 'b' }, ')'],
              PX(P_MEAN[0]) + 0.25,
              PY(P_MEAN[1]) - 0.35,
              { size: 22, color: C.red, gap: 0.04 },
            );
            keep(lab);
            await play(
              fadeIn(cross, 0.4),
              lab.filter((m) => !['a', 'b'].includes(m._key)).map((m) => fadeIn(m, 0.3)),
            );
            await fly(
              [
                [S.meanRes[0], lab.byKey('a')],
                [S.meanRes[1], lab.byKey('b')],
              ],
              0.8,
            );
            S.cross = cross;
            S.crossLab = lab;
          },
        },
        {
          cap: 'Subtract each feature’s mean from every row.',
          ans: 'Every feature now has a mean of zero',
          run: async () => {
            await clearWork();
            const r = keep(
              await row(
                [
                  '(',
                  { t: '1', k: 'a' },
                  '-',
                  { t: f2(P_MEAN[0]), k: 'm1' },
                  ',',
                  { t: '2', k: 'b' },
                  '-',
                  { t: f2(P_MEAN[1]), k: 'm2' },
                  ')',
                  '=',
                  { t: `(${f2(P_CEN[0][0])},${f2(P_CEN[0][1])})`, k: 'v', c: C.yellow },
                ],
                1.4,
                -0.6,
                { size: 28, gap: 0.06 },
              ),
            );
            const tag = keep(await texL('\\text{point 1:}', 1.4, 0.0, { size: 24, color: C.grey }));
            const slots = ['a', 'm1', 'b', 'm2'].map((k) => r.byKey(k));
            await play(
              fadeIn(tag[0], 0.3),
              r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)),
            );
            await fly(
              [
                [S.ptab[0].byKey('x'), slots[0]],
                [S.ptab[0].byKey('y'), slots[2]],
                [S.crossLab.byKey('a'), slots[1]],
                [S.crossLab.byKey('b'), slots[3]],
              ],
              0.8,
            );
            await play(write(r.byKey('v'), 0.4));
            await pcaCenteredCol(false);
            scene.remove(S.pcenHdr, ...S.pcen.flat());
            await fly([[r.byKey('v'), S.pcen[0][1]]], 0.6, [fadeIn(S.pcenHdr, 0.4)]);
            scene.add(...S.pcen[0]);
            for (let i = 1; i < P_N; i++) await play(S.pcen[i].map((m) => fadeIn(m, 0.25)));
            // slide the cloud and the mean to the origin
            S.centered = true;
            await play(
              S.pdots.flatMap((d, i) => [
                moveTo(d.dot, PW(P_CEN[i]), 1.1),
                moveTo(d.lab, [PX(P_CEN[i][0]) + 0.2, PY(P_CEN[i][1]) + 0.2, 0], 1.1),
              ]),
              moveTo(S.cross, PW([0, 0]), 1.1),
              S.crossLab.map((m) => fadeOut(m, 0.5)),
            );
            setHover(
              P_PTS.map((p, i) => ({
                w: PW(P_CEN[i]),
                html: () => `<b>point ${i + 1}</b><br>x = (${p})<br>x̃ = (${P_CEN[i].map(f2)})`,
              })),
            );
          },
        },
        {
          cap: 'To measure spread along an axis, square each point’s coordinate on that axis, then average.',
          run: async () => {
            if (!S.pcen || !S.centered) await pcaCenteredBase();
            else {
              await clearWork();
              S.crossC = S.cross;
              setHover(
                P_PTS.map((p, i) => ({
                  w: PW(P_CEN[i]),
                  html: () =>
                    `<b>point ${i + 1}</b><br>x = (${p})<br>x̃ = (${P_CEN[i].map(f2)})${S.v ? `<br>z = x̃·v = ${f2(zOf(P_CEN[i], S.v))}` : ''}`,
                })),
              );
            }
            await varianceIntro();
          },
        },
        {
          cap: 'Treat the horizontal line as the unit vector $\\mathbf{v} = (1, 0)$. The variance of the projections onto $\\mathbf{v}$ is the variance captured by $\\mathbf{v}$.',
          run: async () => {
            if (!S.vi) await varianceIntro();
            await capturedIntro();
          },
        },
      ],
    ],
    [
      'Find PC1 and PC2',
      [
        {
          cap: 'Turn $\\mathbf{v}$ and the captured variance changes. PC1 is the unit vector that captures the most. Drag the white handle to find it.',
          controls: liveControls('rv', false),
          run: async () => {
            if (!(S.pcen && S.ptab)) await pcaCenteredBase();
            // the table makes room for the live view
            const tab = [S.ptabHdr, ...S.ptab.flat(), S.pcenHdr, ...S.pcen.flat()].filter(Boolean);
            await play(tab.map((m) => fadeOut(m, 0.4)));
            tab.forEach((m) => scene.remove(m));
            await toLiveTransition();
            liveSetup({ pts: P_CEN, ang: 0, dragPts: false, sq: true, pcs: false });
            fadeHud();
          },
          bind: () => liveBind('rv'),
        },
        {
          cap: 'PC2: among all unit vectors orthogonal to PC1, the one that captures the most variance.',
          sub: 'With 2 features only one direction is orthogonal to PC1 (up to sign), so PC2 is fixed once PC1 is found.',
          ans: 'The PCs’ captured variances always add up to the total variance',
          run: async () => {
            if (S.lv && S.lv.objs) scene.remove(...S.lv.objs);
            S.lv = null;
            S.redraw = null;
            S.draggables = null;
            hud(null);
            await clearWork();
            const v1 = unit(PC1_ANG),
              v2 = [-v1[1], v1[0]];
            S.v = v1;
            S.v1 = v1;
            S.v2 = v2;
            const l1 = segLine(v1, C.yellow),
              l2 = segLine(v2, C.pink);
            keep(l1, l2);
            S.l1 = l1;
            S.l2 = l2;
            const r1 = keep(
              await row(
                [
                  { t: '\\mathbf{v}_1', c: C.yellow },
                  '=(',
                  { t: f2(v1[0]), k: 'a', c: C.yellow },
                  ',',
                  { t: f2(v1[1]), k: 'b', c: C.yellow },
                  ')',
                ],
                1.4,
                3.3,
                { size: 28, gap: 0.04 },
              ),
            );
            const r2 = keep(
              await row(
                [
                  { t: '\\mathbf{v}_2', c: C.pink },
                  '=(',
                  { t: f2(v2[0]), k: 'a', c: C.pink },
                  ',',
                  { t: f2(v2[1]), k: 'b', c: C.pink },
                  ')',
                ],
                4.2,
                3.3,
                { size: 28, gap: 0.04 },
              ),
            );
            S.r1 = r1;
            S.r2 = r2;
            await play(
              create(l1, 0.6),
              r1.map((m) => fadeIn(m, 0.4)),
            );
            await play(
              create(l2, 0.6),
              r2.map((m) => fadeIn(m, 0.4)),
            );
            pfront();
            const dp = keep(
              await row(
                [
                  '\\mathbf{v}_1\\cdot\\mathbf{v}_2 =',
                  { t: f2(v1[0]), k: 'a' },
                  '\\cdot',
                  { t: sgn(v2[0]), k: 'c' },
                  '+',
                  { t: f2(v1[1]), k: 'b' },
                  '\\cdot',
                  { t: f2(v2[1]), k: 'd' },
                  '\\approx',
                  { t: '0', k: 'v', c: C.yellow },
                ],
                1.4,
                2.5,
                { size: 28, gap: 0.06 },
              ),
            );
            const slots = ['a', 'c', 'b', 'd'].map((k) => dp.byKey(k));
            await play(dp.filter((m) => !slots.includes(m) && m !== dp.byKey('v')).map((m) => fadeIn(m, 0.3)));
            await fly(
              [
                [r1.byKey('a'), slots[0]],
                [r2.byKey('a'), slots[1]],
                [r1.byKey('b'), slots[2]],
                [r2.byKey('b'), slots[3]],
              ],
              0.8,
            );
            await play(write(dp.byKey('v'), 0.4));
            const c1 = capVar(v1),
              c2 = capVar(v2);
            const vv = keep(
              await row(
                [
                  { t: f3(c1), k: 'a', c: C.yellow },
                  '+',
                  { t: f3(c2), k: 'b', c: C.pink },
                  '=',
                  { t: f3(c1 + c2), k: 's' },
                  '=',
                  { t: '\\text{total variance}', c: C.grey },
                ],
                1.4,
                1.5,
                { size: 28, gap: 0.08 },
              ),
            );
            const lab = keep([
              tex('\\text{captured by PC1}', [2.0, 1.0, 0], { size: 18, color: C.yellow }),
              tex('\\text{captured by PC2}', [3.65, 1.0, 0], { size: 18, color: C.pink }),
            ]);
            await play(
              vv.map((m) => write(m, 0.5)),
              lab.map((m) => fadeIn(m, 0.5)),
            );
            const bw = 5.2,
              bx = 1.5,
              by = 0.0;
            const sqp = capBar(
              [
                [c1, C.yellow],
                [c2, C.pink],
              ],
              TOTAL,
              { x0: bx, y: by, w: bw },
            );
            keep(sqp);
            const sl = keep([
              tex('\\text{PC1}', [bx + ((c1 / TOTAL) * bw) / 2, by - 0.5, 0], { size: 20, color: C.yellow }),
              tex('\\text{PC2}', [bx + bw - 0.3, by - 0.5, 0], { size: 20, color: C.pink }),
              tex('\\text{whole bar = total variance}', [bx + bw / 2, by - 1.05, 0], { size: 18, color: C.grey }),
            ]);
            await play(create(sqp[2], 0.4));
            await play(FAST ? { __add: sqp[0] } : new GrowFromEdge(sqp[0], { edge: [-1, 0, 0], duration: T(0.8) }));
            await play(FAST ? { __add: sqp[1] } : new GrowFromEdge(sqp[1], { edge: [-1, 0, 0], duration: T(0.4) }));
            await play(sl.map((m) => fadeIn(m, 0.5)));
          },
        },
      ],
    ],
  ]),
};

const PCA_MATRICES = {
  id: 'pca-matrices',
  name: 'PCA: matrices',
  group: 'PCA',
  steps: withChapters([
    [
      'Latent factors & PCA plot',
      [
        {
          cap: 'Project every point onto the two PCs, $\\mathbf{v}_1$ (PC1) and $\\mathbf{v}_2$ (PC2). The projections $z_1$ and $z_2$ are the latent factors.',
          run: async () => {
            // first step of the tab: rebuild the centered plot instantly, then bring in the table
            await silently(() => pcaCenteredBase(false));
            await pcaTable(true);
            await pcaCenteredCol(true);
            await pcZCols(true);
          },
        },
        {
          cap: 'PCA plot: plot each point at $(z_1, z_2)$, with PC1 horizontal.',
          ans: 'PCA plot: PC1 on the horizontal axis, PC2 on the vertical axis',
          run: async () => {
            await clearWork();
            await play(
              S.pdots.map((d) => fadeOut(d.lab, 0.3)),
              fadeOut(S.crossC, 0.3),
            );
            // points and the two PC lines rotate together, so PC1 ends up horizontal
            await play([...S.pdots.map((d) => d.dot), S.l1, S.l2].map((m) => rotAbout(m, -PC1_ANG, ORIGIN_W(), 1.8)));
            S.pdots.forEach((d, i) => d.lab.moveTo([PX(zOf(P_CEN[i], S.v1)) + 0.2, PY(zOf(P_CEN[i], S.v2)) + 0.2, 0]));
            await play(S.pdots.map((d) => fadeIn(d.lab, 0.4)));
            pfront();
            const pcl = keep([
              tex('\\text{PC1}', [PX(3.9) + 0.4, PY(0), 0], { size: 22, color: C.yellow }),
              tex('\\text{PC2}', [PX(0), PY(3.9) + 0.25, 0], { size: 22, color: C.pink }),
            ]);
            await play(pcl.map((m) => write(m, 0.5)));
            // point 1's position comes straight from its row of the table
            const z = S.Z[0];
            const pin = keep(
              await row(
                ['(', { t: f2(z[0]), k: 'a', c: C.yellow }, ',', { t: f2(z[1]), k: 'b', c: C.pink }, ')'],
                PX(z[0]) - 0.6,
                PY(z[1]) - 0.45,
                { size: 22, gap: 0.04 },
              ),
            );
            await play(pin.filter((m) => !['a', 'b'].includes(m._key)).map((m) => fadeIn(m, 0.3)));
            await fly(
              [
                [S.zc1[0], pin.byKey('a')],
                [S.zc2[0], pin.byKey('b')],
              ],
              0.9,
            );
            await play(indicate(S.pdots[0].dot));
            setHover(
              P_CEN.map((c, i) => ({
                w: PW([zOf(c, S.v1), zOf(c, S.v2)]),
                html: () => `<b>point ${i + 1}</b><br>(z₁, z₂) = (${f2(S.Z[i][0])}, ${f2(S.Z[i][1])})`,
              })),
            );
          },
        },
        {
          cap: 'The same recipe on a different dataset: 4 rows, 3 features. Each column of $V$ is one principal component.',
          run: async () => {
            await cleanSlate();
            const X1 = [
              [7.39, -3.59, -0.78],
              [-5.32, -8.37, 0.9],
              [-0.61, 1.75, -0.62],
              [-1.46, 10.21, 0.5],
            ];
            const V = [
              [0, -1, 0],
              [1, 0, 0],
              [0, 0, 1],
            ];
            S.q1 = { X1, V, cells: [], vcells: [] };
            // lecture-style layout: each matrix carries its name and shape above it
            const cx = [-5.75, -4.55, -3.35],
              ry = (i) => 1.75 - i * 0.7;
            const xT = keep([
              tex('X\\text{: original features}', [-4.55, 3.6, 0], { size: 26 }),
              tex('4 \\times 3', [-4.55, 3.1, 0], { size: 20, color: C.grey }),
            ]);
            const xB = new Rectangle({ width: 3.7, height: 3.55, color: C.grey, fillOpacity: 0, strokeWidth: 1.5 });
            xB.moveTo([-4.55, 1.0, 0]);
            const hdr = keep([
              xB,
              ...['f_1', 'f_2', 'f_3'].map((t, j) => tex(t, [cx[j], 2.45, 0], { size: 22, color: C.grey })),
            ]);
            await play(
              xT.map((m) => fadeIn(m, 0.4)),
              hdr.map((m) => fadeIn(m, 0.4)),
            );
            for (let i = 0; i < 4; i++) {
              const rr = X1[i].map((v, j) => tex(f2(v), [cx[j], ry(i), 0], { size: 26 }));
              S.q1.cells.push(rr);
              keep(rr);
            }
            await play(S.q1.cells.flat().map((m) => fadeIn(m, 0.4)));
            const vx = [-1.15, -0.3, 0.55],
              vy = (i) => 1.75 - i * 0.7;
            const vT = keep([
              tex('V\\text{: principal components}', [-0.3, 3.6, 0], { size: 26, color: C.gold }),
              tex('3 \\times 3', [-0.3, 3.1, 0], { size: 20, color: C.grey }),
              tex('\\times', [-2.2, 1.0, 0], { size: 34 }),
            ]);
            const vB = new Rectangle({ width: 2.75, height: 2.85, color: C.gold, fillOpacity: 0, strokeWidth: 1.5 });
            vB.moveTo([-0.3, 1.35, 0]);
            const vh = keep([
              vB,
              ...['\\mathbf{v}_1', '\\mathbf{v}_2', '\\mathbf{v}_3'].map((t, j) =>
                tex(t, [vx[j], 2.45, 0], { size: 24, color: j === 0 ? C.teal : C.grey }),
              ),
            ]);
            for (let i = 0; i < 3; i++) {
              const rr = V[i].map((v, j) =>
                tex(String(v), [vx[j], vy(i), 0], { size: 26, color: j === 0 ? C.teal : C.white }),
              );
              S.q1.vcells.push(rr);
              keep(rr);
            }
            const box = new Rectangle({ width: 0.7, height: 2.15, color: C.teal, fillOpacity: 0, strokeWidth: 2 });
            box.moveTo([vx[0], vy(1), 0]);
            keep(box);
            await play(
              vT.map((m) => fadeIn(m, 0.4)),
              vh.map((m) => fadeIn(m, 0.4)),
              S.q1.vcells.flat().map((m) => fadeIn(m, 0.4)),
            );
            await play(create(box, 0.6));
          },
        },
        {
          cap: 'First latent factor: $z_1 = X\\mathbf{v}_1$, one dot product per row.',
          ans: '$z_1 = X\\mathbf{v}_1 = [-3.59,\\ -8.37,\\ 1.75,\\ 10.21]^T$',
          run: async () => {
            const { X1, V } = S.q1;
            const zx = 3.0;
            const zT = keep([
              tex('z_1 = X\\mathbf{v}_1', [zx, 3.6, 0], { size: 26, color: C.yellow }),
              tex('\\text{first latent factor},\\ 4 \\times 1', [zx, 3.1, 0], { size: 20, color: C.grey }),
              tex('=', [1.65, 1.0, 0], { size: 34 }),
            ]);
            const zB = new Rectangle({ width: 1.5, height: 3.55, color: C.yellow, fillOpacity: 0, strokeWidth: 1.5 });
            zB.moveTo([zx, 1.0, 0]);
            keep(zB);
            const zh = keep(tex('z_1', [zx, 2.45, 0], { size: 22, color: C.yellow }));
            await play(
              zT.map((m) => fadeIn(m, 0.4)),
              create(zB, 0.5),
              fadeIn(zh[0], 0.4),
            );
            const zcells = [];
            for (let i = 0; i < 4; i++) {
              const pieces = [];
              for (let j = 0; j < 3; j++) {
                if (j) pieces.push('+');
                pieces.push({ t: sgn(X1[i][j]), k: 'x' + j }, '\\cdot', { t: String(V[j][0]), k: 'v' + j, c: C.teal });
              }
              const z = X1[i].reduce((s, v, j) => s + v * V[j][0], 0);
              pieces.push('=', { t: f2(z), k: 'z', c: C.yellow });
              const r = keep(await row(pieces, -6.7, -1.35 - i * 0.62, { size: 26, gap: 0.05 }));
              const slots = [0, 1, 2].flatMap((j) => [r.byKey('x' + j), r.byKey('v' + j)]);
              await play(
                r.filter((m) => !slots.includes(m) && m !== r.byKey('z')).map((m) => fadeIn(m, i ? 0.2 : 0.3)),
              );
              await fly(
                [0, 1, 2].flatMap((j) => [
                  [S.q1.cells[i][j], r.byKey('x' + j)],
                  [S.q1.vcells[j][0], r.byKey('v' + j)],
                ]),
                i ? 0.5 : 0.8,
              );
              await play(write(r.byKey('z'), 0.3));
              const zc = tex(f2(z), [zx, 1.75 - i * 0.7, 0], { size: 26, color: C.yellow });
              keep(zc);
              zcells.push(zc);
              await fly([[r.byKey('z'), zc]], 0.5);
            }
            Object.assign(S.q1, { zT, zB });
          },
        },
        {
          cap: 'All latent factors: $Z = XV$.',
          run: async () => {
            const { X1, V, zT, zB } = S.q1;
            const zx = [3.0, 4.2, 5.4],
              zy = (i) => 1.75 - i * 0.7;
            const zT2 = keep([
              tex('Z = XV', [zx[1], 3.6, 0], { size: 26, color: C.yellow }),
              tex('\\text{latent factors},\\ 4 \\times 3', [zx[1], 3.1, 0], { size: 20, color: C.grey }),
            ]);
            const zB2 = new Rectangle({ width: 3.7, height: 3.55, color: C.yellow, fillOpacity: 0, strokeWidth: 1.5 });
            zB2.moveTo([zx[1], 1.0, 0]);
            keep(zB2);
            await play(
              [zT[0], zT[1], zB].map((m) => fadeOut(m, 0.4)),
              zT2.map((m) => fadeIn(m, 0.4)),
              create(zB2, 0.5),
            );
            // columns 2 and 3: z_j = X v_j
            const rest = [1, 2].flatMap((j) => [
              tex(`z_${j + 1}`, [zx[j], 2.45, 0], { size: 22, color: C.grey }),
              ...X1.map((x, i) => tex(f2(x.reduce((s, v, k) => s + v * V[k][j], 0)), [zx[j], zy(i), 0], { size: 26 })),
            ]);
            keep(rest);
            await play(rest.map((m) => fadeIn(m, 0.5)));
          },
        },
      ],
    ],
    [
      'Dimensionality reduction',
      [
        {
          cap: 'Keep only PC1 and drop PC2.',
          run: async () => {
            await cleanSlate();
            await silently(async () => {
              await pcaCenteredBase();
              await pcZCols(false);
            });
            // how much PC1 alone keeps: its captured variance (found with PC2) over the total
            const vz = [0, 1].map((k) => varOf(S.Z.map((z) => z[k])));
            const kept = keep(
              await row(
                [
                  '\\text{captured by PC1:}',
                  { t: f3(vz[0]), k: 'n', c: C.yellow },
                  '/',
                  { t: f3(TOTAL) },
                  '=',
                  { t: `${Math.round((vz[0] / TOTAL) * 100)}\\%`, k: 'v', c: C.yellow },
                ],
                1.4,
                -0.8,
                { size: 28, gap: 0.08 },
              ),
            );
            await play(kept.filter((m) => m._key !== 'v').map((m) => fadeIn(m, 0.4)));
            await play(write(kept.byKey('v'), 0.4));
            // drop PC2: every point collapses onto the PC1 line; the z2 column is no longer needed
            const { feet, perps } = await projectAnim(P_CEN, P_CEN, [0, 0], S.v1, 1.2);
            keep(feet, perps);
            await play(
              S.pdots.flatMap((d) => [recolor(d.dot, C.dim, 0.6), fadeOut(d.lab, 0.4)]),
              fadeOut(S.l2, 0.6),
              [...S.zc2, S.zHdr[1]].map((m) => recolor(m, C.dim, 0.6)),
              perps.map((l) => fadeOut(l, 0.6)),
            );
            const one = keep(
              await texL('\\text{1 number per point } (z_1) \\text{ instead of 2}', 1.4, -1.6, {
                size: 26,
                color: C.white,
              }),
            );
            await play(write(one[0], 0.6));
          },
        },
        {
          cap: 'Scree plot: the variance ratio of each PC, largest first. Keep the PCs up to the elbow.',
          ans: 'Keep 3 PCs: together they capture $0.465 + 0.308 + 0.083 \\approx 0.86$ of the total variance',
          run: async () => {
            await cleanSlate();
            const vals = [0.465, 0.308, 0.083, 0.065, 0.034, 0.024, 0.021];
            const ox = -6.0,
              oy = -3.1,
              sx = 0.88,
              sy = 11.0;
            const BX = (i) => ox + 0.6 + i * sx,
              BY = (v) => oy + v * sy;
            const ax = keep([
              line([ox, oy, 0], [ox + 6.6, oy, 0], C.white, 2),
              line([ox, oy, 0], [ox, oy + 6.0, 0], C.white, 2),
              tex('\\text{variance ratio}', [ox + 1.0, oy + 6.35, 0], { size: 20, color: C.grey }),
              tex('\\text{PC}', [ox + 3.3, oy - 0.7, 0], { size: 20, color: C.grey }),
            ]);
            for (const t of [0.1, 0.2, 0.3, 0.4, 0.5])
              ax.push(
                ...keep([
                  tex(t.toFixed(1), [ox - 0.32, BY(t), 0], { size: 16, color: C.grey }),
                  line([ox - 0.06, BY(t), 0], [ox + 0.06, BY(t), 0], C.white, 2),
                ]),
              );
            const bl = vals.map((v, i) => tex(String(i + 1), [BX(i), oy - 0.3, 0], { size: 18 }));
            keep(bl);
            await play(
              ax.map((m) => create(m, 0.5)),
              bl.map((m) => fadeIn(m, 0.4)),
            );
            // table: each PC's variance ratio
            const TX = { k: 2.4, r: 4.4 },
              TY = (i) => 2.95 - i * 0.52;
            const hdr = keep([
              tex('\\text{PC}', [TX.k, 3.55, 0], { size: 22, color: C.grey }),
              tex('\\text{variance ratio}', [TX.r, 3.55, 0], { size: 22, color: C.blue }),
            ]);
            const rcell = vals.map((v, i) => tex(v.toFixed(3), [TX.r, TY(i), 0], { size: 24, color: C.blue }));
            const idx = vals.map((v, i) => tex(String(i + 1), [TX.k, TY(i), 0], { size: 24 }));
            keep(hdr, rcell, idx);
            await play(
              hdr.map((m) => fadeIn(m, 0.4)),
              idx.map((m) => fadeIn(m, 0.4)),
              rcell.map((m) => fadeIn(m, 0.4)),
            );
            // each ratio flies from the table to its dot; consecutive dots are joined
            const dots = [];
            for (let i = 0; i < vals.length; i++) {
              const d = new Dot({ point: [BX(i), BY(vals[i]), 0], radius: 0.09, color: C.blue });
              const lab = rcell[i].copy();
              scene.add(lab);
              if (!FAST) await play(lab.animate.moveTo([BX(i), BY(vals[i]), 0]).withDuration(T(i < 3 ? 0.6 : 0.35)));
              scene.remove(lab);
              keep(d);
              dots.push(d);
              const seg = i ? [line([BX(i - 1), BY(vals[i - 1]), 0], [BX(i), BY(vals[i]), 0], C.blue, 3)] : [];
              keep(seg);
              await play(
                fadeIn(d, 0.2),
                seg.map((l) => create(l, 0.25)),
              );
            }
            // the elbow: after PC3 the curve flattens
            const ring = new Circle({
              center: [BX(2), BY(vals[2]), 0],
              radius: 0.3,
              color: C.yellow,
              fillOpacity: 0,
              strokeWidth: 3,
            });
            const note = tex('\\text{elbow}', [BX(2) + 0.5, BY(vals[2]) + 0.6, 0], { size: 22, color: C.yellow });
            keep(ring, note);
            await play(create(ring, 0.5), write(note, 0.5));
            // keep PCs 1..3: their ratios add up
            const pieces = [
              '\\text{PCs 1 to 3 capture:}',
              { t: '0.465', k: 'a' },
              '+',
              { t: '0.308', k: 'b' },
              '+',
              { t: '0.083', k: 'c' },
              '\\approx',
              { t: '0.86', k: 'v', c: C.yellow },
            ];
            const r = keep(await row(pieces, 1.2, -1.0, { size: 24, gap: 0.06, maxW: 5.6 }));
            const sl = ['a', 'b', 'c'].map((k) => r.byKey(k));
            await play(r.filter((m) => !sl.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
            await fly(
              sl.map((m, i) => [rcell[i], m]),
              0.7,
            );
            await play(write(r.byKey('v'), 0.4));
            const k3 = keep(
              await texL('\\text{3 numbers per point instead of 7}', 1.2, -1.7, {
                size: 24,
                color: C.white,
                maxW: 5.6,
              }),
            );
            await play(write(k3[0], 0.6));
          },
        },
      ],
    ],
  ]),
};

const PCA_PLAYGROUND = {
  id: 'pca-playground',
  name: 'PCA playground',
  group: 'PCA',
  steps: [
    {
      cap: 'Drag the points (they snap to the grid) and the white handle that turns $\\mathbf{v}$.',
      sub: 'Goal: make the teal square fill the dashed yellow outline.',
      controls: liveControls('pp', true),
      run: async () => {
        resetState();
        S.paxes = pcaAxes();
        scene.add(...S.paxes);
        S.pdots = P_PTS.map((p, i) => ({
          dot: new Dot({ point: PW(p), radius: 0.11, color: C.blue }),
          lab: tex(String(i + 1), [PX(p[0]) + 0.2, PY(p[1]) + 0.2, 0], { size: 18, color: C.blue }),
        }));
        scene.add(...S.pdots.flatMap((d) => [d.dot, d.lab]));
        liveSetup({ pts: P_PTS, ang: (15 * Math.PI) / 180, dragPts: true, sq: false, pcs: false });
      },
      bind: () => liveBind('pp'),
    },
  ],
};

// ════════════════════════════ all tabs, in the order shown ════════════════════════════
const SECTIONS = [PCA_INTUITION, PCA_MATRICES, PCA_PLAYGROUND, ...CLUSTERING_SECTIONS, HIER_PLAY];

// ════════════════════════════ silhouette for every point + silhouette plot ════════════════════════════
const dist = (a, b) => Math.sqrt(d2(PTS[a], PTS[b]));
function silOf(p, groups) {
  const own = groups.find((g) => g.includes(p));
  const mates = own.filter((q) => q !== p);
  if (!mates.length) return { A: 0, B: 0, S: 0 };
  const A = mates.reduce((s, q) => s + dist(p, q), 0) / mates.length;
  const B = Math.min(...groups.filter((g) => g !== own).map((g) => g.reduce((s, q) => s + dist(p, q), 0) / g.length));
  return { A, B, S: (B - A) / Math.max(A, B) };
}
const SIL_X = { n: 1.65, A: 3.0, B: 4.4, S: 5.85 };
const SIL_Y = (i) => 3.05 - i * 0.5;
async function silTable(groups, fromF) {
  const order = groups.flat();
  const col = (p) => (groups[0].includes(p) ? C.blue : C.red);
  // the table is kept outside S.work so it survives into the plot step
  if (S.silTab) scene.remove(...S.silTab.all);
  const hdr = [
    tex('\\text{point}', [SIL_X.n, 3.55, 0], { size: 20, color: C.grey }),
    tex('a', [SIL_X.A, 3.55, 0], { size: 26, color: C.grey }),
    tex('b', [SIL_X.B, 3.55, 0], { size: 26, color: C.grey }),
    tex('S = \\frac{b-a}{\\max(a,b)}', [SIL_X.S, 3.55, 0], { size: 20, color: C.yellow }),
  ];
  const rows = {};
  order.forEach((p, i) => {
    const v = silOf(p, groups);
    rows[p] = {
      n: tex(p, [SIL_X.n, SIL_Y(i), 0], { size: 26, color: col(p) }),
      A: tex(f2(v.A), [SIL_X.A, SIL_Y(i), 0], { size: 26 }),
      B: tex(f2(v.B), [SIL_X.B, SIL_Y(i), 0], { size: 26 }),
      S: tex(f2(v.S), [SIL_X.S, SIL_Y(i), 0], { size: 26, color: v.S < 0 ? C.yellow : C.white }),
      v,
    };
  });
  S.silTab = { hdr, rows, order, all: [...hdr, ...Object.values(rows).flatMap((r) => [r.n, r.A, r.B, r.S])] };
  await play(
    hdr.map((m) => fadeIn(m, 0.4)),
    order.map((p) => fadeIn(rows[p].n, 0.4)),
  );
  if (fromF && S.silF) {
    // F's numbers come from the worked example of the previous step
    await fly(
      [
        [S.silF.a, rows.F.A],
        [S.silF.b, rows.F.B],
        [S.silF.s, rows.F.S],
      ],
      0.9,
    );
  }
  await clearWork();
  for (const p of order) {
    if (fromF && p === 'F') continue;
    const own = groups.find((g) => g.includes(p)),
      other = groups.find((g) => g !== own);
    const ls = [
      ...own.filter((q) => q !== p).map((q) => line(W(PTS[p]), W(PTS[q]), col(p), 3)),
      ...other.map((q) => dline(W(PTS[p]), W(PTS[q]), col(q), 2)),
    ];
    await play(
      ls.map((l) => create(l, 0.35)),
      indicate(S.pts[p].dot),
    );
    front();
    await play(fadeIn(rows[p].A, 0.3), fadeIn(rows[p].B, 0.3));
    await play(
      write(rows[p].S, 0.3),
      ls.map((l) => fadeOut(l, 0.3)),
    );
  }
  setHover(
    order.map((p) => ({
      w: W(PTS[p]),
      html: () => `<b>${p}</b><br>A = ${f2(rows[p].v.A)}, B = ${f2(rows[p].v.B)}<br>S = ${f2(rows[p].v.S)}`,
    })),
  );
}
async function silPlot(groups, cols, before) {
  const tab = S.silTab;
  // the scatter steps aside for the plot
  const keepSet = new Set(tab.all);
  const others = Array.from(scene.mobjects || []).filter((m) => !keepSet.has(m));
  await play(others.map((m) => fadeOut(m, 0.5)));
  others.forEach((m) => scene.remove(m));
  setHover([]);
  const lo = -0.6,
    hi = 1.0,
    x0 = -5.6,
    sc = 3.1;
  const SX = (s) => x0 + (s - lo) * sc;
  // layout first: one bar per point, no gaps inside a cluster, a gap between clusters
  const RH = 0.4,
    GAP = 0.5,
    TOP = 3.3;
  let y = TOP;
  const bars = [],
    labs = [];
  for (let g = 0; g < groups.length; g++) {
    const pts = groups[g].slice().sort((a, b) => tab.rows[b].v.S - tab.rows[a].v.S);
    const top = y;
    for (const p of pts) {
      const s = tab.rows[p].v.S,
        w = Math.max(0.02, Math.abs(s) * sc),
        cy = y - RH / 2;
      const b = new Rectangle({ width: w, height: RH, color: cols[g], fillOpacity: 0.85, strokeWidth: 0 });
      b.moveTo([SX(0) + (s >= 0 ? w / 2 : -w / 2), cy, 0]);
      // labels sit in a column right of the plot, clear of the bars and the average line
      const nm = tex(p, [SX(hi) + 0.3, cy, 0], { size: 26, color: s < 0 ? C.yellow : cols[g] });
      const lb = tex(f2(s), [SX(hi) + 0.95, cy, 0], { size: 26, color: s < 0 ? C.yellow : C.white });
      bars.push({ b, lb, nm, p, s });
      y -= RH;
    }
    const mid = (top + y) / 2;
    labs.push(
      tex(`\\{${groups[g].join(',')}\\}`, [-6.4, mid + 0.17, 0], { size: 20, color: cols[g] }),
      tex(`n = ${groups[g].length}`, [-6.4, mid - 0.18, 0], { size: 16, color: C.grey }),
    );
    y -= GAP;
  }
  const AY = y + GAP - 0.35;
  const ax = [
    line([SX(lo), AY, 0], [SX(hi), AY, 0], C.white, 2),
    line([SX(0), AY, 0], [SX(0), TOP + 0.1, 0], C.white, 1.5),
  ];
  for (const t of [-0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0])
    ax.push(
      line([SX(t), AY - 0.07, 0], [SX(t), AY + 0.07, 0], C.white, 2),
      tex(String(t), [SX(t), AY - 0.3, 0], { size: 16, color: C.grey }),
    );
  ax.push(tex('\\text{silhouette coefficient } S', [SX(0.2), AY - 0.7, 0], { size: 20, color: C.grey }));
  keep(ax);
  await play(ax.map((m) => create(m, 0.5)));
  keep(
    bars.map((x) => x.b),
    bars.map((x) => x.lb),
    bars.map((x) => x.nm),
    labs,
  );
  await play(labs.map((m) => fadeIn(m, 0.4)));
  // each point's letter and S fly from the table while its bar grows; copies are made up front
  // (sitting exactly on the table cells) so nothing has to render mid-flight
  if (FAST) {
    scene.add(...bars.flatMap((x) => [x.b, x.lb, x.nm]));
  } else {
    const cps = bars.map((x) => {
      const a = tab.rows[x.p].n.copy(),
        b = tab.rows[x.p].S.copy();
      scene.add(a, b);
      return [a, b];
    });
    await settle();
    scene.render();
    for (let i = 0; i < bars.length; i++) {
      const x = bars[i],
        [a, b] = cps[i];
      await play(
        new GrowFromEdge(x.b, { edge: [x.s >= 0 ? -1 : 1, 0, 0], duration: T(0.6) }),
        a.animate
          .moveTo(x.nm.getCenter())
          .setColor(x.nm._color || x.nm.color || C.white)
          .withDuration(T(0.6)),
        b.animate
          .moveTo(x.lb.getCenter())
          .setColor(x.lb._color || x.lb.color || C.white)
          .withDuration(T(0.6)),
      );
      scene.remove(a, b);
      scene.add(x.nm, x.lb);
    }
  }
  // average silhouette score: every S flies into the mean
  const order = tab.order,
    mean = order.reduce((s, p) => s + tab.rows[p].v.S, 0) / order.length;
  const pieces = [{ t: '\\bar{S}', c: C.red }, '=', `\\tfrac{1}{${order.length}}\\big(`];
  order.forEach((p, i) => {
    const v = tab.rows[p].v.S;
    if (i) pieces.push(v < 0 ? '' : '+');
    pieces.push({ t: f2(v), k: p });
  });
  pieces.push('\\big)', '=', { t: f2(mean), k: 'v', c: C.red });
  const r = keep(
    await row(
      pieces.filter((x) => x !== ''),
      1.4,
      -0.3,
      { size: 24, gap: 0.05, maxW: 5.4 },
    ),
  );
  const sl = order.map((p) => r.byKey(p));
  await play(r.filter((m) => !sl.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
  await fly(
    order.map((p) => [tab.rows[p].S, r.byKey(p)]),
    0.8,
  );
  await play(write(r.byKey('v'), 0.4));
  const avg = dline([SX(mean), AY, 0], [SX(mean), TOP + 0.1, 0], C.red, 3);
  const avgL = tex(`\\text{avg } ${f2(mean)}`, [SX(mean) + 0.55, TOP + 0.3, 0], { size: 20, color: C.red });
  keep(avg, avgL);
  await play(create(avg, 0.7));
  await fly([[r.byKey('v'), avgL]], 0.6);
  S.silMean = mean;
  if (before != null) {
    const cmp = keep(
      await texL(`\\text{average: } ${f2(before)} \\to ${f2(mean)}`, 1.4, -1.1, {
        size: 28,
        color: mean > before ? C.green : C.yellow,
      }),
    );
    await play(write(cmp[0], 0.6));
  }
}

// crossfade to an empty scene (used where the walkthrough switches context)
async function cleanSlate() {
  if (FAST) {
    resetState();
    return;
  }
  await freeze();
  resetState();
  thaw(450);
}
// run a builder instantly (no animation, one render at the end)
async function silently(fn) {
  const f = FAST,
    ar = scene._autoRender;
  FAST = true;
  scene._autoRender = false;
  try {
    await fn();
  } finally {
    FAST = f;
    scene._autoRender = ar;
  }
  await settle();
  scene.render();
}
// ════════════════════════════ playground ════════════════════════════
// Center labels for centers at cs: the first spot (lower right, upper right, lower left, ...) that stays
// inside the plot and covers no point, point label or center. A label is moved inside the plot if none fits.
const CL_SPOTS = [
  [0.42, -0.32],
  [0.42, 0.32],
  [-0.42, -0.32],
  [-0.42, 0.32],
  [0, -0.38],
  [0, 0.38],
];
function centerLabelSpots(cs) {
  const box = (x, y, w, h) => [x - w, y - h, x + w, y + h];
  const overlap = (a, b) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  // half width and height of a TeX label (getWidth can be NaN before it renders)
  const half = (m, pad) =>
    [m.getWidth(), m.getHeight()].map((v, i) => (Number.isFinite(v) && v > 0 ? v / 2 : [0.23, 0.1][i]) + pad);
  const plot = box((X(LO) + X(HI)) / 2, (Y(LO) + Y(HI)) / 2, (X(HI) - X(LO)) / 2, (Y(HI) - Y(LO)) / 2);
  const taken = [];
  for (const n of Object.keys(S.kp)) {
    const [x, y] = W(S.kp[n]),
      [lx, ly] = labelPos2(n, S.kp[n]);
    taken.push(box(x, y, 0.1, 0.1), box(lx, ly, ...half(S.pts[n].label, 0.05)));
  }
  for (const p of cs) taken.push(box(X(p[0]), Y(p[1]), 0.21, 0.21));
  return S.centers.map((c, k) => {
    const [cx, cy] = W(cs[k]),
      [w, h] = half(c.label, 0);
    let best = null;
    for (const [dx, dy] of CL_SPOTS) {
      const b = box(cx + dx, cy + dy, w, h);
      const cost = taken.reduce((s, t) => s + overlap(b, t), 0) + 10 * (4 * w * h - overlap(b, plot));
      if (!best || cost < best.cost - 1e-9) best = { cost, x: cx + dx, y: cy + dy };
    }
    const x = Math.min(plot[2] - w, Math.max(plot[0] + w, best.x)),
      y = Math.min(plot[3] - h, Math.max(plot[1] + h, best.y));
    taken.push(box(x, y, w, h));
    return [x, y, 0];
  });
}
function sandboxRedraw() {
  if (!S || !S.centers) return;
  const cs = S.centers.map((c) => c.p),
    a = assign(cs, S.kp);
  for (const n of Object.keys(S.kp)) {
    S.pts[n].dot.setColor(CL_COL[a[n]]);
    S.pts[n].label.setColor(CL_COL[a[n]]);
  }
  const spots = centerLabelSpots(cs);
  S.centers.forEach((c, k) => c.label.moveTo(spots[k]));
  if (S.regions) scene.remove(...S.regions);
  if (S.bisector) scene.remove(S.bisector);
  S.regions = null;
  S.bisector = null;
  if (d2(cs[0], cs[1]) > 1e-9) {
    S.regions = makeRegions(cs);
    S.bisector = makeBisector(cs);
    scene.add(...S.regions);
  }
  front();
  scene.render();
  const g = groups(a);
  // inertia: each point's squared distance to its own center, summed
  const ds = Object.keys(a).map((n) => ({ d: d2(S.kp[n], cs[a[n]]), c: CL_COL[a[n]] }));
  const info = document.getElementById('sbinfo');
  const avg = (ns) =>
    ns.length
      ? `(${mean(ns, S.kp)
          .map((v) => fmt(v))
          .join(', ')})`
      : '—';
  if (info)
    info.innerHTML = `<span style="color:${C.blue}">c<sub>blue</sub> = (${cs[0].map((v) => fmt(v)).join(', ')}): {${g[0].join(', ') || '∅'}}, avg ${avg(g[0])}</span><br><span style="color:${C.red}">c<sub>red</sub> = (${cs[1].map((v) => fmt(v)).join(', ')}): {${g[1].join(', ') || '∅'}}, avg ${avg(g[1])}</span><br>inertia = Σ d²(point, its center) = ${ds
      .map((x) => `<span style="color:${x.c}">${fmt(x.d)}</span>`)
      .join(' + ')} = <b>${fmt(ds.reduce((s, x) => s + x.d, 0))}</b>`;
  kmeansHover(S.kp);
}
async function sandboxIter() {
  if (!S.sandbox || busy) return;
  busy = true;
  try {
    const cs = S.centers.map((c) => c.p),
      g = groups(assign(cs, S.kp));
    const nc = g.map((ns, k) => (ns.length ? mean(ns, S.kp) : cs[k]));
    if (!nc.some((p, k) => d2(p, cs[k]) > 1e-12)) {
      setStatus('converged ✓');
      return;
    }
    if (S.regions) scene.remove(...S.regions);
    if (S.bisector) scene.remove(S.bisector);
    S.regions = null;
    S.bisector = null;
    const spots = centerLabelSpots(nc);
    await play(S.centers.flatMap((c, k) => [moveTo(c.shape, W(nc[k]), 0.8), moveTo(c.label, spots[k], 0.8)]));
    S.centers.forEach((c, k) => {
      c.p = nc[k];
    });
    sandboxRedraw();
    setStatus('');
  } finally {
    busy = false;
  }
}
function setStatus(t) {
  const el = document.getElementById('sbstatus');
  if (el) el.textContent = t;
}

// ════════════════════════════ pointer ════════════════════════════
const tip = document.getElementById('tip');
function worldFromEvent(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * 14 - 7, y: 4 - ((ev.clientY - r.top) / r.height) * 8, r };
}
const nearCenter = (p) =>
  S && S.sandbox && S.centers && S.centers.find((c) => Math.hypot(W(c.p)[0] - p.x, W(c.p)[1] - p.y) < 0.4);
let drag = null,
  gdrag = null;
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
    tip.style.display = 'none';
    return;
  }
  if (drag) {
    drag.p = [
      Math.min(HI, Math.max(LO, (p.x - PT.ox) / PT.s + LO)),
      Math.min(HI, Math.max(LO, (p.y - PT.oy) / PT.s + LO)),
    ];
    drag.shape.moveTo(W(drag.p));
    sandboxRedraw();
    setStatus('');
    tip.style.display = 'none';
    return;
  }
  const over = nearCenter(p) || nearDraggable(p);
  host.style.cursor = over ? 'grab' : 'default';
  let best = null,
    bd = 0.3;
  for (const it of hoverItems) {
    const d = Math.hypot(it.w[0] - p.x, it.w[1] - p.y);
    if (d < bd) {
      bd = d;
      best = it;
    }
  }
  if (best && !over) {
    tip.innerHTML = best.html();
    tip.style.display = 'block';
    const hr = host.getBoundingClientRect();
    const px = p.r.left - hr.left + ((best.w[0] + 7) / 14) * p.r.width,
      py = p.r.top - hr.top + ((4 - best.w[1]) / 8) * p.r.height;
    tip.style.left = Math.min(px + 16, hr.width - tip.offsetWidth - 8) + 'px';
    tip.style.top = Math.max(4, py - tip.offsetHeight / 2) + 'px';
  } else tip.style.display = 'none';
});
host.addEventListener('pointerleave', () => {
  tip.style.display = 'none';
});
host.addEventListener('pointerdown', (ev) => {
  if (busy) return;
  const wp = worldFromEvent(ev);
  const c = nearCenter(wp);
  if (c) {
    drag = c;
    host.setPointerCapture(ev.pointerId);
    host.style.cursor = 'grabbing';
    ev.preventDefault();
    return;
  }
  const g = nearDraggable(wp);
  if (g) {
    gdrag = g;
    host.setPointerCapture(ev.pointerId);
    host.style.cursor = 'grabbing';
    ev.preventDefault();
  }
});
host.addEventListener('pointerup', () => {
  drag = null;
  gdrag = null;
});

// ════════════════════════════ navigation ════════════════════════════
const $ = (id) => document.getElementById(id);
const KOPTS = { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false };
let sec = 0,
  cur = -1,
  busy = false,
  pending = null;
const snap = $('snap');

// Freeze the current frame on top of the canvas, so silent rebuilds are never seen.
async function settle() {
  // give TeX a moment to finish typesetting, but never wait forever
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
  $('sbx').style.display = s.sandbox ? '' : 'none';
  $('kick').style.display = s.sandbox ? 'none' : ''; // the playground has no chapter line; this keeps it within one screen
  $('ctl').innerHTML = s.controls || '';
  for (const id of ['cap', 'sub', 'ans']) renderMathInElement($(id), KOPTS);
  $('prev').disabled = cur <= 0;
  $('next').disabled = cur >= steps.length - 1;
  const dot = (k) =>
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
          `<span class="chap${g.ks.includes(cur) ? ' cur' : ''}"><span class="chap-dots">${g.ks.map(dot).join('')}</span><span class="chap-name">${g.name}</span></span>`,
      )
      .join('');
    $('kick').textContent = `Chapter ${s.chapterNo} of ${s.chapters} · ${s.chapter}`;
  } else {
    $('dots').innerHTML = steps.map((_, k) => dot(k)).join('');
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
async function goTo(si, i, instant) {
  const steps = SECTIONS[si].steps;
  if (i < 0 || i >= steps.length) return;
  if (busy) {
    pending = [si, i, instant];
    FAST = true;
    return;
  }
  busy = true;
  tip.style.display = 'none';
  try {
    if (si === sec && i === cur + 1 && !instant) {
      cur = i;
      renderChrome();
      await STEP(si, i).run();
    } else {
      // silent rebuild behind a frozen frame, then crossfade
      await freeze();
      sec = si;
      cur = i;
      renderChrome();
      FAST = true;
      scene._autoRender = false; // one render at the end instead of one per added object
      try {
        for (let k = 0; k <= i; k++) {
          await STEP(si, k).run();
        }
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
    if (S && S.sandbox) sandboxRedraw();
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
const STEP = (si, i) => SECTIONS[si].steps[i];
async function openSection(si) {
  if (busy) return;
  // fresh start of a section: freeze, clear, then play step 1 with animation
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
  if (S && S.sandbox) sandboxRedraw();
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
$('sbiter').onclick = sandboxIter;
$('sbreset').onclick = () => goTo(sec, 0, true);
document.addEventListener('keydown', (e) => {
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
