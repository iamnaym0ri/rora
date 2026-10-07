// Round 2, A3/A2 fencing on the A16 against the LOCAL fixture (notification-fixture-server.mjs via adb reverse
// tcp:8787): nothing of a cleared, switched or revoked binding may come back, dismissed notifications stay dismissed,
// quiet updates never alert, the open conversation is suppressed only while the app is in front, and older events
// never override newer ones. Fixture text only. Ends by clearing everything.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const TAG_A = 'ab'.repeat(16);
const TAG_B = 'cd'.repeat(16);
const G = (n) => String(n).padStart(2, '0').repeat(16);
let ws, id = 0;
const pending = new Map();
async function connect() {
  const list = await (await fetch('http://127.0.0.1:9222/json')).json();
  const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
}
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const device = async (method, arg) => (await send('Runtime.evaluate', { expression: `(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + e.message; } })()`, returnByValue: true, awaitPromise: true })).result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fixture = async (path) => (await fetch(`http://127.0.0.1:8787${path}`)).text();
const requests = async () => JSON.parse(await fixture('/__log')).length;
const deliver = (tag, data) => device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: tag, ...data } });
const store = (tag) => device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: 'http://127.0.0.1:8787', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: tag });
const dm = (unread, extra = {}) => ({ body: { v: 2, kind: 'dm', unread, text: { title: 'fixture.dm', body: `sent you ${unread} new message${unread === 1 ? '' : 's'}` }, lock: { title: 'Rora', body: `You have ${unread} new message${unread === 1 ? '' : 's'}` }, avatar: false, badge: unread }, ...extra });
const setAnswer = (e, answer) => fixture(`/__set?e=${e}&answer=${encodeURIComponent(JSON.stringify(answer))}`);
const cached = () => { try { return adb('shell', 'run-as', 'com.rorasocial.app', 'ls', 'no_backup/rora_push_identity').split(/\s+/).filter((f) => f.endsWith('.json')).length; } catch { return 0; } };
function record(tag) {
  const text = adb('shell', 'dumpsys', 'notification', '--noredact');
  const head = 'NotificationRecord(';
  const scope = text.slice(0, Math.max(0, text.indexOf('mArchive')) || text.length);
  for (let i = scope.indexOf(head); i >= 0; i = scope.indexOf(head, i + 1)) {
    const line = scope.slice(i, scope.indexOf('\n', i));
    if (!line.includes('pkg=com.rorasocial.app') || !line.includes(`tag=${tag}`)) continue;
    const rest = scope.slice(i + head.length);
    const next = rest.indexOf(head);
    const block = next < 0 ? rest.slice(0, 12000) : rest.slice(0, next);
    return {
      title: (block.match(/android\.title=String \(([^)]*)\)/) || [])[1] ?? null,
      flags: (block.match(/flags=([A-Z_|]+)/) || [])[1] ?? '',
      silentGroup: /groupKey=[^\n]*\|g:silent|mGroupKey=silent|group=silent|groupKey=.*silent/.test(block.slice(0, 2000)),
      interruptive: (block.match(/mInterruptive=(\w+)/) || block.match(/interruptive=(\w+)/) || [])[1] ?? null,
      sound: (block.match(/\bsound=([^\s]+)/) || [])[1] ?? null,
    };
  }
  return null;
}
function swipeAway(tag) {
  // Pull the shade down and swipe the fixture notification away like a finger would.
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  execFileSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 1200']);
  adb('shell', 'uiautomator', 'dump', '/sdcard/rora-ui.xml');
  const xml = adb('shell', 'cat', '/sdcard/rora-ui.xml');
  adb('shell', 'rm', '-f', '/sdcard/rora-ui.xml');
  const m = /text="(Rora|fixture\.dm)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(xml);
  if (!m) { adb('shell', 'cmd', 'statusbar', 'collapse'); return false; }
  const y = Math.round((Number(m[3]) + Number(m[5])) / 2);
  adb('shell', 'input', 'swipe', '200', String(y), '1050', String(y), '250');
  execFileSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 800']);
  adb('shell', 'cmd', 'statusbar', 'collapse');
  return true;
}

await connect();
const out = {};
await fixture('/__reset');
await device('clearNotificationState');
out.capability = await device('notificationCapabilities');

