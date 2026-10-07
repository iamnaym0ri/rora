// Round 2 A4 login/session + links, isolated (mr.jj on the A16 only; the iPhone account is not involved):
//  1. explicit Log out from Settings (POST /logout; the push installation detach; native notification state)
//  2. a Rora link opened while signed out (https://app.rorasocial.com/main/messages, handed to the app the way
//     links-test.ps1 does), which must wait at the login screen with its destination kept
//  3. sign-in with the keyboard's Go (signin-keyboard.mjs: the password is read inside that process only) must
//     continue to that destination; then the push registration is back.
// Records routes, request paths and statuses, counts. No page text, no cookie values.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/222ac32e-1e9f-4a7e-ac12-3a8fc16437c8/scratchpad';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const q = (...a) => { try { return adb(...a); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString().slice(11, 23) + 'Z';
let ws = null, id = 0; const pending = new Map(); const requests = new Map();
async function attach() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const pid = q('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          if (ws) { try { ws.close(); } catch { /* gone */ } }
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          ws.onmessage = (ev) => {
            const m = JSON.parse(ev.data);
            if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
            const p = m.params || {};
            if (m.method === 'Network.requestWillBeSent') {
              let u; try { u = new URL(p.request.url); } catch { return; }
              if (p.request.method !== 'OPTIONS' && /\/rora\/main\/(logout|login|me|push\/installations(\/detach)?)$/.test(u.pathname)) requests.set(p.requestId, { t: utc(), method: p.request.method, path: u.pathname.replace('/rora/main', '') });
            } else if (m.method === 'Network.responseReceived' && requests.has(p.requestId)) requests.get(p.requestId).status = p.response.status;
          };
          await send('Network.enable');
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
const route = () => evaluate('location.pathname + location.search');
const roraShown = () => (q('shell', 'dumpsys', 'notification').split('mArchive')[0].match(/NotificationRecord\([^\n]*pkg=com\.rorasocial\.app/g) || []).length;
const credentialStored = () => q('shell', 'run-as', 'com.rorasocial.app', 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
const out = {};
try {
  if (!await attach()) throw new Error('DevTools not reachable');
  out.before = { route: await route(), roraNotificationsShown: roraShown(), credentialStored: credentialStored() };
  // 1. Log out from Settings.
  await evaluate(`(() => { history.pushState({}, '', '/settings'); window.dispatchEvent(new PopStateEvent('popstate')); return 1; })()`);
  await sleep(2500);
  out.logoutClicked = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.checkVisibility() && /^log out$/i.test(x.textContent.trim())); b?.click(); return Boolean(b); })()`);
  for (let i = 0; i < 30; i += 1) { await sleep(400); if (/^\/login/.test(await route() || '')) break; }
  await sleep(1500);
  out.afterLogout = { route: await route(), roraNotificationsShown: roraShown(), credentialStored: credentialStored(), owner: await evaluate(`localStorage.getItem('rora.push.notificationOwner.v1') ? 'set' : 'none'`) };
  // 2. A Rora link while signed out.
  adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'https://app.rorasocial.com/main/messages', '-p', 'com.rorasocial.app');
  await sleep(3500);
  await attach();
  out.linkWhileSignedOut = { route: await route() };
  if (ws) { ws.close(); ws = null; }
  // 3. Sign in with the keyboard's Go; the app should continue to the link.
  let s = null;
  try { s = execFileSync('node', [`${SP}/signin-keyboard.mjs`, 'mr.jj'], { cwd: SP, encoding: 'utf8' }); } catch (e) { s = e.stdout || ''; }
  let signIn = null; try { signIn = JSON.parse(String(s).replace(/^[\s\S]*?(\{)/, '$1')); } catch { /* none */ }
  out.signIn = signIn ? { landedOn: signIn.landedOn, landedAfterMs: signIn.landedAfterMs, formError: signIn.formError, requests: signIn.requests } : { error: 'no result' };
  await sleep(6000);
  await attach();
  out.afterSignIn = {
    route: await route(),
    capabilities: await evaluate(`window.Capacitor.Plugins.RoraDevice.notificationCapabilities().then((r) => JSON.stringify(r))`),
    pushState: await evaluate(`fetch('https://api.rorasocial.com/rora/main/push/state', { credentials: 'include' }).then((r) => r.json()).then((d) => JSON.stringify({ devices: (d?.devices || []).length, enabled: d?.enabled }))`),
    owner: await evaluate(`localStorage.getItem('rora.push.notificationOwner.v1') ? 'set' : 'none'`),
  };
} catch (e) {
  out.error = String(e.message).slice(0, 160);
} finally {
  out.requests = [...requests.values()].map((r) => `${r.t} ${r.method} ${r.path} ${r.status ?? 'pending'}`);
  if (ws) ws.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
