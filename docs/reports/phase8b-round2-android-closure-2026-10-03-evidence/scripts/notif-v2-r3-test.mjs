// Contract v2 r3 Android renderer on the A16 against the LOCAL fixture (notification-fixture-server.mjs, via
// `adb reverse tcp:8787 tcp:8787`). Deliveries go through the debug-only RoraDevice.debugDeliverConversationPush,
// i.e. the same ConversationNotifications.deliver() FCM reaches; what Android then shows is read back from
// `dumpsys notification --noredact` (fixture text only). r3 shape: posted at once from the push (the conversation's
// cached identity or the generic wording), then enriched in place; a quiet update for a known conversation asks
// nothing. Ends by clearing the fixture credential, the identity cache and every notification.
import { execFileSync } from 'node:child_process';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const FTAG = 'ab'.repeat(16);
const G = (n) => String(n).padStart(2, '0').repeat(16);
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const device = async (method, arg) => (await send('Runtime.evaluate', { expression: `(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + e.message; } })()`, returnByValue: true, awaitPromise: true })).result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fixture = async (path) => (await fetch(`http://127.0.0.1:8787${path}`)).text();
const requests = async () => JSON.parse(await fixture('/__log')).length;
const deliver = (data) => device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: FTAG, ...data } });
const store = () => device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: 'http://127.0.0.1:8787', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: FTAG });
const setAnswer = (e, answer) => fixture(`/__set?e=${e}&answer=${encodeURIComponent(JSON.stringify(answer))}`);
const cachedIdentities = () => {
  try { return execFileSync(ADB, ['shell', 'run-as', 'com.rorasocial.app', 'ls', 'no_backup/rora_push_identity'], { encoding: 'utf8' }).split(/\s+/).filter((f) => f.endsWith('.json')).length; } catch { return 0; }
};

function shown(tag) {
  const text = execFileSync(ADB, ['shell', 'dumpsys', 'notification', '--noredact'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const head = 'NotificationRecord(';
  for (let i = text.indexOf(head); i >= 0; i = text.indexOf(head, i + 1)) {
    const line = text.slice(i, text.indexOf('\n', i));
    if (!line.includes('pkg=com.rorasocial.app') || !line.includes(`tag=${tag}`)) continue;
    const rest = text.slice(i + head.length);
    const next = rest.indexOf(head);
    const block = next < 0 ? rest.slice(0, 12000) : rest.slice(0, next);
    const all = (re) => [...block.matchAll(re)].map((m) => m[1]);
    const titles = all(/android\.title=String \(([^)]*)\)/g);
    const texts = all(/android\.text=String \(([^)]*)\)/g);
    const icons = all(/android\.largeIcon=([^\n]*)/g).map((v) => v.trim());
    return {
      title: titles[0] ?? null, text: texts[0] ?? null,
      style: ((block.match(/android\.template=String \(([^)]*)\)/) || [])[1] || '').replace('android.app.Notification$', ''),
      number: (block.match(/\bnumber=(\d+)/) || [])[1] ?? null,
      onlyAlertOnce: /ONLY_ALERT_ONCE/.test(block.slice(0, 1500)),
      largeIcon: icons[0] ?? null,
      publicTitle: titles[1] ?? null, publicText: texts[1] ?? null,
      visibility: (block.match(/\bvis=([A-Z]+)/) || [])[1] ?? null,
    };
  }
  return null;
}

const out = {};
await fixture('/__reset');
out.capability = await device('notificationCapabilities');
out.clearFirst = await device('clearNotificationState');
out.store = await store();
out.storeBadOrigin = await device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', apiOrigin: 'https://evil.example', detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', attachmentTag: FTAG });

// T1: posted at once, before Rora answers; enriched in place when it does.
await setAnswer('900030', { delay: 3000, body: { v: 2, kind: 'dm', unread: 2, text: { title: 'fixture.dm', body: 'sent you 2 new messages' }, lock: { title: 'Rora', body: 'You have 2 new messages' }, avatar: true, badge: 2 } });
await deliver({ e: '900030', g: G(30), n: '2', s: '1' }); await sleep(700);
out.T1_atOnce = shown(G(30));
await sleep(3800);
out.T1_enriched = shown(G(30));