// F1. A clear (logout) while the answer is on its way: nothing comes back, nothing is cached.
await store(TAG_A);
await setAnswer('950001', dm(2, { delay: 2500 }));
await deliver(TAG_A, { e: '950001', g: G(41), n: '2', s: '1' }); await sleep(500);
const shownBeforeClear = Boolean(record(G(41)));
await device('clearNotificationState'); await sleep(3500);
out.F1_clearDuringEnrichment = { shownBeforeClear, shownAfter: Boolean(record(G(41))), cachedIdentities: cached() };

// F2. Another account's credential lands while A's answer is on its way: A's answer is not posted.
await store(TAG_A);
await setAnswer('950002', dm(1, { delay: 2500 }));
await deliver(TAG_A, { e: '950002', g: G(42), n: '1', s: '1' }); await sleep(500);
await store(TAG_B); await sleep(3500);
const f2 = record(G(42));
out.F2_switchDuringEnrichment = { stillGeneric: f2 ? f2.title === 'Rora' : null, cachedIdentities: cached() };
await device('clearNotificationState');

// F3. A revoked credential clears every conversation, the credential and the cache.
await store(TAG_A);
await deliver(TAG_A, { e: '950003', g: G(43), n: '1', s: '1' }); await sleep(2500);
const before3 = { g43: Boolean(record(G(43))), cached: cached() };
await deliver(TAG_A, { e: '900006', g: G(44), n: '1', s: '1' }); await sleep(2500);
const reqBefore = await requests();
await deliver(TAG_A, { e: '950004', g: G(45), n: '1', s: '1' }); await sleep(1500);
out.F3_revoked = { before: before3, after: { g43: Boolean(record(G(43))), g44: Boolean(record(G(44))), cached: cached() }, nextPushRequests: (await requests()) - reqBefore, nextPushShown: Boolean(record(G(45))) };

// F4. Dismissed while the answer is on its way: not brought back.
await store(TAG_A);
await setAnswer('950005', dm(1, { delay: 4000 }));
await deliver(TAG_A, { e: '950005', g: G(46), n: '1', s: '1' }); await sleep(600);
const swiped = swipeAway(G(46));
await sleep(4500);
out.F4_dismissedDuringEnrichment = { swiped, shownAfterAnswer: Boolean(record(G(46))) };

// F5. A quiet update after the conversation's notification was dismissed: posted silently, never alerting.
await deliver(TAG_A, { e: '950006', g: G(47), n: '1', s: '1' }); await sleep(2500);
const alerting = record(G(47));
const swiped5 = swipeAway(G(47));
await deliver(TAG_A, { e: '950007', g: G(47), n: '2', s: '0' }); await sleep(2500);
out.F5_quietAfterDismiss = { firstPost: alerting, swiped: swiped5, quietPost: record(G(47)) };

// F6. The open conversation is suppressed only while the app is in front.
await device('setActiveConversation', { groupKey: G(48) });
let before6 = await requests();
await deliver(TAG_A, { e: '950008', g: G(48), n: '1', s: '1' }); await sleep(2000);
const inFront = { shown: Boolean(record(G(48))), requests: (await requests()) - before6 };
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(1500);
before6 = await requests();
await deliver(TAG_A, { e: '950009', g: G(48), n: '1', s: '1' }).catch(() => null);
await sleep(2500);
const inBackground = { shown: Boolean(record(G(48))), requests: (await requests()) - before6 };
adb('shell', 'monkey', '-p', 'com.rorasocial.app', '-c', 'android.intent.category.LAUNCHER', '1');
await sleep(3000);
out.F6_activityBoundSuppression = { inFront, inBackground };

// F7. An older event after a newer one changes nothing.
await setAnswer('950011', dm(3));
await deliver(TAG_A, { e: '950011', g: G(49), n: '3', s: '1' }); await sleep(2500);
const newer = record(G(49));
const before7 = await requests();
await deliver(TAG_A, { e: '950010', g: G(49), n: '1', s: '0' }); await sleep(2000);
out.F7_olderEvent = { newerTitle: newer?.title ?? null, afterOlder: record(G(49))?.title ?? null, requestsForOlder: (await requests()) - before7 };

out.end = await device('clearNotificationState'); await sleep(600);
out.endCached = cached();
out.endShown = [41, 42, 43, 44, 45, 46, 47, 48, 49].filter((n) => record(G(n))).length;
out.fixtureLog = JSON.parse(await fixture('/__log')).map((r) => `${r.t} ${r.path.replace('/rora/main/push/', '')} e=${r.e} bearer=${r.bearer} cookie=${r.cookie}`);
ws.close();
console.log(JSON.stringify(out, null, 1));
