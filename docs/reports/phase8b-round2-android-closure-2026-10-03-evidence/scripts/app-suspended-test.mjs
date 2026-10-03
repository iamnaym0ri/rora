// Round 2 A1 review of the iMac's 8c9ddc53 on Android (isolated): a request the background cut off is "app
// suspended" (no outage notice, no recovery notice); a timeout in the foreground is still announced.
//  1. Background: the first API GET after an in-app section switch is held (CDP Fetch), the app goes Home, the held
//     request fails with TimedOut while hidden, the app comes back -> the rora:service-status events and any notice.
//  2. Control, foreground: the same, without going Home.
// Only the event's state/reason/notify and whether a service notice is visible are recorded; no page text.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const q = (...a) => { try { return execFileSync(ADB, a, { encoding: 'utf8' }); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, id = 0; const pending = new Map(); let hold = false; let held = null; const passed = [];
async function attach() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const pid = q('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        q('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          ws = sock;
          const reply = (method, params) => sock.send(JSON.stringify({ id: ++id, method, params }));
          sock.onmessage = (ev) => {
            const m = JSON.parse(ev.data);
            if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
            if (m.method !== 'Fetch.requestPaused') return;
            const p = m.params;
            if (hold && !held && p.request.method === 'GET') { held = { requestId: p.requestId, path: new URL(p.request.url).pathname.replace(/\/\d+(?=\/|$)/g, '/:id') }; return; }
            passed.push(1);
            reply('Fetch.continueRequest', { requestId: p.requestId });
          };
          return true;
        }
      }
    } catch { /* not ready */ }
    await sleep(600);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); r({}); }, 8000); pending.set(n, (m) => { clearTimeout(t); r(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const LISTEN = `(() => { window.__svc = []; window.addEventListener('rora:service-status', (e) => window.__svc.push({ state: e.detail?.state ?? null, reason: e.detail?.reason ?? e.detail?.kind ?? null, notify: e.detail?.notify ?? null })); return 1; })()`;
const READ = `JSON.stringify({ events: window.__svc || [], serviceNotice: [...document.querySelectorAll('*')].some((e) => e.childElementCount === 0 && e.checkVisibility() && /timed out|responding again|can.t be reached|not responding/i.test(e.textContent || '')) })`;
const dock = (re) => evaluate(`(() => { const b = [...document.querySelectorAll('nav button, [class*=dock] button')].find((x) => ${re}.test(x.getAttribute('aria-label') || x.textContent)); b?.click(); return Boolean(b); })()`);
async function scenario(background) {
  held = null; hold = true;
  await evaluate(LISTEN);
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://api.rorasocial.com/*', requestStage: 'Request' }] });
  // Leave and re-enter a section so it loads again: its first GET is held.
  await dock(/feed/i); await sleep(1500);
  await dock(/overview/i);
  for (let i = 0; i < 40 && !held; i += 1) await sleep(150);
  const row = { background, held: held?.path ?? null };
  if (!held) { hold = false; await send('Fetch.disable'); return row; }
  if (background) { q('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(3000); row.hiddenWhenFailed = await evaluate('document.hidden'); }
  else { await sleep(1500); row.hiddenWhenFailed = await evaluate('document.hidden'); }
  await send('Fetch.failRequest', { requestId: held.requestId, errorReason: 'TimedOut' });
  hold = false;
  await sleep(1200);
  await send('Fetch.disable');
  if (background) { q('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(3500); }
  else await sleep(2000);
  Object.assign(row, JSON.parse(await evaluate(READ) || '{}'));
  return row;
}
const out = {};
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  out.background = await scenario(true);
  await sleep(4000);
  out.foregroundControl = await scenario(false);
  // Let a normal request succeed so any outage notice clears.
  await dock(/feed/i); await sleep(4000);
  out.afterRecovery = JSON.parse(await evaluate(READ) || '{}');
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  try { await send('Fetch.disable'); } catch { /* gone */ }
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
