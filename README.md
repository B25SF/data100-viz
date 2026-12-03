# Data 100 · step-by-step visualizations

Animated walkthroughs of Data 100 topics. Each one goes step by step, and every number on screen flies in
from where it was computed, so students can see where each value comes from.

| Folder | Topic |
|---|---|
| `01-random-variables` | Random variables, expectation, variance, sums, Bernoulli & binomial |
| `02-bias-variance` | Estimators, bias and variance: many fits, the decomposition, the tradeoff |
| `03-bootstrap` | Bootstrap: resampling, confidence intervals, parameter inference for a slope |
| `04-logistic-regression` | Predictions, cross-entropy, decision boundary, confusion matrix, ROC |
| `05-pca-clustering` | PCA, K-means, hierarchical clustering, silhouette (Disc 13) |

Built with [manim-web](https://github.com/maloyan/manim-web) and [KaTeX](https://katex.org), bundled with
[esbuild](https://esbuild.github.io). Each topic is a static page with no backend.

## Run it

Needs Node 18+, bash (Git Bash on Windows) and Python 3.

```bash
bash build-all.sh                        # builds every topic into site/
python -m http.server 8765 -d site       # open http://localhost:8765/
```

To work on one topic:

```bash
cd 04-logistic-regression
npm ci          # first time only
npm run build   # → dist/
npm run serve   # → http://localhost:8765/
```

There's no watch mode: after editing `src/`, run `npm run build` again and refresh. Pages must be served over
HTTP, because opening `index.html` directly (`file://`) doesn't load ES modules.

**Navigating:** **→** / **←** step forward and back. **C** opens a contents list of every tab and step.
The address bar always holds the current position as `#tab/step` (e.g. `#roc/3`), so links can point at an
exact step.

## Files

```
NN-topic/
  src/index.html     page layout and CSS
  src/main.js        all of the topic's code (see below)
  viz.json           title and tab list shown on the directory page
  package.json       dependencies, plus `npm run build` / `npm run serve`
shared/nav.js        URL #tab/step, contents panel, "All topics" link (bundled into every topic)
shared/stage-fit.js  scales the text over the canvas with the canvas (narrow screens)
tools/build-app.sh   builds one topic → NN-topic/dist/
tools/bundle.mjs     the esbuild step of build-app.sh (see "Shared MathJax" below)
tools/make-landing.mjs   writes the directory page from every viz.json
tools/jump.py        screenshots of chosen steps (Playwright)
tools/flycheck.py    checks every number lands on matching text (Playwright)
tools/smoke.mjs      CI smoke test: every step of every topic in headless Chrome
tools/check-size.mjs CI size check of site/
build-all.sh         builds everything → site/, with shared files in site/lib/
```

`dist/`, `site/` and `node_modules/` are build output and aren't committed.

**Shared MathJax.** manim-web renders TeX with MathJax, an 11 MB file (3.6 MB gzipped). Instead of a copy
inside every topic, `tools/bundle.mjs` points each topic at one shared `lib/mathjax-<hash>.js`, so a student
downloads it once and every other topic takes it from the browser cache. In `site/` it lives in `site/lib/`;
in a single topic's `dist/` it is `dist/lib/`, and the same `../lib/` import finds both. If a manim-web
upgrade changes how it loads MathJax, the build stops with an error that says so.

## How `src/main.js` is organized

All topics follow the same order (05 is older and longer):

1. **Palette and math helpers**: `C` (colors), number formatters `fx` / `f2` / `f3`.
2. **Animation helpers**: `play`, `fly`, `row`, `fillRow`, `tex`, …
   - `row(pieces, x, y)` lays out a line of TeX. A piece `{t, k, c}` is text `t` with key `k` and color `c`.
   - `fillRow(row, {key: source})` flies each `source` onto the piece with that key. This is how every
     number visibly comes from somewhere.
3. **Steps**: objects `{cap, sub, run, fresh}`. `cap` is the caption (`$…$` for math), `run` is the async
   animation, and `fresh: true` marks a step the scene can be rebuilt from when jumping.
4. **`SECTIONS`**: the tabs, `{id, name, group, steps}`, in the order shown. A step can also carry `chapter`;
   05 uses this, through `withChapters`, to split the PCA tabs into chapters.
5. **Navigation**: `goTo`, `openSection`, `renderChrome`.

Example step:

```js
{
  cap: 'The loss for this point is $-\\log(\\hat p)$.',
  run: async () => {
    const r = row(['-\\log(', { t: f3(p), k: 'p', c: C.blue }, ')'], 0, 1);
    await fillRow(r, { p: pLabel });   // pLabel flies into the slot
  },
},
```

Formatting: `npx prettier@3 --write .` (settings in `.prettierrc.json`: 120 columns, single quotes).

manim-web quirks: write `\\` for TeX backslashes in JS strings, use `\lt` / `\gt` instead of `<` / `>`, and
note that a standalone `p` gets rewritten to `\mathit{p}` (the italic p glyph renders badly).

## Adding a topic

1. Copy `03-bootstrap` to e.g. `06-new-topic`. The number sets the order on the directory page, which follows the
   course's lecture order.
2. Change the title in `src/index.html` and `name` in `package.json`.
3. Fill in `viz.json` (title and tabs). The `tabs` must match the `id`s in `SECTIONS`, and the build stops if one doesn't.
4. Add the folder to `directories` in `.github/dependabot.yml`.
5. Run `bash build-all.sh` and `node tools/smoke.mjs site`.

## Testing tools

Each page exposes `window.__goTo(tab, step, instant)`, `__cur()`, `__busy()`, `__err` (the last error a step
threw), `__scene` (the manim-web scene) and `__flyLog`, which the tools use.

The smoke test and size check run on the whole built site and need nothing beyond Node and an installed
Chrome or Edge (set `CHROME=/path/to/browser` to pick one). CI runs both on every push and pull request.

```bash
bash build-all.sh
node tools/check-size.mjs site    # no topic carries its own MathJax; main.js stays under budget
node tools/smoke.mjs site         # every step of every topic: no errors, failed requests or mismatched flights
node tools/smoke.mjs site --play  # the same, played at normal speed, plus checks for visible jumps
```

The smoke test visits each step the way the `#tab/step` links do, so it catches steps that throw, requests that
fail or leave the site (MathJax falling back to its CDN, say), numbers that fly onto different text, and broken
links on the directory page. A failing topic's screenshot goes to `smoke-shots/`.

With `--play` it presses → through every tab instead, so the animations students see actually run, and
`tools/jumpwatch.js` watches for jumps. Every smooth change happens inside `scene.play()`, so anything visible
that moves, pops in or out, changes size or color, or gets reset _between_ two animations (or after a step's
last one) changed in a single frame. That catches setup code that moves something already on screen, a redraw
that re-initializes state when the next step starts, and a flying copy swapped for different-looking text.
A number that lands at a different size from the copy that flew is reported as a warning.

The Python tools look at one topic in more detail:

```bash
pip install playwright && playwright install chromium
cd 04-logistic-regression && npm run serve     # keep this running
python tools/jump.py 0:0,2:5                   # screenshots → tools/shots/
python tools/flycheck.py
```

## CI and hosting

`site/` is plain static files. `.github/workflows/pages.yml` runs on every push to `main` and every pull request:

| Job | What it does |
|---|---|
| format | `prettier --check` (fix with `npx prettier@3 --write .`) |
| build | `bash build-all.sh --ci`, then `tools/check-size.mjs` |
| smoke | `tools/smoke.mjs` in headless Chrome; on failure, screenshots are attached to the run |
| deploy | `main` only, once build and smoke pass: publishes to GitHub Pages, then checks every topic answers |

A formatting problem doesn't hold back a deploy; a failing build or smoke test does, so a broken step never
reaches students. Each run's summary page shows the size and smoke-test tables. Dependabot opens a weekly pull
request for npm updates and a monthly one for GitHub Actions, and CI tests each before you merge.

To publish with GitHub Pages:

1. In Settings → Pages, set Source to "GitHub Actions".
2. Add the Actions variable `PAGES_ENABLED` = `true`.

Pages on a private repo needs a paid GitHub plan. Netlify or Cloudflare Pages can build from a private repo
for free: use build command `bash build-all.sh --ci` and output folder `site`.

## Acknowledgements

The visual style and step-by-step approach come from Grant Sanderson ([3Blue1Brown](https://www.3blue1brown.com))
and his library [Manim](https://github.com/3b1b/manim). The `C` palette is Manim's default palette. Thanks also to
the [Manim Community](https://www.manim.community), whose API manim-web follows.

Thanks also to these open-source projects (all MIT):

- [manim-web](https://github.com/maloyan/manim-web) by Narek Maloyan does all the drawing and animation.
- [KaTeX](https://katex.org) renders the math.
- [esbuild](https://esbuild.github.io) bundles the code.

Their license notices are copied into every build (`dist/THIRD_PARTY_LICENSES.txt`). This project isn't
affiliated with 3Blue1Brown or the Manim Community.
