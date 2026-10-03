// Contract r5 on the A16, Android native half, against the LOCAL fixture (notification-fixture-server.mjs via
// `adb reverse tcp:8787`). Debug builds only: the fixture origin and debugDeliverConversationPush are refused in a
// release build. Covers notificationBindingStatus() (every row of the r5 table), bindingPath pinning, the tag-change
// clear, cookie isolation of the display requests, and the immediate generic post across real process death
// (am kill, app in the background) versus force-stop. Ends with the fixture credential, cached identities, every Rora
// notification and the probe cookies cleared, and the app back in front.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const ORIGIN = 'http://127.0.0.1:8787';
const TAG_A = 'ab'.repeat(16), TAG_B = 'cd'.repeat(16);
const G = (n) => String(n).padStart(2, '0').repeat(16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, id = 0; const pending = new Map();
async function connect() {
  if (ws) { try { ws.close(); } catch { /* gone */ } ws = null; await sleep(200); }
  for (let i = 0; i < 30; i++) {
    try {
      const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch('http://127.0.0.1:9222/json')).json();
        const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
        if (page) {
          const sock = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((resolve, reject) => { sock.onopen = resolve; sock.onerror = reject; });
          sock.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
          ws = sock; return true;
        }
      }
    } catch { /* not up yet */ }
    await sleep(1000);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const device = async (method, arg) => (await send('Runtime.evaluate', { expression: `(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + (e.code || '') + ' ' + e.message; } })()`, returnByValue: true, awaitPromise: true })).result?.result?.value;
const timed = async (method, arg) => { const t = Date.now(); const value = await device(method, arg); return { value, ms: Date.now() - t }; };
const fixture = async (path) => (await fetch(`${ORIGIN}${path}`)).text();
const log = async () => JSON.parse(await fixture('/__log'));
const setBinding = (answer) => fixture(`/__binding?answer=${encodeURIComponent(JSON.stringify(answer))}`);
const setAnswer = (e, answer) => fixture(`/__set?e=${e}&answer=${encodeURIComponent(JSON.stringify(answer))}`);
const store = (tag = TAG_A, extra = {}) => device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: ORIGIN, detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', bindingPath: '/rora/main/push/display/binding', attachmentTag: tag, ...extra });
const deliver = (data) => device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: TAG_A, ...data } });
const credentialStored = () => adb('shell', 'run-as', 'com.rorasocial.app', 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
const cachedIdentities = () => { try { return adb('shell', 'run-as', 'com.rorasocial.app', 'ls', 'no_backup/rora_push_identity').split(/\s+/).filter((f) => f.endsWith('.json')).length; } catch { return 0; } };
function shown(tag) {
  const text = adb('shell', 'dumpsys', 'notification', '--noredact').split('mArchive')[0];
  const head = 'NotificationRecord(';
  for (let i = text.indexOf(head); i >= 0; i = text.indexOf(head, i + 1)) {
    const line = text.slice(i, text.indexOf('\n', i));
    if (!line.includes('pkg=com.rorasocial.app') || !line.includes(`tag=${tag}`)) continue;
    const rest = text.slice(i + head.length); const next = rest.indexOf(head);
    const block = next < 0 ? rest.slice(0, 12000) : rest.slice(0, next);
    return { title: (block.match(/android\.title=String \(([^)]*)\)/) || [])[1] ?? null, text: (block.match(/android\.text=String \(([^)]*)\)/) || [])[1] ?? null };
  }
  return null;
}
const state = (tag) => ({ credentialStored: credentialStored(), cachedIdentities: cachedIdentities(), shown: shown(tag) });
const bindingRequests = async () => (await log()).filter((r) => r.path === '/rora/main/push/display/binding').length;

const out = { at: new Date().toISOString() };
if (!(await connect())) { console.log(JSON.stringify({ error: 'DevTools not reachable' })); process.exit(1); }
await send('Network.enable');
// Run 2 (harness fix): the app's own launch registration answers protocol 1 and drops any stored credential,
// including the fixture's; run 1 started 0 s after a cold launch and lost it mid-run (B8/B9). Let it land first.
await sleep(15000);
await fixture('/__reset');
out.capability = await device('notificationCapabilities');
out.clearFirst = await device('clearNotificationState');

