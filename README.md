# Data 100 · step-by-step visualizations

Animated, interactive walkthroughs of Data 100 discussion topics. Each one goes step by step, and every
number on screen *flies in from where it was computed*, so students can see where each value comes from.

Built with [manim-web](https://www.npmjs.com/package/manim-web) (3Blue1Brown-style animation in the
browser) and [KaTeX](https://katex.org), bundled with [esbuild](https://esbuild.github.io). No framework
and no backend: each one is a static site.

| # | Folder | Topic | Tabs |
|---|---|---|---|
| 01 | [`01-pca-clustering`](01-pca-clustering) | PCA & clustering (Disc 13) | PCA walkthrough, PCA playground, K-means, initialization, hierarchical, linkage & silhouette, K-means / hierarchical playgrounds |
| 02 | [`02-logistic-regression`](02-logistic-regression) | Logistic regression & classification | Predictions, cross-entropy, decision boundary, confusion matrix, ROC + sigmoid / boundary / threshold playgrounds |
| 03 | [`03-random-variables`](03-random-variables) | Random variables *(draft, 7 steps)* | Outcomes → numbers, distributions, histograms |

## Navigating

- **Directory** (`site/index.html`): every topic with all of its tabs. Click a tab to go straight there.
  Press **`/`** to search topics and tabs (Enter opens the first match). Each card has a **Continue** link
  back to wherever you last were in that topic.
- **Inside a topic**:

  | Key / control | Does |
  |---|---|
  | **→** / **Space** / *Next* | next step (animated) |
  | **←** / *Back* | previous step |
  | **C** / *☰ Contents* | panel listing every tab → chapter → step with its caption. Click to jump, **Esc** closes |
  | *← All topics* | back to the directory (only shown in the combined site) |
  | browser **Back** | previous tab |

- **Links point at steps**: the address bar always shows `#<tab>/<step>` (1-based, e.g.
  `02-logistic-regression/index.html#roc/3`). You can bookmark it, refresh, or paste it into slides.

---

## Quick start

Requires **Node ≥ 18**, **bash** (Git Bash works on Windows), and **Python 3** (only used to serve the files).

```bash
# build everything into ./site (directory page + all three apps)
bash build-all.sh
python -m http.server 8765 -d site
# → http://localhost:8765/
```

Working on just one app:

```bash
cd 02-logistic-regression
npm ci            # esbuild, katex, manim-web (versions pinned in package-lock.json)
npm run build     # = bash build.sh → dist/
npm run serve     # = python -m http.server 8765 -d dist → http://localhost:8765/
```

> The pages use ES modules, so they **must be served over HTTP**. Opening `index.html` via `file://` won't work.

There is no watch mode. After editing `src/`, run `npm run build` again and refresh. `build.sh` adds a
content hash to the `main.js` URL (`main.js?v=…`), so the browser won't serve a stale copy.

## Repository layout

```
data100-viz/
├── 01-pca-clustering/
│   ├── src/index.html        page shell + all CSS
│   ├── src/main.js           everything else (one file)
│   ├── attic/                old drafts, not bundled (see attic/README.md)
│   ├── viz.json              title, blurb and tab list for the directory page
│   ├── build.sh              esbuild → dist/, copies KaTeX css + woff2 fonts
│   └── package.json
├── 02-logistic-regression/   same shape
├── 03-random-variables/      same shape
├── shared/
│   └── nav.js                deep links, contents panel, "All topics", resume (bundled into every app)
├── tools/
│   ├── make-landing.mjs      generates the directory page from every NN-*/viz.json
│   ├── jump.py               screenshot any step headlessly
│   └── flycheck.py           audit that numbers fly to matching targets
├── build-all.sh              builds all apps → site/
└── .github/workflows/pages.yml   CI build + GitHub Pages deploy
```

The apps are independent, each with its own `node_modules` and lockfile. The only shared code is
`shared/nav.js`, which esbuild bundles into each app. `dist/` and `site/` are build output and are git-ignored.

## How `src/main.js` is organized

02 and 03 share the same skeleton. 01 is the older codebase and is larger, but works the same way.

1. **Imports, palette `C`, math helpers**: `sig`, `ce`, and number formatters `fx` / `f2` / `f3` that never print `-0`.
2. **Scene + animation helpers**: `play`, `fly`, `row`, `fillRow`, `keep`, `tex`, `ptitle`, …
   - `row(pieces, x, y, opts)` lays out TeX pieces with TeX-like spacing. A piece `{t, k, c}` has text `t`, key `k`, and color `c`.
   - `fillRow(row, {key: sourceMobject})` flies each source onto its matching piece. This is the
     **"every number comes from somewhere"** mechanism.
3. **Content**: arrays of steps `{cap, sub, run, fresh}`.
   - `cap` / `sub` are the caption and subcaption (KaTeX, `$…$` inline).
   - `run` is the async animation for the step.
   - `fresh: true` marks a step the navigator can rebuild the scene from.
4. **`SECTIONS`**: the tabs, `{id, name, group, steps}`. `group` creates the small headers in the tab bar
   (e.g. *Step by step* / *Playgrounds*).
5. **Navigation**: *Next* animates. *Back* and dot-jumps replay from the nearest `fresh` step in `FAST`
   mode (no animation). Everything else (URL `#tab/step`, history, contents panel, home link) lives in
   `shared/nav.js`. The app only calls `nav.sync(sec, cur)` at the end of `renderChrome()` and `nav.start()` on load.
   The contents panel builds itself from `SECTIONS`, using each step's `cap` (first sentence) and `chapter`, so new
   steps appear automatically.

### Adding a step

```js
{
  cap: 'The loss for this point is $-\\log(\\hat p)$.',
  fresh: true,                 // optional: lets Back/jump rebuild from here
  run: async () => {
    const r = row([{ t: '-\\log(', c: C.white }, { t: f3(p), k: 'p', c: C.blue }, { t: ')' }], 0, 1);
    await fillRow(r, { p: pLabel });   // pLabel flies into the slot
  },
},
```

### Adding a topic

1. Copy `03-random-variables` (the smallest) to e.g. `04-bias-variance`. The `NN-` prefix sets the order on the directory page.
2. Change the title in `src/index.html` and the `name` in `package.json`.
3. Edit `viz.json`: `title`, `blurb`, optional `course` / `draft`, and the `tabs` (`id` / `name` / `group`,
   in the same order as `SECTIONS`).
4. `bash build-all.sh`. The build **fails** if a tab id in `viz.json` doesn't exist in `src/main.js`, so the
   directory can't silently point at a tab that was renamed.

### manim-web quirks (already worked around)

- The italic `p` glyph renders badly. `safeTex` rewrites a standalone `p` to `\mathit{p}`.
- A raw `<` or `>` breaks TeX. Use `\lt` and `\gt`.
- In JS strings, write TeX backslashes as `\\`.

## Debug hooks & tools

Each page exposes these hooks for scripting:

| Hook | Does |
|---|---|
| `window.__goTo(section, step, fast?)` | jump to a step (`fast=true` skips animation) |
| `window.__cur()` | `[section, step]` |
| `window.__busy()` | `true` while an animation is running |
| `window.__flyLog = []` | when set, every flight is logged as `[srcTeX, dstTeX, 'tab:step']` |

The Python tools use these hooks through Playwright:

```bash
pip install playwright && playwright install chromium
cd 02-logistic-regression && npm run serve        # in one terminal
python tools/jump.py 0:0,0:3,2:5                  # screenshots → tools/shots/j{tab}_{step}.png
python tools/jump.py 2:5 anim                     # animate into step 5 instead of jumping
python tools/flycheck.py                          # list flights whose source ≠ destination TeX
```

Environment variables: `VIZ_URL` (default `http://localhost:8765/index.html`) and `CHROME` (use a
system Chrome instead of Playwright's Chromium). Headless WebGL runs on SwiftShader, so no GPU is needed.

## Hosting

The output is plain static files, so it can be hosted anywhere. Relative paths are used throughout, so
the site works under a subpath like `/<repo>/`.

**GitHub Pages (set up already).** `.github/workflows/pages.yml` builds all three apps on every push to
`main`. That alone works as a CI check. It deploys `site/` only after Pages is turned on:
repo **Settings → Pages → Source: GitHub Actions**, then add the Actions variable
**`PAGES_ENABLED` = `true`** (Settings → Secrets and variables → Actions → Variables).

> ⚠️ Pages on a **private** repo needs GitHub Pro / Team / Enterprise. Even then, the published site is
> **public** to anyone with the URL. Only Enterprise Cloud can restrict access. Without a paid plan, you can:
> - make the repo public, or
> - keep the source private and deploy `site/` to a separate public repo, Netlify, Cloudflare Pages, or Vercel
>   (all have free tiers that build from a private repo: build command `bash build-all.sh --ci`,
>   output directory `site`).

Each app's `dist/` is about 15 MB, mostly an 11 MB MathJax chunk that manim-web loads lazily, so the
combined site is about 45 MB. That's well within GitHub Pages limits.

## Acknowledgements

The visual style and the step-by-step approach come from **Grant Sanderson ([3Blue1Brown](https://www.3blue1brown.com))**
and his animation library [Manim](https://github.com/3b1b/manim). The color palette in `C` is Manim's
default palette. Thanks also to the [Manim Community](https://www.manim.community), whose ManimCE API is
the one manim-web follows.

These pages wouldn't exist without the following open-source projects, all MIT-licensed:

- [manim-web](https://github.com/maloyan/manim-web) by Narek Maloyan, a TypeScript port of Manim that runs in the browser. It does all the drawing and animation here.
- [KaTeX](https://katex.org), for the math rendering.
- [esbuild](https://esbuild.github.io), for bundling.

`build.sh` writes their license notices to `dist/THIRD_PARTY_LICENSES.txt`, so the notices ship with every build.
This project is not affiliated with or endorsed by 3Blue1Brown or the Manim Community.

## Published versions

These are also published as Claude artifacts:

| App | Artifact id |
|---|---|
| 01 | `2f93e0e3-9c38-4143-a135-b48c2e66cc9e` |
| 02 | `839e26fb-2301-4315-9c12-253997eaefe8` |
| 03 | `c16fa9dd-526b-483c-97e6-b20617ad2d35` |