let before;
await deliver({ e: '900001', g: G(1), n: '1', s: '1' }); await sleep(2500);
out.S1_first = shown(G(1));
before = await requests();
await deliver({ e: '900002', g: G(1), n: '3', s: '0' }); await sleep(1500);
out.S2_quietUpdateKnown = { ...shown(G(1)), requests: (await requests()) - before };
before = await requests();
await deliver({ e: '900003', g: G(1), n: '12', s: '0' }); await sleep(1500);
out.S3_nineplusKnown = { ...shown(G(1)), requests: (await requests()) - before };
await deliver({ e: '900004', g: G(1), n: '4', s: '1' }); await sleep(2500);
out.S4_readElsewhere = shown(G(1));
await deliver({ e: '900005', g: G(5), n: '1', s: '1' }); await sleep(2500);
out.S5_unavailable = shown(G(5));
await deliver({ e: '900007', g: G(6), n: '2', s: '1' }); await sleep(5500);
out.S6_slowGeneric = shown(G(6));
await deliver({ e: '900008', g: G(7), n: '1', s: '1' }); await sleep(2500);
out.S7_errorGeneric = shown(G(7));
before = await requests();
await device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: 'cd'.repeat(16), e: '900001', g: G(8), n: '1', s: '1' } }); await sleep(2000);
out.S8_otherAccountTag = { shown: shown(G(8)), requestsMade: (await requests()) - before };
await deliver({ e: '900009', g: G(9), n: '4', s: '1' }); await sleep(2500);
out.S9_group = shown(G(9));
await deliver({ e: '900010', g: G(10), n: '2', s: '1' }); await sleep(150);
await deliver({ e: '900011', g: G(10), n: '3', s: '0' }); await sleep(4000);
out.S10_lateOlderAnswer = shown(G(10));
await deliver({ e: '900012', g: G(11), n: '1', s: '1' }); await sleep(2500);
const reconBefore = shown(G(11));
await setAnswer('900012', { body: { v: 2, kind: 'dm', unread: 0, text: null, lock: null, avatar: false, badge: 0 } });
await device('reconcileNotifications'); await sleep(3000);
out.S11_reconcileAfterRead = { before: Boolean(reconBefore), after: shown(G(11)) };
await deliver({ e: '900006', g: G(13), n: '1', s: '1' }); await sleep(2500);
out.S12_revoked = shown(G(13));
before = await requests();
await deliver({ e: '900013', g: G(14), n: '1', s: '1' }); await sleep(2000);
out.S12_afterRevoked = { shown: shown(G(14)), requestsMade: (await requests()) - before };
// Again with a credential: clearing removes what is shown and the identity cache.
await store();
await deliver({ e: '900020', g: G(20), n: '1', s: '0' }); await sleep(2500);
const shownBeforeClear = Boolean(shown(G(20)));
const cachedBeforeClear = cachedIdentities();
out.S13_clear = { shownBeforeClear, cachedBeforeClear, clear: await device('clearNotificationState') };
await sleep(800);
out.S13_clear.after = shown(G(20));
out.S13_clear.cachedAfter = cachedIdentities();
await deliver({ e: '900021', g: G(21), n: '1', s: '1' }); await sleep(2000);
out.S13_afterClearDelivery = shown(G(21));
// T3: after a clear, a quiet update for a conversation known before asks again (nothing cached any more).
await store();
before = await requests();
await deliver({ e: '900009', g: G(9), n: '4', s: '0' }); await sleep(2500);
out.T3_quietAfterClear = { requests: (await requests()) - before, shown: shown(G(9)) };
out.end = await device('clearNotificationState');
await sleep(500);
out.endCached = cachedIdentities();
out.fixtureLog = JSON.parse(await fixture('/__log')).map((r) => `${r.t} ${r.path.replace('/rora/main/push/', '')} e=${r.e} bearer=${r.bearer} cookie=${r.cookie}`);
ws.close();
console.log(JSON.stringify(out, null, 1));
