// Idle reads, by route, over a window, through CDP Network (every request the WebView makes to the API).
// usage: node l04idle.mjs <seconds> <out.json> [--serve <distDir>]
//   --serve: first load the bundle in <distDir> (built with --base https://l04.invalid/) into the running app,
//            keep serving it, and measure that.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { connect, sleep } from './l04cdp.mjs';

const [seconds = '600', out = 'idle.json'] = process.argv.slice(2);
const serveAt = process.argv.indexOf('--serve');
const dist = serveAt > 0 ? process.argv[serveAt + 1] : null;
const c = await connect();
await c.send('Network.enable', {});

if (dist) await serveBundle(c, dist);

const reqs = new Map();
c.on((msg) => {
  if (msg.method === 'Network.requestWillBeSent') {
    const { request, requestId, type } = msg.params;
    reqs.set(requestId, { url: request.url, method: request.method, type, at: Date.now(), status: null, cache: false });
  } else if (msg.method === 'Network.responseReceived') {
    const r = reqs.get(msg.params.requestId);
    if (r) { r.status = msg.params.response.status; r.cache = Boolean(msg.params.response.fromDiskCache || msg.params.response.fromServiceWorker); }
  } else if (msg.method === 'Network.requestServedFromCache') {
    const r = reqs.get(msg.params.requestId); if (r) r.cache = true;
  }
});

const route = (url, method) => {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/rorasocial\.com$/.test(u.hostname)) return null;
  if (u.pathname.startsWith('/media/v1/o/')) return `${method} media`;
  const p = u.pathname.replace(/\/\d+(?=\/|$)/g, '/#').replace(/\/[A-Za-z0-9_-]{20,}(?=\/|$)/g, '/<id>');
  return `${method} ${p}`;
};

const start = Date.now();
const startInfo = await c.evaluate(`JSON.stringify({ path: location.pathname, vis: document.visibilityState, entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()) })`);
await sleep(Number(seconds) * 1000);
const endInfo = await c.evaluate(`JSON.stringify({ path: location.pathname, vis: document.visibilityState })`);
const counts = {};
const s304 = {};
for (const r of reqs.values()) {
  if (r.at < start) continue;
  const key = route(r.url, r.method);
  if (!key) continue;
  counts[key] = (counts[key] || 0) + 1;
  if (r.status === 304) s304[key] = (s304[key] || 0) + 1;
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);
const result = { seconds: Math.round((Date.now() - start) / 1000), start: JSON.parse(startInfo), end: JSON.parse(endInfo), total, counts, status304: s304 };
writeFileSync(out, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
if (!dist) c.close();
else { console.log('SERVING-STILL'); globalThis.__l04 = c; }

// ─── serving a built bundle into the running app ─────────────────────────────────────────────────────────────────
async function serveBundle(cdp, dir) {
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  cdp.on((msg) => {
    if (msg.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = msg.params;
    const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
    const file = path.join(dir, rel);
    if (!file.startsWith(path.resolve(dir)) || !existsSync(file)) {
      void cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 404, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }], body: '' });
      return;
    }
    const body = readFileSync(file).toString('base64');
    void cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, body, responseHeaders: [
      { name: 'Content-Type', value: types[path.extname(file)] || 'application/octet-stream' },
      { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Cache-Control', value: 'no-store' },
    ] });
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://l04.invalid/*', requestStage: 'Request' }] });
  // The app's own index.html (with its start screen), its 2.2.19w asset tags swapped for the built ones.
  const built = readFileSync(path.join(dir, 'index.html'), 'utf8');
  const tags = [...built.matchAll(/<(script type="module"|link rel="modulepreload"|link rel="stylesheet") crossorigin [^>]*https:\/\/l04\.invalid\/assets\/[^>]*>(<\/script>)?/g)].map((m) => m[0]);
  const original = await cdp.evaluate(`fetch('/index.html', { cache: 'no-store' }).then(r => r.text())`, { awaitPromise: true });
  const stripped = original
    .replace(/<script type="module" crossorigin src="\/assets\/[^"]+"><\/script>\s*/, '')
    .replace(/<link rel="modulepreload" crossorigin href="\/assets\/[^"]+">\s*/g, '')
    .replace(/<link rel="stylesheet" crossorigin href="\/assets\/[^"]+">\s*/g, '');
  if (stripped === original || tags.length < 2) throw new Error('could not swap the asset tags');
  const html = stripped.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
  // At the next document's start (before its parser runs anything), once the native bridge is in, write that page.
  const swap = `(() => {
    if (location.origin !== 'https://localhost' || window.__l04Swapped) return;
    const html = ${JSON.stringify(html)};
    const go = () => { if (window.__l04Swapped) return; window.__l04Swapped = true; document.open(); document.write(html); document.close(); };
    if (window.Capacitor) { go(); return; }
    let held;
    Object.defineProperty(window, 'Capacitor', { configurable: true, get() { return held; },
      set(value) { held = value; Object.defineProperty(window, 'Capacitor', { configurable: true, writable: true, value }); go(); } });
  })();`;
  await cdp.send('Page.enable', {});
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: swap });
  await cdp.evaluate('location.reload(); 1');
  // Wait for the new entry to run.
  for (let i = 0; i < 300; i += 1) {
    await sleep(200);
    try {
      const v = await cdp.evaluate(`JSON.stringify({ entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()), cap: typeof window.Capacitor, plat: window.Capacitor?.getPlatform?.(), swapped: !!window.__l04Swapped, path: location.pathname, root: document.getElementById('root')?.childElementCount || 0 })`);
      const info = JSON.parse(v);
      if (info.swapped && info.root > 0) { console.log('SERVED', v); return; }
    } catch { /* reloading */ }
  }
  throw new Error('served bundle did not start');
}
