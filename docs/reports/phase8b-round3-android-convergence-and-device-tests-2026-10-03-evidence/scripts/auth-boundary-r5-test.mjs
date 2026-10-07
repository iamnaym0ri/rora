// Round 3, contract r5 §7 rule 0 end to end on the A16: the app's own JS (Auth.jsx -> sessionBoundary ->
// pushReconciler -> notificationBridge -> RoraDevice.notificationBindingStatus) with a LOCAL fixture credential and
// notification (adb reverse tcp:8787). Synthetic server answers through CDP Fetch interception of GET /rora/main/me
// only; nothing else is intercepted.
//  B. 401 (session lost) -> session_ended -> the binding check (fixture: active) -> everything kept, login shown.
//  C. Still signed out, a later foreground (past the 15 s cooldown) asks again; the fixture now says revoked ->
//     credential, cached name, shown notification and the owner record all go.
//  D. The same account signs in (keyboard Go) -> session_start: nothing cleared; the registration records the owner.
//  E. Fixture state put back; 440 (idle expiry) -> session_ended -> active -> kept.
//  F. The same account signs in again -> kept (protocol 1's registration drops the display credential and its
//     cached names by design; the shown notification stays).
// Ends signed in as mr.jj with the fixture state cleared.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const OLD_SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/222ac32e-1e9f-4a7e-ac12-3a8fc16437c8/scratchpad';
const ORIGIN = 'http://127.0.0.1:8787';
const TAG = 'ab'.repeat(16);
const G = '53'.repeat(16);
const ME = /\/rora\/main\/me(\?|$)/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, wsTarget = null, id = 0; const pending = new Map(); let intercept = null; const intercepted = []; const replyErrors = [];
async function connect() {
  for (let i = 0; i < 30; i++) {
    try {
      const pid = adb('shell', 'pidof', 'com.rorasocial.app').trim().split(/\s+/)[0];
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
      if (!page) throw new Error('no page');
      if (ws && ws.readyState === WebSocket.OPEN && wsTarget === page.id) return;
      if (ws) { try { ws.close(); } catch { /* gone */ } await sleep(300); }
      const sock = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => { sock.onopen = resolve; sock.onerror = reject; });
      ws = sock; wsTarget = page.id;
      const reply = (method, params) => { const n = ++id; pending.set(n, (m) => { if (m.error) replyErrors.push(`${method}: ${m.error.message}`); }); sock.send(JSON.stringify({ id: n, method, params })); };
      sock.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
        if (m.method !== 'Fetch.requestPaused') return;
        const { requestId, request } = m.params;
        if (!(ME.test(request.url) && request.method === 'GET') || !intercept) { reply('Fetch.continueRequest', { requestId }); return; }
        intercepted.push(`${new Date().toISOString().slice(11, 23)}Z ${intercept.status}`);
        reply('Fetch.fulfillRequest', { requestId, responseCode: intercept.status, responsePhrase: intercept.phrase, body: Buffer.from(JSON.stringify(intercept.body)).toString('base64'), responseHeaders: [
          { name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' },
          { name: 'Access-Control-Allow-Credentials', value: 'true' }, { name: 'Cache-Control', value: 'no-store' } ] });
      };
      return;
    } catch { await sleep(1000); }
  }
  throw new Error('DevTools not reachable');
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const device = (method, arg) => evaluate(`(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + e.message; } })()`);
const fixture = async (path) => (await fetch(`${ORIGIN}${path}`)).text();
const setBinding = (answer) => fixture(`/__binding?answer=${encodeURIComponent(JSON.stringify(answer))}`);
const bindingLog = async () => JSON.parse(await fixture('/__log')).filter((r) => r.path === '/rora/main/push/display/binding').map((r) => `${r.t} cookie=${r.cookie}`);
const nativeState = () => {
  const blob = adb('shell', 'run-as', 'com.rorasocial.app', 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
  let cached = 0; try { cached = adb('shell', 'run-as', 'com.rorasocial.app', 'ls', 'no_backup/rora_push_identity').split(/\s+/).filter((f) => f.endsWith('.json')).length; } catch { /* none */ }
  const shown = adb('shell', 'dumpsys', 'notification', '--noredact').split('mArchive')[0].includes(`tag=${G}`);
  return { credentialStored: blob, cachedIdentities: cached, fixtureNotificationShown: shown };
};
const owner = () => evaluate(`(() => { try { const v = JSON.parse(localStorage.getItem('rora.push.notificationOwner.v1') || 'null'); return v ? 'set' : 'none'; } catch { return 'unreadable'; } })()`);
const foreground = async () => {
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(1500);
  adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(5000);
};
const intercepting = () => send('Fetch.enable', { patterns: [{ urlPattern: '*/rora/main/me*', requestStage: 'Request' }] });
const parsed = (text) => { try { return JSON.parse(String(text).replace(/^[\s\S]*?(\{)/, '$1')); } catch { return null; } };
const signIn = () => {
  try { return parsed(execFileSync('node', [`${OLD_SP}/signin-keyboard.mjs`, 'mr.jj'], { cwd: OLD_SP, encoding: 'utf8' })) ?? { error: 'no result' }; }
  catch (e) { return { ...(parsed(e.stdout) ?? {}), error: parsed(e.stdout)?.error ?? `exit ${e.status}` }; }
};
const fixtureNotification = async (e, n) => {
  await device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: ORIGIN, detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', bindingPath: '/rora/main/push/display/binding', attachmentTag: TAG });
  await device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: TAG, e, g: G, n, s: '0' } });
  await sleep(2500);
};
const snapshot = async () => ({ route: await evaluate('location.pathname + location.search'), owner: await owner(), ...nativeState(), bindingRequests: await bindingLog() });

