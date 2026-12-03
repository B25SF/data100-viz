// Smoke test for the built site: opens every topic in headless Chrome and visits every step of every tab.
//
//   bash build-all.sh && node tools/smoke.mjs site           # jumps to each step, like a #tab/step link
//   node tools/smoke.mjs site --play                         # plays each tab at normal speed, like pressing →
//
// --play is slower but runs the animations students see, and also checks for visible jumps
// (tools/jumpwatch.js): something on screen that moves, pops in or out, or is reset between animations
// instead of during one. A number that lands at a different size from the copy that flew is reported as a
// warning; every other jump fails.
//
// Fails when
//   • a step throws (the page sets window.__err) or the page logs an error,
//   • a request fails, or goes to another host (e.g. MathJax falling back to its CDN),
//   • a number flies onto text that differs from where it took off (as tools/flycheck.py reports;
//     a negative number landing in brackets, -0.5 → (-0.5), counts as the same),
//   • a link on the directory page is broken.
// Uses the Chrome or Edge that is already installed; set CHROME=/path/to/browser to choose one.
// Needs nothing from npm. On failure, a screenshot of each failing topic goes to smoke-shots/.
import { spawn } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const ARGS = process.argv.slice(2);
const PLAY = ARGS.includes('--play');
const SITE = resolve(ARGS.find((a) => !a.startsWith('--')) || 'site');
const JUMPWATCH = readFileSync(new URL('./jumpwatch.js', import.meta.url), 'utf8');
const SHOTS = resolve('smoke-shots');
const STEP_TIMEOUT = 120_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── static server ──
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
};
const server = createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = join(SITE, normalize(path).replace(/^[/\\]+/, ''));
  if (!file.startsWith(SITE) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ── browser ──
function findBrowser() {
  if (process.env.CHROME) return process.env.CHROME;
  const pf = process.env.ProgramFiles,
    pf86 = process.env['ProgramFiles(x86)'],
    local = process.env.LOCALAPPDATA;
  const candidates =
    {
      linux: [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/usr/bin/microsoft-edge',
      ],
      darwin: [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ],
      win32: [
        `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
        `${pf86}\\Google\\Chrome\\Application\\chrome.exe`,
        `${local}\\Google\\Chrome\\Application\\chrome.exe`,
        `${pf86}\\Microsoft\\Edge\\Application\\msedge.exe`,
        `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`,
      ],
    }[process.platform] || [];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('no Chrome or Edge found: set CHROME=/path/to/browser');
  return found;
}

const profile = mkdtempSync(join(tmpdir(), 'smoke-'));
const browser = spawn(
  findBrowser(),
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', // WebGL without a GPU
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let port;
for (let i = 0; i < 100 && !port; i++) {
  try {
    port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
  } catch {
    await sleep(100);
  }
}
if (!port) throw new Error('the browser did not start');

// A page over the DevTools protocol: send(method, params) and on(event, handler).
async function newPage() {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = fail;
  });
  let id = 0;
  const calls = new Map(),
    handlers = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const [ok, fail] = calls.get(m.id);
      calls.delete(m.id);
      m.error ? fail(new Error(m.error.message)) : ok(m.result);
    } else handlers.get(m.method)?.(m.params);
  };
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      calls.set(++id, [ok, fail]);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, timeout) => {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(50)) if (await evaluate(expression)) return;
    throw new Error(`timed out after ${timeout / 1000}s waiting for ${expression}`);
  };
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
  };
  return { send, on: (e, h) => handlers.set(e, h), evaluate, waitFor, close };
}

// Records everything that went wrong on a page, tagged with where the page was at the time.
function watch(page) {
  const problems = [],
    urls = new Map();
  let where = 'loading';
  const add = (msg) => problems.push(`${where}: ${String(msg).split('\n')[0].slice(0, 300)}`);
  page.on('Runtime.exceptionThrown', ({ exceptionDetails: d }) =>
    add(`uncaught ${d.exception?.description || d.text}`),
  );
  page.on(
    'Runtime.consoleAPICalled',
    ({ type, args }) => type === 'error' && add(`console.error ${args.map((a) => a.value ?? a.description).join(' ')}`),
  );
  page.on('Log.entryAdded', ({ entry }) => entry.level === 'error' && entry.source !== 'network' && add(entry.text));
  page.on('Network.requestWillBeSent', ({ requestId, request: { url } }) => {
    urls.set(requestId, url);
    if (/^https?:/.test(url) && !url.startsWith(BASE)) add(`request to another host: ${url}`);
  });
  const favicon = (url) => url?.endsWith('/favicon.ico'); // the browser asks for one; the site has none
  page.on(
    'Network.responseReceived',
    ({ response: r }) => r.status >= 400 && !favicon(r.url) && add(`${r.status} ${r.url.replace(BASE, '')}`),
  );
  page.on(
    'Network.loadingFailed',
    ({ requestId, errorText, canceled }) =>
      !canceled &&
      !favicon(urls.get(requestId)) &&
      add(`failed ${urls.get(requestId)?.replace(BASE, '')}: ${errorText}`),
  );
  return { problems, at: (w) => (where = w) };
}

async function setUp(page) {
  await Promise.all(['Runtime.enable', 'Log.enable', 'Network.enable', 'Page.enable'].map((m) => page.send(m)));
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
}

// ── directory page: every link resolves ──
async function checkDirectory() {
  const page = await newPage();
  const w = watch(page);
  w.at('directory');
  await setUp(page);
  await page.send('Page.navigate', { url: `${BASE}/` });
  await page.waitFor('document.readyState === "complete"', 30_000);
  const links = await page.evaluate('[...document.querySelectorAll("a[href]")].map((a) => a.href)');
  for (const href of new Set(links.map((l) => l.split('#')[0]))) {
    const status = (await fetch(href)).status;
    if (status !== 200) w.problems.push(`directory: link ${href.replace(BASE, '')} → ${status}`);
  }
  await page.close();
  return { links: links.length, problems: w.problems };
}

// ── one topic: every step of every tab ──
async function checkTopic(topic) {
  const t0 = Date.now();
  const page = await newPage();
  const w = watch(page);
  await setUp(page);
  let tabs = 0,
    steps = 0,
    flights = [];
  const warnings = [];
  const takeErr = async (tab, step) => {
    const err = await page.evaluate('(() => { const e = window.__err; window.__err = null; return e; })()');
    if (err) w.problems.push(`tab ${tab} step ${step}: ${err.split('\n')[0]}`);
  };
  try {
    await page.send('Page.navigate', { url: `${BASE}/${topic}/` });
    await page.waitFor('window.__goTo && !window.__busy()', 60_000);
    await page.evaluate('window.__flyLog = []; window.__err = null');
    if (PLAY) await page.evaluate(JUMPWATCH);
    tabs = await page.evaluate('document.querySelectorAll("#tabs button").length');
    if (!tabs) w.problems.push('no tabs');
    for (let tab = 0; tab < tabs; tab++) {
      if (PLAY) {
        // open the tab at step 0, then press → through it at normal speed
        w.at(`tab ${tab} step 0`);
        await page.evaluate(`window.__jumpReset(); window.__goTo(${tab}, 0, true)`);
        await page.waitFor('!window.__busy()', STEP_TIMEOUT);
        await sleep(500); // let the crossfade finish
        await page.evaluate('window.__jumpMark()');
        steps++;
        await takeErr(tab, 0);
        for (let step = 1; ; step++) {
          w.at(`tab ${tab} step ${step}`);
          await page.evaluate(`window.__goTo(${tab}, ${step})`);
          await page.waitFor('!window.__busy()', STEP_TIMEOUT);
          const [t, s] = await page.evaluate('window.__cur()');
          if (t !== tab || s !== step) break;
          await sleep(300);
          await page.evaluate('window.__jumpMark()');
          steps++;
          await takeErr(tab, step);
        }
        continue;
      }
      for (let step = 0; ; step++) {
        w.at(`tab ${tab} step ${step}`);
        await page.evaluate(`window.__goTo(${tab}, ${step}, true)`);
        await page.waitFor('!window.__busy()', STEP_TIMEOUT);
        const [t, s] = await page.evaluate('window.__cur()');
        if (t !== tab || s !== step) break; // past the last step of this tab
        steps++;
        await takeErr(tab, step);
      }
    }
    flights = await page.evaluate('window.__flyLog');
    const same = (s) => s.replace(/ /g, '').replace(/^\((-.*)\)$/, '$1'); // -0.5 is substituted as (-0.5)
    for (const [src, dst, where] of flights)
      if (same(src) !== same(dst)) w.problems.push(`${where}: ${src} flies onto ${dst}`);
    if (PLAY) {
      const jumps = await page.evaluate('window.__jumps');
      const pos = (where) => where.replace(/^(\d+):(\d+)/, 'tab $1 step $2');
      const landings = jumps.filter(([, what]) => what.includes(' lands at '));
      for (const [where, what] of jumps) if (!what.includes(' lands at ')) w.problems.push(`${pos(where)}: ${what}`);
      const ratios = landings.map(([, what]) => Number(what.match(/×([\d.]+)/)?.[1] || 1));
      const big = landings.filter((_, i) => ratios[i] > 1.15 || ratios[i] < 0.87);
      if (big.length)
        warnings.push(
          `${big.length} numbers land at a different size from the copy that flew (×${Math.min(...ratios)} to ×${Math.max(...ratios)}), e.g. ${pos(big[0][0])}: ${big[0][1]}`,
        );
    }
  } catch (e) {
    w.problems.push(`${e.message}`);
  }
  if (w.problems.length) {
    mkdirSync(SHOTS, { recursive: true });
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' }).catch(() => ({}));
    if (data) writeFileSync(join(SHOTS, `${topic}.png`), Buffer.from(data, 'base64'));
  }
  await page.close();
  return {
    topic,
    tabs,
    steps,
    flights: flights.length,
    seconds: Math.round((Date.now() - t0) / 1000),
    problems: w.problems,
    warnings,
  };
}

let results, directory;
try {
  directory = await checkDirectory();
  const topics = readdirSync(SITE)
    .filter((d) => /^\d\d-/.test(d))
    .sort();
  results = [];
  for (const topic of topics) {
    const r = await checkTopic(topic);
    console.log(
      `${r.problems.length ? '✗' : '✓'} ${topic}: ${r.tabs} tabs, ${r.steps} steps, ${r.flights} flights, ${r.seconds}s`,
    );
    for (const p of r.problems) console.log(`    ${p}`);
    for (const p of r.warnings) console.log(`    warning: ${p}`);
    results.push(r);
  }
} finally {
  browser.kill();
  server.close();
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {}
}

for (const p of directory.problems) console.log(`✗ ${p}`);
const failed = results.filter((r) => r.problems.length).length + (directory.problems.length ? 1 : 0);
console.log(
  failed ? `\n${failed} failed` : `\nall ${results.length} topics passed, ${directory.links} directory links ok`,
);

if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = results.map(
    (r) => `| ${r.problems.length ? '❌' : '✅'} ${r.topic} | ${r.tabs} | ${r.steps} | ${r.flights} | ${r.seconds}s |`,
  );
  const details = [
    ...directory.problems.map((p) => `- ❌ ${p}`),
    ...results.flatMap((r) => r.problems.map((p) => `- ❌ ${r.topic} · ${p}`)),
    ...results.flatMap((r) => r.warnings.map((p) => `- ⚠️ ${r.topic} · ${p}`)),
  ];
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      PLAY ? '### Playback test (normal speed, with jump checks)' : '### Smoke test',
      '',
      '| Topic | Tabs | Steps | Flights | Time |',
      '|---|--:|--:|--:|--:|',
      ...rows,
      '',
      ...details,
      '',
    ].join('\n'),
  );
}
process.exit(failed ? 1 : 0);
