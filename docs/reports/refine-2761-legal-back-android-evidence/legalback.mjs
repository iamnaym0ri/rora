// #2761 on the A16 as 28: open each reader from Settings › Legal (or from a reader's tab/footer, which keeps the origin),
// then go back once with the Back key, the edge swipe or the page's arrow, and record where that one step landed.
// Navigation taps, the Back key and swipes only: nothing typed, submitted or accepted; no account touched.
// usage: node legalback.mjs <distDir|installed> <out.json> <case,...>
//   case = <reader>:<method>; reader = terms|privacy|upcoming|history|contact|guidelines|childsafety|takedown;
//   method = key|swipe|arrow; the extra case "leave" checks the next Backs from Settings › Legal.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { adb, connect, sleep } from '../../../../tmp-scripts/l04cdp.mjs';

const [dist, out, which = 'terms:key'] = process.argv.slice(2);
const c = await connect();
const rows = [];
const save = () => writeFileSync(out, JSON.stringify(rows, null, 1));

if (dist !== 'installed') {
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  c.on((msg) => {
    if (msg.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = msg.params;
    const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
    const file = path.resolve(dist, rel);
    if (!file.startsWith(path.resolve(dist)) || !existsSync(file)) {
      void c.send('Fetch.fulfillRequest', { requestId, responseCode: 404, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }], body: '' });
      return;
    }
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
      const info = JSON.parse(await c.evaluate(`JSON.stringify({ entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()), swapped: !!window.__l04Swapped, root: document.getElementById('root')?.childElementCount || 0 })`));
      if (info.swapped && info.root > 0) boot = info;
    } catch { /* reloading */ }
  }
  if (!boot) throw new Error('served bundle did not start');
  rows.push({ label: 'served', ...boot }); save();
  console.log('SERVED', JSON.stringify(boot));
  await sleep(5000);
} else {
  const entry = await c.evaluate(`[...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()).join(',')`);
  rows.push({ label: 'installed', entry }); save();
  console.log('INSTALLED', entry);
}

// Where we are: the route, whether a reader shows, and Settings' header (its open section's title, or "Settings").
const state = async (label) => {
  const s = JSON.parse(await c.evaluate(`JSON.stringify({ path: location.pathname + location.hash, idx: history.state && history.state.idx,
    reader: (() => { const p = document.querySelector('.info-page'); return p && p.getBoundingClientRect().width > 0 ? (document.querySelector('.info-title-row h1') || {}).textContent || '?' : null; })(),
    settings: (() => { const h = document.querySelector('.main-settings-page-title'); return h ? h.textContent + (h.getBoundingClientRect().width ? '' : ' (hidden)') : null; })() })`));
  const row = { label, t: new Date().toISOString(), ...s };
  rows.push(row); save();
  console.log(label.padEnd(26), String(row.path).padEnd(28), 'idx', row.idx, '| reader', row.reader, '| settings', row.settings);
  return row;
};
const front = () => { if (!c.front()) throw new Error('Rora not in front'); };
const backKey = async () => { front(); adb('shell', 'input', 'keyevent', '4'); await sleep(1800); };
// An edge swipe to the right, from 7 css px (20 device px), on a row where it starts on no link, button or field.
const swipe = async () => {
  const y = await c.evaluate(`(() => { for (let y = 260; y < 760; y += 10) { const el = document.elementFromPoint(8, y); if (el && !el.closest('input,textarea,select,a,button,nav')) return y; } return 400; })()`);
  front();
  const Y = Math.round(y * 2.8125);
  adb('shell', 'input', 'swipe', '20', String(Y), '900', String(Y), '260');
  await sleep(1900);
};
const tapArrow = async () => { await c.tap(`document.querySelector('.info-brand-row .info-back')`); await sleep(1800); };
const byText = (re, scope = 'button, a') => `[...document.querySelectorAll('${scope}')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
const tapText = async (re, scope) => {
  const el = byText(re, scope);
  for (let i = 0; i < 100 && !(await c.evaluate(`!!(${el})`)); i += 1) await sleep(100);
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`); await sleep(500);
  await c.tap(el);
};
const waitFor = async (expr, ms = 20000) => {
  for (let t = 0; t < ms; t += 200) { if (await c.evaluate(`!!(${expr})`)) return true; await sleep(200); }
  throw new Error('timed out: ' + expr);
};

