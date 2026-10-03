// Round 3, Messages refresh on the A16 (single phone, no messages sent): the Messages list is loaded first so the
// realtime stream is already open, then the conversation with the given counterpart is opened by a real tap on its
// row. Records the conversation's own requests for 12 s (full vs since loads, the subscription POST, read credits),
// then a quiet minute with it open. Prints paths with ids masked, status codes and timings only.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const who = process.argv[2] || 'group'; // 'group': the first group row; 'dm': a DM row not already selected
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
let ws, id = 0; const pending = new Map(); const log = []; let t0 = Date.now();
async function connect() {
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Network.requestWillBeSent') {
      const u = new URL(m.params.request.url);
      if (!u.hostname.includes('rorasocial')) return;
      const path = u.pathname.replace(/\/\d+(?=\/|$)/g, '/:n') + (u.searchParams.has('since') ? '?since' : u.searchParams.has('before') ? '?before' : '');
      log.push({ ms: Date.now() - t0, method: m.params.request.method, path });
    }
  };
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
await connect();
await evaluate(`location.assign('/main/messages')`);
await sleep(4000);
await connect();
await send('Network.enable');
await sleep(4000); // the list's stream is open
const opened = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.main-thread-row')].filter((r) => r.checkVisibility());
  const row = (${JSON.stringify(who)} === 'group' ? rows.find((r) => !r.querySelector('.main-thread-profile-link')) : rows.find((r) => r.querySelector('.main-thread-profile-link') && !r.classList.contains('is-selected'))) || null;
  if (!row) return JSON.stringify({ rows: rows.length, found: false });
  (row.querySelector('.main-thread-row-body p') || row).click();
  return JSON.stringify({ rows: rows.length, found: true });
})()`);
t0 = Date.now(); log.length = 0;
await sleep(12000);
const openWindow = log.splice(0);
const view = await evaluate(`location.pathname + location.search.replace(/\\d+/g, ':n') + ' messages=' + document.querySelectorAll('.main-chat-row').length`);
t0 = Date.now();
await sleep(60000);
const quiet = log.splice(0);
const count = (rows, re) => rows.filter((r) => re.test(`${r.method} ${r.path}`)).length;
console.log(JSON.stringify({
  at: new Date().toISOString(), opened: JSON.parse(opened), view,
  open12s: { requests: openWindow, threadFullLoads: count(openWindow, /^GET \/rora\/main\/messages\/threads\/:n$/), threadSinceLoads: count(openWindow, /threads\/:n\?since$/), subscriptionPosts: count(openWindow, /realtime.*subscri/i), reads: count(openWindow, /\/read$/) },
  quietMinute: { total: quiet.length, byPath: quiet.reduce((a, r) => { const k = `${r.method} ${r.path}`; a[k] = (a[k] || 0) + 1; return a; }, {}) },
}, null, 1));
ws.close();
process.exit(0);
