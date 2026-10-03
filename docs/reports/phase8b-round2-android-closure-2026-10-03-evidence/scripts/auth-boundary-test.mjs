// Round 2 A2/A4: notification state across session boundaries, on the A16, with a LOCAL fixture notification
// (adb reverse tcp:8787). Synthetic server answers through CDP Fetch interception of GET /rora/main/me only:
//  1. 440 (the server's idle-expiry answer) -> the app signs out locally; the phone's notification state stays.
//  2. The same account signs in again (keyboard Go) -> what is shown stays (protocol 1 drops the display credential
//     and its cached names by design; a shown notification is the boundary's own signal).
//  3. 401 not_authenticated (a lapsed or revoked session cannot be told apart) -> everything is cleared.
//  4. Signs in again. Nothing else is intercepted; preflights pass through untouched.
// Run 2 (harness fix): one DevTools session at a time, and a paused request is answered on the session that paused
// it. Run 1 reconnected without closing, so older sessions kept intercepting /me with nobody answering them.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const SP = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/222ac32e-1e9f-4a7e-ac12-3a8fc16437c8/scratchpad';
const TAG = 'ab'.repeat(16);
const G = '52'.repeat(16);
const ME = /\/rora\/main\/me(\?|$)/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null, wsTarget = null, id = 0; const pending = new Map(); let intercept = null; const intercepted = []; const meSeen = []; const replyErrors = [];
async function connect() {
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  if (ws && ws.readyState === WebSocket.OPEN && wsTarget === page.id) return;
  if (ws) { try { ws.close(); } catch { /* already gone */ } await sleep(300); }
  const sock = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { sock.onopen = resolve; sock.onerror = reject; });
  ws = sock; wsTarget = page.id;
  // Answers are checked: Fetch.fulfillRequest refuses a non-standard status (440) without a phrase, which in
  // run 2 left /me paused instead of answered.
  const reply = (method, params) => { const n = ++id; pending.set(n, (m) => { if (m.error) replyErrors.push(`${method}: ${m.error.message}`); }); sock.send(JSON.stringify({ id: n, method, params })); };
  sock.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = m.params;
    const isMe = ME.test(request.url) && request.method === 'GET';
    if (isMe) meSeen.push(`${new Date().toISOString().slice(11, 23)}Z ${intercept ? intercept.status : 'passed'}`);
    if (!isMe || !intercept) { reply('Fetch.continueRequest', { requestId }); return; }
    intercepted.push(`${new Date().toISOString().slice(11, 23)}Z ${intercept.status}`);
    const body = Buffer.from(JSON.stringify(intercept.body)).toString('base64');
    reply('Fetch.fulfillRequest', { requestId, responseCode: intercept.status, responsePhrase: intercept.phrase, body, responseHeaders: [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: 'https://localhost' },
      { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Cache-Control', value: 'no-store' },
    ] });
  };
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const device = (method, arg) => evaluate(`(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + e.message; } })()`);
const NOTICE = `[...document.querySelectorAll('[role=status], [role=alert]')].filter((e) => e.checkVisibility()).map((e) => e.textContent.replace(/\\s+/g, ' ').trim()).filter(Boolean).join(' | ').slice(0, 200)`;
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
  try { return parsed(execFileSync('node', [`${SP}/signin-keyboard.mjs`, 'mr.jj'], { cwd: SP, encoding: 'utf8' })) ?? { error: 'no result' }; }
  catch (e) { return { ...(parsed(e.stdout) ?? {}), error: parsed(e.stdout)?.error ?? `exit ${e.status}` }; }
};
const fixtureNotification = async (e, n) => {
  await device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: 'http://127.0.0.1:8787', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: TAG });
  await device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: TAG, e, g: G, n, s: '0' } });
  await sleep(2500);
};

const out = {};
await connect();
await fetch('http://127.0.0.1:8787/__reset');
// Set up: a fixture credential and one enriched fixture notification (name cached).
await fixtureNotification('960101', '1');
out.setup = { owner: await owner(), ...nativeState() };
// 1. Idle expiry (440) at the next session check (the app coming back to the front).
await intercepting();
intercept = { status: 440, phrase: 'Login Time-out', body: { message: 'Session has expired, please log back in.' } };
await foreground();
await connect();
await sleep(2000);
out.afterExpiry = { route: await evaluate('location.pathname + location.search'), notice: await evaluate(NOTICE), owner: await owner(), ...nativeState() };
intercept = null;
await send('Fetch.disable', {});
// 2. The same account signs in again.
const s1 = signIn();
out.signIn1 = { landedOn: s1.landedOn ?? null, landedAfterMs: s1.landedAfterMs ?? null, formError: s1.formError ?? null, error: s1.error ?? null };
await sleep(4000);
await connect();
out.afterSameAccount = { route: await evaluate('location.pathname'), owner: await owner(), ...nativeState() };
// 3. A 401 the server does not explain. The fixture state is put back first (protocol 1's registration dropped
// the display credential at sign-in, by design).
await fixtureNotification('960102', '2');
out.before401 = { owner: await owner(), ...nativeState() };
await intercepting();
intercept = { status: 401, phrase: 'Unauthorized', body: { message: 'Not authenticated', code: 'not_authenticated' } };
await sleep(61000); // past the registration cooldown, so the next foreground checks the session again
await foreground();
await connect();
await sleep(2000);
out.after401 = { route: await evaluate('location.pathname + location.search'), notice: await evaluate(NOTICE), owner: await owner(), ...nativeState() };
intercept = null;
await send('Fetch.disable', {});
// 4. Sign in again and leave the phone signed in.
const s2 = signIn();
out.signIn2 = { landedOn: s2.landedOn ?? null, landedAfterMs: s2.landedAfterMs ?? null, formError: s2.formError ?? null, error: s2.error ?? null };
await sleep(4000);
await connect();
out.end = { route: await evaluate('location.pathname'), owner: await owner(), ...nativeState() };
await device('clearNotificationState');
out.intercepted = intercepted;
out.meSeen = meSeen;
out.replyErrors = replyErrors;
ws.close();
console.log(JSON.stringify(out, null, 1));
process.exit(0);