const out = { at: new Date().toISOString() };
await connect();
await fixture('/__reset');
// A. Set up.
await fixtureNotification('960201', '1');
out.A_setup = await snapshot();
// B. A 401 at the next session check (coming back to the front).
await setBinding({ status: 200, body: { v: 2, status: 'active', expiresAt: '2026-11-01T00:00:00.000Z' } });
await intercepting();
intercept = { status: 401, phrase: 'Unauthorized', body: { message: 'Not authenticated', code: 'not_authenticated' } };
await sleep(61000); // past the registration cooldown, so the foreground checks the session again
await foreground(); await connect(); await sleep(3000);
out.B_after401 = await snapshot();
// C. Still signed out: a foreground past the 15 s cooldown asks again; revoked now.
await setBinding({ status: 401, body: { code: 'credential_revoked' } });
await sleep(16000);
await foreground(); await connect(); await sleep(3000);
out.C_recheckRevoked = await snapshot();
intercept = null; await send('Fetch.disable', {});
// D. The same account signs in.
const s1 = signIn();
out.D_signIn = { landedOn: s1.landedOn ?? null, landedAfterMs: s1.landedAfterMs ?? null, error: s1.error ?? null };
await sleep(5000); await connect();
out.D_afterSignIn = await snapshot();
// E. Fixture state back; 440 at the next session check; binding active.
await fixture('/__reset');
await setBinding({ status: 200, body: { v: 2, status: 'active', expiresAt: '2026-11-01T00:00:00.000Z' } });
await fixtureNotification('960202', '2');
out.E_before = await snapshot();
await intercepting();
intercept = { status: 440, phrase: 'Login Time-out', body: { message: 'Session has expired, please log back in.' } };
await sleep(61000);
await foreground(); await connect(); await sleep(3000);
out.E_after440 = await snapshot();
intercept = null; await send('Fetch.disable', {});
// F. The same account signs in again.
const s2 = signIn();
out.F_signIn = { landedOn: s2.landedOn ?? null, landedAfterMs: s2.landedAfterMs ?? null, error: s2.error ?? null };
await sleep(5000); await connect();
out.F_afterSignIn = await snapshot();
// Clean up the fixture state; stay signed in.
out.cleanup = await device('clearNotificationState');
out.end = { route: await evaluate('location.pathname'), owner: await owner(), ...nativeState() };
out.intercepted = intercepted; out.replyErrors = replyErrors;
ws.close();
console.log(JSON.stringify(out, null, 1));
process.exit(0);