// B1: nothing stored -> none, no request.
out.B1_none = { ...(await timed('notificationBindingStatus')), requests: await bindingRequests() };
// B2: an r4-shaped store (no bindingPath) is accepted; the check derives nothing -> unknown, no request.
out.B2_r4Store = await store(TAG_A, { bindingPath: undefined });
out.B2_status = { ...(await timed('notificationBindingStatus')), requests: await bindingRequests() };
// B3: any other binding path is refused.
out.B3_wrongPath = await store(TAG_A, { bindingPath: '/rora/main/push/display/other' });
out.B3_absoluteUrl = await store(TAG_A, { bindingPath: 'https://evil.example/rora/main/push/display/binding' });
// B4..B8: the r5 table.
out.B4_store = await store();
await setBinding({ status: 200, body: { v: 2, status: 'active', expiresAt: '2026-11-01T00:00:00.000Z' } });
out.B4_active = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ status: 401, body: { code: 'credential_expired' } });
out.B5_expired = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ status: 401, body: { code: 'credential_invalid' } });
out.B6_invalid = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ status: 429, body: { code: 'rate_limited' } });
out.B7_rateLimited = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ status: 503, body: { code: 'temporarily_unavailable' } });
out.B7_unavailable = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ status: 200, body: { v: 2, status: 'something-else' } });
out.B7_unrecognised = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await setBinding({ delay: 7000, status: 200, body: { v: 2, status: 'active' } });
out.B8_slow = { ...(await timed('notificationBindingStatus')), credentialStored: credentialStored() };
await sleep(3000);
// B9: revoked, with a shown notification and a cached name: everything goes BEFORE the answer arrives.
await setBinding({ status: 200, body: { v: 2, status: 'active' } });
out.B9_restore = await store();
await deliver({ e: '900001', g: G(51), n: '1', s: '1' }); await sleep(3000);
out.B9_before = state(G(51));
await setBinding({ status: 401, body: { code: 'credential_revoked' } });
const revoked = await timed('notificationBindingStatus');
out.B9_revoked = { ...revoked, ...state(G(51)) };
out.B9_again = await device('notificationBindingStatus');
// T1: a credential for another tag clears the previous binding's notifications and names.
await store(TAG_A); await setBinding({ status: 200, body: { v: 2, status: 'active' } });
await deliver({ e: '900011', g: G(52), n: '3', s: '1' }); await sleep(3000);
out.T1_before = state(G(52));
out.T1_storeB = await store(TAG_B);
await sleep(500);
out.T1_after = state(G(52));
// C1: cookies. A probe cookie is in the WebView's jar for the fixture origin; the display, avatar and binding
// requests carry none, and the fixture's Set-Cookie answer stays out of the jar.
await fixture('/__reset');
await send('Network.setCookie', { name: 'fixture_probe', value: '1', url: `${ORIGIN}/`, path: '/' });
await store(TAG_A);
await deliver({ e: '900001', g: G(53), n: '1', s: '1' }); await sleep(3500);
await device('notificationBindingStatus');
await device('reconcileNotifications'); await sleep(2500);
const cookieLog = await log();
const jar = ((await send('Network.getCookies', { urls: [`${ORIGIN}/`, `${ORIGIN}/rora/main/push/display`] })).result?.cookies || []).map((c) => c.name).sort();
out.C1_cookies = { requests: cookieLog.map((r) => `${r.path} cookie=${r.cookie}`), requestsWithCookie: cookieLog.filter((r) => r.cookie).length, jar };
await send('Network.deleteCookies', { name: 'fixture_probe', url: `${ORIGIN}/` });
await send('Network.deleteCookies', { name: 'fixture_display_set', url: `${ORIGIN}/` });
// P1: real process death during enrichment. The push posts the generic text at once; the app goes to the
// background and its process is killed while the 3 s enrichment is still running. Run 2: SIGKILL from the app's
// own uid (run-as), as the low-memory killer does; run 1's `am kill` left it alive (a running expedited job keeps
// the process out of the cached state).
await device('clearNotificationState'); await store(TAG_A); await fixture('/__reset');
await setAnswer('900040', { delay: 3000, body: { v: 2, kind: 'dm', unread: 2, text: { title: 'fixture.dm', body: 'sent you 2 new messages' }, lock: { title: 'Rora', body: 'You have 2 new messages' }, avatar: true, badge: 2 } });
await deliver({ e: '900040', g: G(54), n: '2', s: '1' }); await sleep(600);
out.P1_atOnce = shown(G(54));
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(800);
const pidBefore = adb('shell', 'pidof', 'com.rorasocial.app').trim();
try { adb('shell', 'run-as', 'com.rorasocial.app', 'kill', '-9', pidBefore.split(/\s+/)[0]); } catch { /* the process may already be gone */ }
await sleep(800);
out.P1_killed = { pidBefore, pidAfter: (() => { try { return adb('shell', 'pidof', 'com.rorasocial.app').trim(); } catch { return ''; } })() };
await sleep(6000);
out.P1_after = { shown: shown(G(54)), fixtureRequests: (await log()).map((r) => r.path) };
// F1: force-stop with a notification shown (an OS state of its own, not process death).
adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(5000);
await connect(); await send('Network.enable');
await sleep(12000); // the relaunch's own registration settles first (see run 2 above)
await store(TAG_A); await deliver({ e: '900001', g: G(55), n: '1', s: '1' }); await sleep(3000);
out.F1_before = shown(G(55));
adb('shell', 'am', 'force-stop', 'com.rorasocial.app'); await sleep(1500);
out.F1_afterForceStop = { shown: shown(G(55)), credentialStored: credentialStored(), cachedIdentities: cachedIdentities() };
// Back in front; clean up.
adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(6000);
await connect();
out.cleanup = await device('clearNotificationState');
await send('Network.deleteCookies', { name: 'fixture_probe', url: `${ORIGIN}/` });
await send('Network.deleteCookies', { name: 'fixture_display_set', url: `${ORIGIN}/` });
out.end = { credentialStored: credentialStored(), cachedIdentities: cachedIdentities(), roraShown: (adb('shell', 'dumpsys', 'notification').split('mArchive')[0].match(/NotificationRecord\([^\n]*pkg=com\.rorasocial\.app/g) || []).length };
ws.close();
console.log(JSON.stringify(out, null, 1));
process.exit(0);
