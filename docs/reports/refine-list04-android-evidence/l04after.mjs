// List 04 "after" on the A16, in one CDP session (ph.sh must not run meanwhile: it resets the forward):
//  1. serve the branch bundle (built with --base https://l04.invalid/) into the running app and boot it;
//  2. open thread 2 and put its shared post (message 365) on screen with adb swipes;
//  3. count every API request by route for <seconds>, no touches;
//  4. bring each video of the thread on screen once (item 4: the new code keeps it) and read the media store index.
// usage: node l04after.mjs <distDir> <seconds> <out.json>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { adb, connect, sleep } from './l04cdp.mjs';

const [dist, seconds = '600', out = 'after.json'] = process.argv.slice(2);
const c = await connect();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
await c.send('Network.enable', {});
const reqs = new Map();
c.on((msg) => {
  if (msg.method === 'Network.requestWillBeSent') {
    const { request, requestId } = msg.params;
    reqs.set(requestId, { url: request.url, method: request.method, at: Date.now(), status: null });
  } else if (msg.method === 'Network.responseReceived') {
    const r = reqs.get(msg.params.requestId); if (r) r.status = msg.params.response.status;
  }
});

// ─── 1. serve ────────────────────────────────────────────────────────────────────────────────────────────────────
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };
let served = 0, missing = [];
c.on((msg) => {
  if (msg.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = msg.params;
  const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
  const file = path.resolve(dist, rel);
  if (!file.startsWith(path.resolve(dist)) || !existsSync(file)) {
    missing.push(rel);
    void c.send('Fetch.fulfillRequest', { requestId, responseCode: 404, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }], body: '' });
    return;
  }
  served += 1;
  void c.send('Fetch.fulfillRequest', { requestId, responseCode: 200, body: readFileSync(file).toString('base64'), responseHeaders: [
    { name: 'Content-Type', value: types[path.extname(file)] || 'application/octet-stream' },
    { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Cache-Control', value: 'no-store' },
  ] });
});
await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://l04.invalid/*', requestStage: 'Request' }] });
const built = readFileSync(path.join(dist, 'index.html'), 'utf8');
const tags = [...built.matchAll(/<(?:script type="module"|link rel="modulepreload"|link rel="stylesheet") crossorigin [^>]*https:\/\/l04\.invalid\/assets\/[^>]*>(?:<\/script>)?/g)].map((m) => m[0]);
const original = await c.evaluate(`fetch('/index.html', { cache: 'no-store' }).then(r => r.text())`, { awaitPromise: true });
const stripped = original
  .replace(/<script type="module" crossorigin src="\/assets\/[^"]+"><\/script>\s*/, '')
  .replace(/<link rel="modulepreload" crossorigin href="\/assets\/[^"]+">\s*/g, '')
  .replace(/<link rel="stylesheet" crossorigin href="\/assets\/[^"]+">\s*/g, '');
if (stripped === original || tags.length < 2) throw new Error('could not swap the asset tags');
const html = stripped.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
const swap = `(() => {
  if (location.origin !== 'https://localhost' || window.__l04Swapped) return;
  const html = ${JSON.stringify(html)};
  const go = () => { if (window.__l04Swapped) return; window.__l04Swapped = true; document.open(); document.write(html); document.close(); };
  if (window.Capacitor) { go(); return; }
  let held;
  Object.defineProperty(window, 'Capacitor', { configurable: true, get() { return held; },
    set(value) { held = value; Object.defineProperty(window, 'Capacitor', { configurable: true, writable: true, value }); go(); } });
})();`;
await c.send('Page.enable', {});
await c.send('Page.addScriptToEvaluateOnNewDocument', { source: swap });
await c.evaluate('location.reload(); 1');
let boot = null;
for (let i = 0; i < 300 && !boot; i += 1) {
  await sleep(200);
  try {
    const info = JSON.parse(await c.evaluate(`JSON.stringify({ entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()), cap: typeof window.Capacitor, plat: window.Capacitor?.getPlatform?.(), native: window.Capacitor?.isNativePlatform?.(), swapped: !!window.__l04Swapped, path: location.pathname, root: document.getElementById('root')?.childElementCount || 0 })`));
    if (info.swapped && info.root > 0) boot = info;
  } catch { /* reloading */ }
}
if (!boot) throw new Error('served bundle did not start');
log('SERVED', JSON.stringify(boot));
await sleep(4000);

