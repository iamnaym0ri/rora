// Main closure: the first launch of a newly installed build on the A16. Starts Rora cold, attaches DevTools as early
// as the WebView allows, and records the foreground registration (protocol negotiated, display bundle present,
// 8-character installation/tag prefixes) and then the native state: binding check, credential stored (boolean),
// phone notifications, /me account id. Never a token, credential, cookie or secret.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const ACTIVITY = 'com.rorasocial.app/com.rorasocial.trial.MainActivity';
const OUT = process.argv[2];
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const quiet = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString(), registrations: [], requests: [] };

out.wasRunning = Boolean(quiet('shell', 'pidof', PKG).trim());
const t0 = Date.now();
const start = quiet('shell', 'am', 'start', '-W', '-n', ACTIVITY);
out.amStart = Object.fromEntries(start.split(/\r?\n/).map((l) => l.split(': ')).filter((p) => p.length === 2 && /^(Status|LaunchState|TotalTime|WaitTime)$/.test(p[0])));
let ws = null, id = 0; const pending = new Map(); const regs = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 10000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
while (Date.now() - t0 < 20000 && !ws) {
  try {
    const pid = quiet('shell', 'pidof', PKG).trim().split(/\s+/)[0];
    if (pid) {
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
      if (page) {
        const sock = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
        ws = sock; out.pid = pid; out.attachedAfterMs = Date.now() - t0;
      }
    }
  } catch { /* not ready */ }
  if (!ws) await sleep(150);
}
if (!ws) { out.error = 'DevTools did not come up in 20 s'; writeFileSync(OUT, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); process.exit(1); }
ws.onmessage = async (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    if (/\/rora\/main\/(me|push\/installations|push\/display\/binding)$/.test(u.pathname)) out.requests.push(`+${Date.now() - t0}ms ${p.request.method} ${u.pathname}`);
    if (u.pathname.endsWith('/rora/main/push/installations') && p.request.method === 'POST') {
      let body = {}; try { body = JSON.parse(p.request.postData || '{}'); } catch { /* none */ }
      regs.set(p.requestId, { atMs: Date.now() - t0, capabilities: body.capabilities ?? null });
    }
  } else if (m.method === 'Network.responseReceived' && regs.has(p.requestId)) {
    regs.get(p.requestId).status = p.response.status;
  } else if (m.method === 'Network.loadingFinished' && regs.has(p.requestId)) {
    const reg = regs.get(p.requestId); regs.delete(p.requestId);
    const r = await send('Network.getResponseBody', { requestId: p.requestId });
    try {
      const data = JSON.parse(r.result?.body || '{}').registration || {};
      Object.assign(reg, { protocol: data.protocol ?? null, display: Boolean(data.display), credential: Boolean(data.display?.credential), installation: String(data.installationId || '').slice(0, 8), tag: String(data.attachmentTag || '').slice(0, 8) });
    } catch { reg.unreadable = true; }
    out.registrations.push(reg);
  }
};
await send('Network.enable');
await sleep(15000);
out.route = await evaluate('location.pathname');
out.me = JSON.parse(await evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then(async (r) => JSON.stringify({ status: r.status, id: (await r.json().catch(() => ({})))?.user?.id ?? null }))`) || 'null');
out.bindingStatus = await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => JSON.stringify(r)).catch((e) => 'error ' + e.message)`);
out.phoneNotifications = await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationsEnabled().then((r) => JSON.stringify(r)).catch((e) => 'error ' + e.message)`);
out.nativeCredentialStored = quiet('shell', 'run-as', PKG, 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
out.adbReverse = quiet('reverse', '--list').trim() || 'none';
out.ended = new Date().toISOString();
ws.close();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