// Settings › Legal, from wherever Rora is: the Joined feed, the menu, Settings, the Legal section.
async function toSettingsLegal() {
  if (await c.evaluate(`!!(${byText('/^Open Terms$/')})`)) return;
  if (!/^\/settings/.test(await c.evaluate('location.pathname'))) {
    if (await c.evaluate(`!!document.querySelector('.info-page')`)) throw new Error('on a reader, not Settings');
    await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Feed"]')`); await sleep(1400);
    await c.tap(`document.querySelector('button.main-mobile-overflow-btn')`); await sleep(1200);
    await c.tap(byText('/^settings$/i'));
    await waitFor(`/^\\/settings/.test(location.pathname)`); await sleep(2200);
  }
  const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
  await waitFor(legal, 10000);
  await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`); await sleep(400); await c.tap(legal); await sleep(1500);
}

const READERS = {
  terms: { open: async () => { await tapText('/^Open Terms$/'); }, title: 'Terms of Service' },
  privacy: { open: async () => { await tapText('/^Open Privacy$/'); }, title: 'Privacy Policy' },
  upcoming: { via: 'terms', open: async () => { await tapText('/^Upcoming$/', '.info-page-links a'); }, title: 'Upcoming updates' },
  history: { via: 'terms', open: async () => { await tapText('/^History$/', '.info-page-links a'); }, title: 'Legal history' },
  contact: { via: 'terms', open: async () => { await tapText('/^Contact us$/', '.info-page-links a'); }, title: null },
  guidelines: { via: 'terms', open: async () => { await tapText('/^Community guidelines$/', '.info-safety-links a'); }, title: null },
  childsafety: { via: 'terms', open: async () => { await tapText('/^Child safety standards$/', '.info-safety-links a'); }, title: null },
  takedown: { via: 'terms', open: async () => { await tapText('/^Request intimate image removal$/', '.info-safety-links a'); }, title: null },
};

async function openReader(name) {
  const reader = READERS[name];
  if (reader.via) {
    await READERS[reader.via].open();
    await waitFor(`document.querySelector('.info-page')`);
    await sleep(1500);
  }
  await reader.open();
  await waitFor(reader.title ? `(document.querySelector('.info-title-row h1') || {}).textContent === ${JSON.stringify(reader.title)}`
    : `document.querySelector('.info-page') && !/\\/terms$/.test(location.pathname)`);
  await sleep(2000);
}

const results = {};
try {
  await c.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur(); 1`);
  for (const kase of which.split(',')) {
    if (kase === 'leave') {
      await toSettingsLegal();
      const at = await state('leave:legal');
      await backKey(); const one = await state('leave:back1');
      await backKey(); const two = await state('leave:back2');
      results.leave = { at: at.settings, back1: [one.path, one.settings], back2: [two.path, two.settings] };
      console.log('RESULT leave', JSON.stringify(results.leave));
      continue;
    }
    const [name, method] = kase.split(':');
    await toSettingsLegal();
    const legal = await state(`${kase}:legal`);
    await openReader(name);
    const reader = await state(`${kase}:reader`);
    if (method === 'swipe') await swipe(); else if (method === 'arrow') await tapArrow(); else await backKey();
    const first = await state(`${kase}:back1`);
    const row = {
      reader: reader.path,
      oneStepToSettingsLegal: !first.reader && first.path === legal.path && first.idx === legal.idx && first.settings === 'Legal',
      after1: [first.path, first.reader, first.settings],
    };
    // Still on a reader (the old double Back): note what a second press does, then leave.
    if (first.reader) {
      if (method === 'swipe') await swipe(); else await backKey();
      const second = await state(`${kase}:back2`);
      row.after2 = [second.path, second.reader, second.settings];
      for (let i = 0; i < 3 && (await state(`${kase}:out`)).reader; i += 1) await backKey();
    }
    results[kase] = row;
    console.log('RESULT', kase, JSON.stringify(row));
  }
} catch (error) {
  results.error = String(error);
  console.log('ERROR', String(error));
} finally {
  rows.push({ label: 'results', results }); save();
  c.close();
}
