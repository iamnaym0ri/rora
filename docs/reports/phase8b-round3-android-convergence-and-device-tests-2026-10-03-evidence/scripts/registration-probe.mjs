// The live registration on the installed build: what it advertises (capabilities) and what the server answers
// (protocol, whether a display bundle came back). Read from DevTools network events on a real foreground; prints no
// token, credential or secret (installation id and tag as 8-character prefixes only).
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map(); const regs = new Map(); const done = [];
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = async (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.requestWillBeSent' && /\/rora\/main\/push\/installations$/.test(m.params.request.url) && m.params.request.method === 'POST') {
    let body = {}; try { body = JSON.parse(m.params.request.postData || '{}'); } catch { /* none */ }
    regs.set(m.params.requestId, { at: new Date().toISOString(), platform: body.platform, capabilities: body.capabilities ?? null, sentInstallationId: Boolean(body.installationId) });
  }
  if (m.method === 'Network.loadingFinished' && regs.has(m.params.requestId)) {
    const reg = regs.get(m.params.requestId);
    const r = await send('Network.getResponseBody', { requestId: m.params.requestId });
    try {
      const data = JSON.parse(r.result?.body || '{}').registration || {};
      Object.assign(reg, { protocol: data.protocol ?? null, hasDisplay: Boolean(data.display), installation: String(data.installationId || '').slice(0, 8), tag: String(data.attachmentTag || '').slice(0, 8), notificationsEnabled: data.notificationsEnabled ?? null });
    } catch { reg.unreadable = true; }
    done.push(reg);
  }
  if (m.method === 'Network.responseReceived' && regs.has(m.params.requestId)) regs.get(m.params.requestId).status = m.params.response.status;
};
await send('Network.enable');
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(1500);
adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1');
for (let i = 0; i < 30 && !done.length; i++) await sleep(500);
await sleep(1000);
console.log(JSON.stringify({ registrations: done, capabilityNow: (await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: 'window.Capacitor.Plugins.RoraDevice.notificationCapabilities().then(r => JSON.stringify(r))' })).result?.result?.value }, null, 1));
ws.close();
process.exit(0);
