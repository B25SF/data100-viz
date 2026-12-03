// Injected into a topic page by tools/smoke.mjs --play. Watches for visible jumps while steps play normally.
//
// Every smooth change on screen happens inside scene.play(). So anything visible that changes between the end
// of one play() and the start of the next (or after the last play of a step) changed in a single frame:
// it jumped, popped in or out, or was reset. Examples: a step's setup code moving an object that is already
// on screen, a redraw that re-initializes state, a copy that lands and is swapped for different-looking text.
// Changes hidden behind the frozen snapshot (#snap, shown while a fresh step rebuilds the scene) don't count.
//
// window.__jumps collects [where, what] pairs; window.__jumpMark(where) checks the state now.
(() => {
  const scene = window.__scene;
  const snapEl = document.getElementById('snap');
  const ids = new WeakMap();
  let nextId = 0;
  const idOf = (m) => (ids.has(m) ? ids.get(m) : (ids.set(m, ++nextId), nextId));
  const masked = () => {
    if (!snapEl) return false;
    const st = getComputedStyle(snapEl);
    return st.visibility !== 'hidden' && Number(st.opacity) > 0.02;
  };
  const num = (x) => (Number.isFinite(x) ? x : 0);
  const fmt = (x) => (Math.round(x * 100) / 100).toString();
  const label = (m) => (m.getLatex ? m.getLatex() : m.constructor.name);

  function shot() {
    const objs = new Map();
    for (const m of scene.mobjects || scene._mobjects || []) {
      let c, w, h;
      try {
        c = m.getCenter();
        w = m.getWidth();
        h = m.getHeight();
      } catch {
        continue;
      }
      const opacity = num(m.opacity ?? 1);
      const inked =
        num(m.fillOpacity) > 0.02 || num(m.strokeWidth) > 0 || !!m.getLatex || (m.children || []).length > 0;
      objs.set(idOf(m), {
        label: label(m),
        x: num(c[0]),
        y: num(c[1]),
        w: num(w),
        h: num(h),
        color: String(m.color ?? ''),
        opacity,
        visible: opacity > 0.05 && inked && num(w) + num(h) > 0.01,
      });
    }
    return { objs, masked: masked() };
  }

  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const sameLook = (a, b) =>
    a.label.replace(/\s/g, '') === b.label.replace(/\s/g, '') &&
    near(a.x, b.x, 0.06) &&
    near(a.y, b.y, 0.06) &&
    near(a.w, b.w, Math.max(0.03, a.w * 0.08)) &&
    near(a.h, b.h, Math.max(0.03, a.h * 0.08));

  function diff(A, B) {
    if (!A || A.masked || B.masked) return [];
    const out = [];
    const gone = [],
      came = [];
    for (const [id, a] of A.objs) {
      const b = B.objs.get(id);
      if (!b) {
        if (a.visible) gone.push(a);
        continue;
      }
      if (!a.visible && !b.visible) continue;
      if (a.visible !== b.visible) {
        out.push(`${a.label} ${b.visible ? 'popped in' : 'vanished'}`);
        continue;
      }
      const moved = Math.hypot(b.x - a.x, b.y - a.y);
      if (moved > 0.05)
        out.push(`${a.label} jumped by ${fmt(moved)} (${fmt(a.x)},${fmt(a.y)} → ${fmt(b.x)},${fmt(b.y)})`);
      else if (!near(a.w, b.w, Math.max(0.03, a.w * 0.05)) || !near(a.h, b.h, Math.max(0.03, a.h * 0.05)))
        out.push(`${a.label} resized ${fmt(a.w)}×${fmt(a.h)} → ${fmt(b.w)}×${fmt(b.h)}`);
      if (a.label !== b.label) out.push(`${a.label} changed to ${b.label}`);
      if (a.color !== b.color) out.push(`${a.label} changed color ${a.color} → ${b.color}`);
      if (Math.abs(a.opacity - b.opacity) > 0.15) out.push(`${a.label} opacity ${fmt(a.opacity)} → ${fmt(b.opacity)}`);
    }
    const stayed = [...B.objs].filter(([id, b]) => A.objs.has(id) && b.visible).map(([, b]) => b);
    for (const [id, b] of B.objs) if (!A.objs.has(id) && b.visible) came.push(b);
    for (const a of gone) {
      // a flying copy that landed and was swapped for the real object: fine if it looks the same
      const k = came.findIndex((b) => sameLook(a, b));
      if (k >= 0) {
        came.splice(k, 1);
        continue;
      }
      const j = came.findIndex(
        (b) =>
          a.label.replace(/\s/g, '') === b.label.replace(/\s/g, '') && near(a.x, b.x, 0.06) && near(a.y, b.y, 0.06),
      );
      if (j >= 0) {
        const b = came.splice(j, 1)[0];
        out.push(`${a.label} lands at ${fmt(a.h)} tall and turns ${fmt(b.h)} tall (×${fmt(b.h / (a.h || 1))})`);
        continue;
      }
      out.push(`${a.label} vanished at (${fmt(a.x)},${fmt(a.y)})`);
    }
    for (const b of came) {
      // a copy placed exactly on top of its source before it flies: nothing changes on screen
      if (stayed.some((s) => sameLook(s, b))) continue;
      out.push(`${b.label} popped in at (${fmt(b.x)},${fmt(b.y)})`);
    }
    return out;
  }

  window.__jumps = [];
  let last = null;
  const record = (where, issues) => issues.forEach((what) => window.__jumps.push([where, what]));
  const where = () => {
    const [t, s] = window.__cur();
    return `${t}:${s}`;
  };

  const play = scene.play.bind(scene);
  scene.play = async (...anims) => {
    const before = shot();
    record(`${where()} before an animation`, diff(last, before));
    try {
      return await play(...anims);
    } finally {
      last = shot();
    }
  };
  // called by the test once a step has finished (after its redraw/bind)
  window.__jumpMark = (label = 'after the step') => {
    const now = shot();
    record(`${where()} ${label}`, diff(last, now));
    last = now;
  };
  window.__jumpReset = () => {
    last = null;
  };
})();
