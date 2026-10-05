// Main closure A7: the targeted post-deploy logout regression on the A16 (server 1941fe5e: the push binding is
// revoked inside the session delete's own transaction). Signs out through the phone menu's "Log out" (the real
// control) and records, before and after: /me, the native binding check, whether a display credential is stored
// (boolean), Rora notifications on the phone (count only), and the logout/registration requests' statuses. The
// sign-in that restores mr.jj is a separate step (signin.mjs, password on stdin). No secret is read or printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const MODE = process.argv[3] || 'logout'; // logout | state
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const quiet = (...args) => { try { return adb(...args); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString();
const out = { mode: MODE, started: utc(), requests: [] };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.responseReceived') {
    let u; try { u = new URL(m.params.response.url); } catch { return; }
    if (/\/(logout|login|me|push\/installations(\/detach)?|push\/display\/binding)$/.test(u.pathname)) out.requests.push(`${utc().slice(11, 23)}Z ${u.pathname} ${m.params.response.status}`);
  }
};
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({}); }, 12000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Network.enable');
const state = async () => ({
  at: utc(),
  route: await evaluate('location.pathname'),
  me: JSON.parse(await evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then(async (r) => JSON.stringify({ status: r.status, id: (await r.json().catch(() => ({})))?.user?.id ?? null }))`) || 'null'),
  binding: await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationBindingStatus().then((r) => JSON.stringify(r)).catch((e) => 'error ' + e.message)`),
  credentialStored: quiet('shell', 'run-as', PKG, 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"'),
  roraNotifications: (quiet('shell', 'dumpsys', 'notification', '--noredact').match(/pkg=com\.rorasocial\.app/g) || []).length,
  loginForm: await evaluate(`Boolean(document.getElementById('login-identifier'))`),
});
out.before = await state();
if (MODE === 'logout') {
  await evaluate(`(() => { history.pushState({}, '', '/main/feed'); window.dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2500);
  out.menu = await evaluate(`(() => { const b = document.querySelector('[aria-label="Open menu"]'); if (b) b.click(); return Boolean(b); })()`);
  await sleep(900);
  out.tappedAt = utc();
  out.logout = await evaluate(`(() => { const b = [...document.querySelectorAll('.main-mobile-action-row')].find((x) => x.textContent.trim() === 'Log out'); if (b) b.click(); return Boolean(b); })()`);
  await sleep(5000);
  out.after = await state();
}
out.ended = utc();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
ws.close();