// ─── 2. thread 2, its shared post on screen ──────────────────────────────────────────────────────────────────────
const rect = (id) => c.evaluate(`(() => { const n = document.querySelector('.main-chat-body [data-message-id="${id}"]'); if (!n) return null; const r = n.getBoundingClientRect(); return JSON.stringify({ top: Math.round(r.top), bottom: Math.round(r.bottom) }); })()`).then((v) => (v ? JSON.parse(v) : null));
// The chat stays mounted behind the list on this layout: open = its Back button is the element at its own centre.
const chatOpen = async () => Boolean(await c.evaluate(`(() => { const b = document.querySelector('button[aria-label="Back to conversations"]'); if (!b) return false; const r = b.getBoundingClientRect(); if (!r.width) return false; return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`));
if (!(await chatOpen())) {
  if (!(await c.evaluate(`!!document.querySelector('.main-thread-row[data-message-list-id="2"]')`))) await c.tap(`document.querySelector('button.main-dock-btn[aria-label=Messages]')`);
  await sleep(1500);
  await c.evaluate(`document.querySelector('.main-thread-row[data-message-list-id="2"]')?.scrollIntoView({ block: 'center' }); 1`);
  await sleep(500);
  await c.tap(`document.querySelector('.main-thread-row[data-message-list-id="2"]')`);
  await sleep(5000);
}
if (!(await chatOpen())) throw new Error('thread 2 did not open');
const swipe = (fromY, toY, ms = 700) => { if (!c.front()) throw new Error('Rora not in front'); adb('shell', 'input', 'swipe', '540', String(fromY), '540', String(toY), String(ms)); };
for (let i = 0; i < 14; i += 1) {
  const r = await rect(365);
  if (r && r.top >= 90 && r.bottom <= 730) break;
  const delta = r ? Math.round(((r.top < 90 ? 98 - r.top : 722 - r.bottom)) * 2.8125) : 1200;
  const d = Math.max(-1200, Math.min(1200, delta));
  const from = d > 0 ? 700 : 1700;
  swipe(from, from + d, Math.abs(d) < 120 ? 900 : 700);
  await sleep(1200);
}
const placed = await rect(365);
log('SHARED POST', JSON.stringify(placed));
if (!placed || placed.top < 85 || placed.bottom > 735) throw new Error('shared post not on screen');
await sleep(10000);

// ─── 3. idle count ───────────────────────────────────────────────────────────────────────────────────────────────
const route = (url, method) => {
  let u; try { u = new URL(url); } catch { return null; }
  if (!/rorasocial\.com$/.test(u.hostname)) return null;
  if (u.pathname.startsWith('/media/v1/o/')) return `${method} media`;
  return `${method} ${u.pathname.replace(/\/\d+(?=\/|$)/g, '/#').replace(/\/[A-Za-z0-9_-]{20,}(?=\/|$)/g, '/<id>')}`;
};
const start = Date.now();
const startInfo = await c.evaluate(`JSON.stringify({ path: location.pathname, vis: document.visibilityState, entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()) })`);
log('COUNTING', startInfo);
await sleep(Number(seconds) * 1000);
const endInfo = await c.evaluate(`JSON.stringify({ path: location.pathname, vis: document.visibilityState })`);
const endPlaced = await rect(365);
const counts = {}, s304 = {}, events = [];
for (const r of reqs.values()) {
  if (r.at < start) continue;
  const key = route(r.url, r.method);
  if (!key) continue;
  counts[key] = (counts[key] || 0) + 1;
  if (r.status === 304) s304[key] = (s304[key] || 0) + 1;
  events.push([Math.round((r.at - start) / 1000), key, r.status]);
}
const idle = { seconds: Math.round((Date.now() - start) / 1000), boot, placed, endPlaced, start: JSON.parse(startInfo), end: JSON.parse(endInfo),
  total: Object.values(counts).reduce((a, b) => a + b, 0), counts, status304: s304, events, served, missing: [...new Set(missing)].slice(0, 20) };
writeFileSync(out, JSON.stringify(idle, null, 2));
log('IDLE', JSON.stringify({ total: idle.total, counts }));

// ─── 4. item 4: every video of the thread on screen once, then the store ─────────────────────────────────────────
const storeIndex = () => c.evaluate(`(async () => { const cc = await caches.open('rora-media-v1'); const r = await cc.match('https://rora-media.cache/index.json'); const rows = r ? await r.json() : []; return JSON.stringify(rows.filter(x => /^video/.test(x.type || '') && !x.negative).map(x => x.url.replace(/^.*\\/o\\//, '').slice(0, 24))); })()`, { awaitPromise: true }).then(JSON.parse);
const before = await storeIndex();
const videos = JSON.parse(await c.evaluate(`JSON.stringify([...document.querySelectorAll('.main-chat-body video')].map(v => ({ id: v.closest('[data-message-id]')?.dataset.messageId, key: (v.currentSrc || v.src || '').replace(/^.*\\/o\\//, '').slice(0, 24), blob: (v.currentSrc || '').startsWith('blob:') })))`));
log('VIDEOS', JSON.stringify(videos));
for (const v of videos) {
  if (v.blob) continue;
  await c.evaluate(`document.querySelector('.main-chat-body [data-message-id="${v.id}"] video')?.scrollIntoView({ block: 'center' }); 1`);
  await sleep(1500);
}
let after = before;
for (let i = 0; i < 90; i += 1) {
  after = await storeIndex();
  const want = videos.filter((v) => !v.blob).every((v) => after.includes(v.key) || !v.key || v.key.startsWith('blob:'));
  if (want) break;
  await sleep(2000);
}
const keep = { before: before.length, after: after.length, kept: videos.filter((v) => !v.blob && after.includes(v.key)).map((v) => v.id),
  notKept: videos.filter((v) => !v.blob && !after.includes(v.key)).map((v) => v.id), alreadyBlob: videos.filter((v) => v.blob).map((v) => v.id) };
writeFileSync(out.replace(/\.json$/, '-videos.json'), JSON.stringify({ videos, keep }, null, 2));
log('KEEP', JSON.stringify(keep));
await c.send('Fetch.disable').catch(() => {});
c.close();
log('DONE');
