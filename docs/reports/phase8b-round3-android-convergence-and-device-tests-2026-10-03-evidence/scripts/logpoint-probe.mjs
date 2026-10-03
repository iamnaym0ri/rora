// Diagnostic (debug build only): DevTools logpoints in the packaged bundle at (1) the realtime client's
// "subscribed" resync notify and (2) the start of the open conversation's onUpdate, then a real tap from the
// Messages list onto the conversation that is not selected. Prints logpoint hits and the conversation's requests.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const [bundleName, notifyCol, onUpdateCol] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
let ws, id = 0; const pending = new Map(); const hits = []; const net = []; const scripts = new Map(); let t0 = Date.now();
async function connect() {
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Debugger.scriptParsed') scripts.set(m.params.url, m.params.scriptId);
    if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (text.startsWith('LP ')) hits.push({ ms: Date.now() - t0, text: text.replace(/\d{2,}/g, ':n') });
    }
    if (m.method === 'Network.requestWillBeSent') {
      const u = new URL(m.params.request.url);
      if (u.hostname.includes('rorasocial')) net.push({ ms: Date.now() - t0, req: `${m.params.request.method} ${u.pathname.replace(/\/\d+(?=\/|$)/g, '/:n')}${u.searchParams.has('since') ? '?since' : ''}` });
    }
  };
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
await connect();
await send('Runtime.enable'); await send('Network.enable'); await send('Debugger.enable');
await sleep(1500);
const scriptId = [...scripts.entries()].find(([url]) => url.endsWith(bundleName))?.[1];
const bp1 = await send('Debugger.setBreakpoint', { location: { scriptId, lineNumber: 13, columnNumber: Number(notifyCol) }, condition: `console.log('LP notify', d), false` });
const bp2 = await send('Debugger.setBreakpoint', { location: { scriptId, lineNumber: 13, columnNumber: Number(onUpdateCol) }, condition: `console.log('LP onUpdate', JSON.stringify(gt), 'thread', String(J), 'loaded', String(C.current)), false` });
const opened = await evaluate(`(() => {
  const back = [...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /back/i.test(b.getAttribute('aria-label') || ''));
  if (back) back.click();
  return 'back:' + Boolean(back);
})()`);
await sleep(2500);
t0 = Date.now(); net.length = 0; hits.length = 0;
const tapped = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.main-thread-row')].filter((r) => r.checkVisibility());
  const row = rows.find((r) => !r.classList.contains('is-selected')) || null;
  if (!row) return 'no row';
  (row.querySelector('.main-thread-row-body p') || row).click();
  return 'tapped ' + (row.querySelector('.main-thread-profile-link') ? 'dm' : 'group');
})()`);
await sleep(10000);
console.log(JSON.stringify({ scriptId: Boolean(scriptId), bp1: bp1.result?.actualLocation ?? bp1.error, bp2: bp2.result?.actualLocation ?? bp2.error, opened, tapped, hits, net }, null, 1));
await send('Debugger.removeBreakpoint', { breakpointId: bp1.result?.breakpointId }).catch(() => {});
await send('Debugger.removeBreakpoint', { breakpointId: bp2.result?.breakpointId }).catch(() => {});
await send('Debugger.disable');
ws.close();
process.exit(0);
