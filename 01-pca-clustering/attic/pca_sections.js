  {
    id: 'pca-variance', name: 'Variance & PC1', group: 'PCA',
    steps: [
      {
        cap: 'Project every point onto a unit direction $\\mathbf{v}$. Start with $\\mathbf{v} = (1, 0)$.',
        sub: 'Each point slides straight down onto the line; where it lands is $z = \\tilde{\\mathbf{x}} \\cdot \\mathbf{v}$. The variance of the $z$’s is the average area of the squares.',
        run: async () => {
          await pcaCenteredBase();
          await varianceBeat([1, 0], ['1', '0'], { flatten: false });
          const note = keep(await texL('= \\mathrm{Var}(x_1):\\ \\text{along } x_1 \\text{ we keep only feature 1}', 1.4, -2.55, { size: 22, color: C.grey, maxW: 5.4 }));
          await play(write(note[0], 0.6));
        },
      },
      {
        cap: 'Now $\\mathbf{v} = (0.8, 0.6)$: project, then turn the line flat into a number line.',
        sub: 'Same recipe. The total variance is fixed; the direction decides how much is <span style="color:#5CD0B3">captured</span> and how much is <span style="color:#9A72AC">left over</span>.',
        run: async () => {
          await clearWork();
          if (S.flat) { await play(dimPlane(false)); S.flat = false; }
          await varianceBeat([0.8, 0.6], ['0.8', '0.6'], { flatten: true });
          const tot = keep(await row(['\\text{total} = \\mathrm{Var}(x_1)+\\mathrm{Var}(x_2) =', { t: f3(VAR1) }, '+', { t: f3(VAR2) }, '=', { t: f3(TOTAL), c: C.white }], 1.4, -2.5, { size: 22, color: C.grey, gap: 0.05, maxW: 5.4 }));
          await play(tot.map((m) => fadeIn(m, 0.4)));
          const cap = capVar([0.8, 0.6]);
          const bar = stackBar(cap, TOTAL, -3.45); keep(bar);
          const bl = keep([tex(`\\text{captured } ${f3(cap)}`, [2.6, -3.0, 0], { size: 20, color: C.teal }), tex(`\\text{remaining } ${f3(TOTAL - cap)}`, [5.6, -3.0, 0], { size: 20, color: C.purple })]);
          await play(bar.map((b) => growRightOrFade(b)), bl.map((m) => fadeIn(m, 0.5)));
        },
      },
      {
        cap: '<b>Drag the white handle</b> to rotate $\\mathbf{v}$. PC1 is the direction that captures the most variance.',
        sub: 'Yellow dots: the projections, also shown on the number line. The yellow tick on the bar marks what PC1 captures.',
        controls: liveControls('rv', false),
        run: async () => {
          await clearWork();
          if (S.flat) { await play(dimPlane(false)); S.flat = false; }
          // the table makes room for the live view
          const tab = [S.ptabHdr, ...S.ptab.flat(), S.pcenHdr, ...S.pcen.flat()].filter(Boolean);
          await play(tab.map((m) => fadeOut(m, 0.4)));
          tab.forEach((m) => scene.remove(m));
          liveSetup({ pts: P_CEN, ang: Math.atan2(0.6, 0.8), dragPts: false, sq: true, pcs: false });
        },
        bind: () => liveBind('rv'),
      },
      {
        cap: 'PC1 = $\\mathbf{v}_1$. PC2 = $\\mathbf{v}_2$ must be <b>orthogonal</b> to it.',
        sub: 'With 2 features there are at most 2 PCs. Their captured variances add back up to the total.',
        ans: 'Q2(d): if every feature has variance 1, PC1 + PC2 capture $1 \\times 2 = 2$ in total',
        run: async () => {
          if (S.lv && S.lv.objs) scene.remove(...S.lv.objs);
          S.lv = null; S.redraw = null; S.draggables = null; hud(null);
          await clearWork();
          const v1 = unit(PC1_ANG), v2 = [-v1[1], v1[0]];
          S.v = v1; S.v1 = v1; S.v2 = v2;
          const l1 = dirLine(v1, C.yellow, 3), l2 = dirLine(v2, C.pink, 3);
          keep(l1, l2); S.l1 = l1; S.l2 = l2;
          const r1 = keep(await row([{ t: '\\mathbf{v}_1', c: C.yellow }, '=(', { t: f2(v1[0]), k: 'a', c: C.yellow }, ',', { t: f2(v1[1]), k: 'b', c: C.yellow }, ')'], 1.4, 3.3, { size: 28, gap: 0.04 }));
          const r2 = keep(await row([{ t: '\\mathbf{v}_2', c: C.pink }, '=(', { t: f2(v2[0]), k: 'a', c: C.pink }, ',', { t: f2(v2[1]), k: 'b', c: C.pink }, ')'], 4.2, 3.3, { size: 28, gap: 0.04 }));
          S.r1 = r1; S.r2 = r2;
          await play(create(l1, 0.6), r1.map((m) => fadeIn(m, 0.4)));
          await play(create(l2, 0.6), r2.map((m) => fadeIn(m, 0.4)));
          pfront();
          const dp = keep(await row(['\\mathbf{v}_1\\cdot\\mathbf{v}_2 =', { t: f2(v1[0]), k: 'a' }, '\\cdot', { t: sgn(v2[0]), k: 'c' }, '+', { t: f2(v1[1]), k: 'b' }, '\\cdot', { t: f2(v2[1]), k: 'd' }, '\\approx', { t: '0', k: 'v', c: C.yellow }], 1.4, 2.5, { size: 28, gap: 0.06 }));
          const slots = ['a', 'c', 'b', 'd'].map((k) => dp.byKey(k));
          await play(dp.filter((m) => !slots.includes(m) && m !== dp.byKey('v')).map((m) => fadeIn(m, 0.3)));
          await fly([[r1.byKey('a'), slots[0]], [r2.byKey('a'), slots[1]], [r1.byKey('b'), slots[2]], [r2.byKey('b'), slots[3]]], 0.8);
          await play(write(dp.byKey('v'), 0.4));
          const c1 = capVar(v1), c2 = capVar(v2);
          const vv = keep(await row([{ t: f3(c1), k: 'a', c: C.yellow }, '+', { t: f3(c2), k: 'b', c: C.pink }, '=', { t: f3(c1 + c2), k: 's' }, '=', { t: '\\text{total variance}', c: C.grey }], 1.4, 1.5, { size: 28, gap: 0.08 }));
          const lab = keep([tex('\\text{captured by PC1}', [2.0, 1.0, 0], { size: 18, color: C.yellow }), tex('\\text{captured by PC2}', [3.65, 1.0, 0], { size: 18, color: C.pink })]);
          await play(vv.map((m) => write(m, 0.5)), lab.map((m) => fadeIn(m, 0.5)));
          const bar = stackBar(c1, TOTAL, 0.35);
          bar[0].setColor(C.yellow); bar[1].setColor(C.pink);
          keep(bar);
          await play(bar.map((b) => growRightOrFade(b)));
        },
      },
      {
        cap: 'The <b>PCA plot</b>: plot every point at its latent features $(z_1, z_2)$.',
        sub: '$z_1 = \\tilde{\\mathbf{x}} \\cdot \\mathbf{v}_1$ and $z_2 = \\tilde{\\mathbf{x}} \\cdot \\mathbf{v}_2$. Geometrically, we just turn the cloud so PC1 lies along the x-axis.',
        ans: 'PCA plot: PC1 on the x-axis, PC2 on the y-axis (course notes)',
        run: async () => {
          const keepLines = [S.l1, S.l2];
          await play(S.work.filter((m) => !keepLines.includes(m) && !S.r1.includes(m) && !S.r2.includes(m)).map((m) => fadeOut(m, 0.4)));
          S.work = S.work.filter((m) => keepLines.includes(m) || S.r1.includes(m) || S.r2.includes(m));
          const v1 = S.v1, v2 = S.v2;
          const v1r = v1.map((x) => +f2(x)), v2r = v2.map((x) => +f2(x));
          // worked example for point 1, coordinates fly in from the centered row and from v1, v2
          const p = P_CEN[0];
          const ptRow = keep(await row([{ t: '\\tilde{\\mathbf{x}}_1 = (', c: C.grey }, { t: f2(p[0]), k: 'x', c: C.yellow }, ',', { t: f2(p[1]), k: 'y', c: C.yellow }, { t: ')', c: C.grey }], 1.4, 2.5, { size: 28, gap: 0.05 }));
          await play(ptRow.map((m) => fadeIn(m, 0.4)));
          const zrows = [];
          for (const [k, vr, vrow, col] of [[1, v1r, S.r1, C.yellow], [2, v2r, S.r2, C.pink]]) {
            const z = p[0] * vr[0] + p[1] * vr[1];
            const r = keep(await row([{ t: `z_${k}`, c: col }, '=', { t: sgn(p[0]), k: 'x' }, '\\cdot', { t: sgn(vr[0]), k: 'a', c: col }, '+', { t: sgn(p[1]), k: 'y' }, '\\cdot', { t: sgn(vr[1]), k: 'b', c: col }, '\\approx', { t: f2(z), k: 'v', c: col }], 1.4, 1.75 - (k - 1) * 0.7, { size: 28, gap: 0.05, maxW: 5.4 }));
            const slots = ['x', 'a', 'y', 'b'].map((kk) => r.byKey(kk));
            await play(r.filter((m) => !slots.includes(m) && m !== r.byKey('v')).map((m) => fadeIn(m, 0.3)));
            await fly([[ptRow.byKey('x'), slots[0]], [vrow.byKey('a'), slots[1]], [ptRow.byKey('y'), slots[2]], [vrow.byKey('b'), slots[3]]], 0.8);
            await play(write(r.byKey('v'), 0.4));
            zrows.push(r);
          }
          // the PC coordinates of point 1, then of everyone: turn the whole cloud
          const target = [zOf(p, v1), zOf(p, v2)];
          const pin = tex(`(${f2(target[0])},\\ ${f2(target[1])})`, [PX(target[0]) - 0.1, PY(target[1]) - 0.45, 0], { size: 22, color: C.white });
          const ax = S.paxes || [];
          const xlabs = ax.slice(-2);
          await play(S.pdots.map((d) => fadeOut(d.lab, 0.3)), xlabs.map((m) => fadeOut(m, 0.3)));
          await play([...S.pdots.map((d) => d.dot), S.l1, S.l2].map((m) => rotAbout(m, -PC1_ANG, ORIGIN_W(), 1.8)));
          const pcl = keep([tex('\\text{PC1}', [PX(PHI) - 0.35, PY(0) - 0.3, 0], { size: 22, color: C.yellow }), tex('\\text{PC2}', [PX(0) + 0.45, PY(PHI) - 0.2, 0], { size: 22, color: C.pink })]);
          keep(pin);
          await play(pcl.map((m) => write(m, 0.5)), write(pin, 0.6), indicate(S.pdots[0].dot));
          S.pcaPlot = true;
          setHover(P_CEN.map((c, i) => ({ w: PW([zOf(c, v1), zOf(c, v2)]), html: () => `<b>point ${i + 1}</b><br>(z₁, z₂) = (${f2(zOf(c, v1))}, ${f2(zOf(c, v2))})` })));
        },
      },
    ],
  },
