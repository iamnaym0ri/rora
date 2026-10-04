// Readiness for the protocol-2 owner windows on the A16: what the installed app actually negotiates now.
// A real foreground (Home, then the launcher) triggers the normal registration; its request and answer are read
// from DevTools network events. Prints only: account id and handle (test account), permission state, protocol,
// whether a display bundle came back and which route paths it names, 8-character prefixes of the installation and
// tag, whether native stored a credential, and the native binding check's status. Never a token, credential,
// conversation secret or cookie.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const regs = new Map(); const done = [];
async function attach() {
  for (let i = 0; i < 30; i++) {
    try {
      const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
      if (!page) throw new Error('no page');
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
      ws.onmessage = async (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
        if (m.method === 'Network.requestWillBeSent' && /\/rora\/main\/push\/installations$/.test(m.params.request.url) && m.params.request.method === 'POST') {
          let body = {}; try { body = JSON.parse(m.params.request.postData || '{}'); } catch { /* none */ }
          regs.set(m.params.requestId, { at: new Date().toISOString(), capabilities: body.capabilities ?? null, sentInstallationId: Boolean(body.installationId) });
        }
        if (m.method === 'Network.responseReceived' && regs.has(m.params.requestId)) regs.get(m.params.requestId).status = m.params.response.status;
        if (m.method === 'Network.loadingFinished' && regs.has(m.params.requestId)) {
          const reg = regs.get(m.params.requestId);
          const r = await send('Network.getResponseBody', { requestId: m.params.requestId });
          try {
            const data = JSON.parse(r.result?.body || '{}').registration || {};
            const d = data.display || null;
            Object.assign(reg, {
              protocol: data.protocol ?? null, installation: String(data.installationId || '').slice(0, 8), tag: String(data.attachmentTag || '').slice(0, 8),
              display: d ? { credential: d.credential ? `present (${String(d.credential).split('.')[0]}.…)` : 'absent', expiresAt: d.expiresAt || null, detailsPath: d.detailsPath, avatarPath: d.avatarPath, bindingPath: d.bindingPath, conversationSecret: d.conversationSecret ? 'present' : 'absent' } : null,
            });
          } catch { reg.unreadable = true; }
          done.push(reg);
        }
      };
      return pid;
    } catch { await sleep(1000); }
  }
  throw new Error('DevTools not reachable');
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const out = { at: new Date().toISOString() };
const pkg = adb('shell', 'dumpsys', 'package', 'com.rorasocial.app');
out.postNotificationsGranted = /android\.permission\.POST_NOTIFICATIONS: granted=true/.test(pkg);
out.adbReverse = adb('reverse', '--list').trim() || 'none';
await attach();
await send('Network.enable');
out.account = await evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then((r) => r.json()).then((j) => JSON.stringify({ id: j?.user?.id ?? null, username: j?.user?.username ?? null })).catch((e) => 'error ' + e.message)`);
out.phoneNotifications = await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationsEnabled().then((r) => JSON.stringify(r)).catch((e) => 'error ' + e.message)`);
out.capabilityNow = await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationCapabilities().then((r) => JSON.stringify(r))`);
// A real foreground: Home, then the launcher.
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(1500);
adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1');
for (let i = 0; i < 40 && !done.length; i++) await sleep(500);
await sleep(1500);
out.registrations = done;
out.nativeCredentialStored = adb('shell', 'run-as', 'com.rorasocial.app', 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
out.bindingStatus = await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => JSON.stringify(r)).catch((e) => 'error ' + e.message)`);
out.roraNotificationsShown = (adb('shell', 'dumpsys', 'notification').split('mArchive')[0].match(/NotificationRecord\([^\n]*pkg=com\.rorasocial\.app/g) || []).length;
ws.close();
adb('forward', '--remove', 'tcp:9222');
console.log(JSON.stringify(out, null, 1));
process.exit(0);
