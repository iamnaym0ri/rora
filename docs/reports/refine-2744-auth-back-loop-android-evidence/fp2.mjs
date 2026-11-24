// #2744 on the A16 as 28: serve a bundle (or the installed one), then run the Back scenarios from the profile's account
// sheet. Navigation taps, the Back key and swipes only: nothing typed or submitted; no account switched.
// usage: node fp2.mjs <distDir|installed> <out.json> <scenario,...>   scenarios: link, swipe, arrow, key, loop
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { adb, connect, sleep } from './l04cdp.mjs';

const [dist, out, which = 'link,swipe,arrow,key'] = process.argv.slice(2);
const c = await connect();
const rows = [];
const save = () => writeFileSync(out, JSON.stringify(rows, null, 1));
const scrub = (p) => String(p || '').replace(/^\/profile\/[^/?#]+/, '/profile/<own>');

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

const state = async (label) => {
  const s = JSON.parse(await c.evaluate(`JSON.stringify({ path: location.pathname + location.search, idx: history.state && history.state.idx, len: history.length, arrow: !!document.querySelector('.account-switch-add-back'), from: history.state && history.state.usr && history.state.usr.roraAddAccountFrom || null })`));
  const row = { label, t: new Date().toISOString(), ...s, path: scrub(s.path) };
  rows.push(row); save();
  console.log(label.padEnd(22), row.path.padEnd(28), 'idx', row.idx, 'len', row.len, 'arrow', row.arrow, 'from', row.from);
  return row;
};
const front = () => { if (!c.front()) throw new Error('Rora not in front'); };
const backKey = async () => { front(); adb('shell', 'input', 'keyevent', '4'); await sleep(1600); };
// A swipe to the right on a spot that may start one (not a field, link or button), as a person's thumb would.
const swipe = async () => {
  const y = await c.evaluate(`(() => { for (let y = 70; y < 700; y += 10) { const el = document.elementFromPoint(60, y); if (el && !el.closest('input,textarea,select,a,button,[role=dialog],.login-carousel')) return y; } return 300; })()`);
  front();
  const Y = Math.round(y * 2.8125);
  adb('shell', 'input', 'swipe', '120', String(Y), '980', String(Y), '260');
  await sleep(1800);
};
const tapArrow = async () => { await c.tap(`document.querySelector('.account-switch-add-back')`); await sleep(1600); };
const tapBackToLogin = async () => { await c.tap(`[...document.querySelectorAll('a')].find((a) => /Back to log in/i.test(a.textContent || ''))`); await sleep(1600); };

async function toForgot(tag) {
  const addRow = `[...document.querySelectorAll('button')].find((b) => /Create or log into existing account/i.test(b.textContent || ''))`;
  if (!(await c.evaluate(`!!(${addRow})`))) {
    if (!/^\/profile\//.test(await c.evaluate('location.pathname'))) {
      await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Profile"]')`);
      await sleep(1800);
    }
    await c.tap(`document.querySelector('button.main-mobile-title-switch')`);
    await sleep(1400);
  }
  const origin = await state(`${tag}:origin`);
  await c.tap(addRow);
  await sleep(1800);
  const login = await state(`${tag}:login`);
  await c.tap(`[...document.querySelectorAll('a[href="/forgot-password"]')].find((a) => a.getBoundingClientRect().width > 0)`);
  await sleep(1600);
  const forgot = await state(`${tag}:forgot`);
  return { origin, login, forgot };
}

const results = {};
try {
  await c.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur(); 1`);
  for (const scenario of which.split(',')) {
    const steps = await toForgot(scenario);
    if (scenario === 'loop') {
      // The owner's path on the installed build: "Back to log in", then Back, twice.
      await tapBackToLogin(); const a = await state('loop:link1');
      await backKey(); const b = await state('loop:back1');
      await tapBackToLogin(); const d = await state('loop:link2');
      await backKey(); const e = await state('loop:back2');
      results.loop = { link1: a.path, back1: b.path, link2: d.path, back2: e.path };
      // Leave: Back until the profile.
      for (let i = 0; i < 8 && /^\/(login|forgot-password)/.test((await state('loop:leave')).path); i += 1) await backKey();
      continue;
    }
    if (scenario === 'link') { await tapBackToLogin(); }
    else if (scenario === 'swipe') { await swipe(); }
    else if (scenario === 'arrow') { await tapArrow(); }
    else { await backKey(); }
    const first = await state(`${scenario}:back1`);
    if (scenario === 'swipe') await swipe(); else if (scenario === 'arrow') await tapArrow(); else await backKey();
    const second = await state(`${scenario}:back2`);
    results[scenario] = {
      firstToLogin: first.path === steps.login.path && first.idx === steps.login.idx,
      secondToOrigin: second.path === steps.origin.path && second.idx === steps.origin.idx,
      forgotArrow: steps.forgot.arrow,
      historyLen: [steps.forgot.len, second.len],
    };
    console.log('RESULT', scenario, JSON.stringify(results[scenario]));
  }
  const acct = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/auth/accounts', { credentials: 'include' }).then(r => r.json()).then(d => JSON.stringify({ n: d.accounts.length, activeDnLen: (d.accounts.find(a => a.active) || {}).displayName?.length }))`, { awaitPromise: true }));
  results.account = acct;
  rows.push({ label: 'results', results }); save();
  console.log('ACCOUNT', JSON.stringify(acct));
} finally {
  save();
  c.close();
}
