// Round 2, after the race review: the native fixes on the A16 against the LOCAL fixture (adb reverse tcp:8787).
// F8 a late "revoked" for an older binding leaves a newer one alone; F9 a credential for another tag clears the
// previous binding's notifications; F10 a quiet push for a conversation read here posts only what Rora confirms;
// F11 {credential:null} forgets cached names and pictures but keeps what is shown. Fixture text only.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const TAG_A = 'ab'.repeat(16), TAG_B = 'cd'.repeat(16);
const G = (n) => String(n).padStart(2, '0').repeat(16);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const device = (method, arg) => new Promise((r) => { const n = ++id; pending.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { returnByValue: true, awaitPromise: true, expression: `(async () => { try { return JSON.stringify(await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}) ?? 'ok'); } catch (e) { return 'rejected: ' + e.message; } })()` } })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fixture = async (p) => (await fetch(`http://127.0.0.1:8787${p}`)).text();
const requests = async () => JSON.parse(await fixture('/__log')).length;
const setAnswer = (e, answer) => fixture(`/__set?e=${e}&answer=${encodeURIComponent(JSON.stringify(answer))}`);
const store = (tag, credential = 'rpd1.fixture-credential-0001') => device('setNotificationCredential', { credential, expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: 'http://127.0.0.1:8787', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: tag });
const deliver = (tag, data) => device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: tag, ...data } });
const dm = (unread) => ({ body: { v: 2, kind: 'dm', unread, text: unread ? { title: 'fixture.dm', body: `sent you ${unread} new message${unread === 1 ? '' : 's'}` } : null, lock: unread ? { title: 'Rora', body: `You have ${unread} new message${unread === 1 ? '' : 's'}` } : null, avatar: false, badge: unread } });
const blob = () => adb('shell', 'run-as', 'com.rorasocial.app', 'cat', 'shared_prefs/rora_push_display.xml').includes('name="blob"');
const cached = () => { try { return adb('shell', 'run-as', 'com.rorasocial.app', 'ls', 'no_backup/rora_push_identity').split(/\s+/).filter((f) => f.endsWith('.json')).length; } catch { return 0; } };
function record(tag) {
  const text = adb('shell', 'dumpsys', 'notification', '--noredact').split('mArchive')[0];
  const i = text.indexOf(`tag=${tag}`);
  if (i < 0) return null;
  const block = text.slice(i, i + 6000);
  return { text: (block.match(/android\.text=String \(([^)]*)\)/) || [])[1] ?? null, flags: (block.match(/flags=([A-Z_|]+)/) || [])[1] ?? '' };
}
const out = {};
await fixture('/__reset');
await device('clearNotificationState');

// F8. A's request is answered "revoked" only after B's credential is stored: B keeps working.
await store(TAG_A);
await setAnswer('900006', { status: 401, body: { code: 'credential_revoked' }, delay: 2500 });
await deliver(TAG_A, { e: '900006', g: G(61), n: '1', s: '1' }); await sleep(500);
await store(TAG_B, 'rpd1.fixture-credential-0002'); await sleep(3200);
const blobAfterLateRevoked = blob();
const before8 = await requests();
await deliver(TAG_B, { e: '970001', g: G(62), n: '1', s: '1' }); await sleep(2500);
out.F8_lateRevokedForOlderBinding = { newerCredentialStillStored: blobAfterLateRevoked, newerPushAsked: (await requests()) - before8, newerPushShown: Boolean(record(G(62))) };
await device('clearNotificationState');

// F9. A credential for another tag clears what the previous binding showed.
await store(TAG_A);
await deliver(TAG_A, { e: '970002', g: G(63), n: '1', s: '1' }); await sleep(2500);
const shownBefore9 = Boolean(record(G(63)));
await store(TAG_B); await sleep(800);
out.F9_newTagClearsOld = { shownBefore: shownBefore9, shownAfter: Boolean(record(G(63))), cachedAfter: cached() };
await device('clearNotificationState');

// F10. Read here, then a quiet push arrives (older news, or a real new message): posted only if Rora confirms.
await store(TAG_A);
await deliver(TAG_A, { e: '970003', g: G(64), n: '1', s: '1' }); await sleep(2500);
await device('clearConversationNotifications', { groupKey: G(64) }); await sleep(500);
await setAnswer('970004', dm(0));
let before10 = await requests();
await deliver(TAG_A, { e: '970004', g: G(64), n: '1', s: '0' }); await sleep(2500);
const staleQuiet = { shown: Boolean(record(G(64))), asked: (await requests()) - before10 };
await setAnswer('970005', dm(2));
before10 = await requests();
await deliver(TAG_A, { e: '970005', g: G(64), n: '2', s: '0' }); await sleep(2500);
const confirmedQuiet = { record: record(G(64)), asked: (await requests()) - before10 };
await deliver(TAG_A, { e: '970006', g: G(64), n: '3', s: '1' }); await sleep(2500);
out.F10_quietAfterLocalRead = { staleQuiet, confirmedQuiet, nextAlert: record(G(64)) };
await device('clearNotificationState');

// F11. {credential: null}: cached names and pictures go, what is shown stays.
await store(TAG_A);
await deliver(TAG_A, { e: '970007', g: G(65), n: '1', s: '1' }); await sleep(2500);
const cachedBefore = cached();
await device('setNotificationCredential', { credential: null }); await sleep(500);
out.F11_dropForgetsIdentities = { cachedBefore, cachedAfter: cached(), credentialStored: blob(), stillShown: Boolean(record(G(65))) };

out.end = await device('clearNotificationState'); await sleep(500);
out.endCached = cached();
out.fixtureLog = JSON.parse(await fixture('/__log')).map((r) => `${r.t} ${r.path.replace('/rora/main/push/', '')} e=${r.e} bearer=${r.bearer} cookie=${r.cookie}`);
ws.close();
console.log(JSON.stringify(out, null, 1));
