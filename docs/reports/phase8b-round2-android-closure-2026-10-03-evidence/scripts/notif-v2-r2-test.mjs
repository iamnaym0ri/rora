// Contract v2 r2 additions on the A16 against the LOCAL fixture (notification-fixture-server.mjs via adb reverse):
// the open-conversation suppression, the per-conversation clear (and an answer still on its way after it), the
// credential deletion of a protocol 1 registration, the bundled icon when there is no picture, and the lock-screen
// (public) version. Fixture text only. Ends by clearing the fixture credential and every notification.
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
const dmAnswer = (unread, avatar) => ({ body: { v: 2, kind: 'dm', unread, text: { title: 'fixture.dm', body: `sent you ${unread} new message${unread === 1 ? '' : 's'}` }, lock: { title: 'Rora', body: `You have ${unread} new message${unread === 1 ? '' : 's'}` }, avatar, badge: unread } });
const setAnswer = (e, answer) => fixture(`/__set?e=${e}&answer=${encodeURIComponent(JSON.stringify(answer))}`);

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
      largeIcon: icons[0] ?? null,
      publicTitle: titles[1] ?? null, publicText: texts[1] ?? null, publicLargeIcon: icons[1] ?? null,
      visibility: (block.match(/\bvis=([A-Z]+)/) || [])[1] ?? null,
    };
  }
  return null;
}

const out = {};
await fixture('/__reset');
out.capability = await device('notificationCapabilities');
await device('clearNotificationState');
out.store = await store();

// R1: open-conversation suppression. While the app is in front with G(15) on screen, nothing is fetched or posted.
out.R1_setActive = await device('setActiveConversation', { groupKey: G(15) });
let before = await requests();
await deliver({ e: '930001', g: G(15), n: '1', s: '1' }); await sleep(2500);
out.R1_activeConversation = { shown: shown(G(15)), requests: (await requests()) - before };
before = await requests();
await deliver({ e: '930002', g: G(16), n: '1', s: '1' }); await sleep(2500);
out.R1_otherConversation = { shown: Boolean(shown(G(16))), requests: (await requests()) - before };
out.R1_badKey = await device('setActiveConversation', { groupKey: 'not-a-key' });
await device('setActiveConversation', { groupKey: null });
await deliver({ e: '930003', g: G(15), n: '2', s: '1' }); await sleep(2500);
out.R1_afterClosed = Boolean(shown(G(15)));

// R2: a conversation read here goes at once.
const shownBeforeClear = Boolean(shown(G(16)));
out.R2_clear = await device('clearConversationNotifications', { groupKey: G(16) }); await sleep(600);
out.R2_clearConversation = { shownBefore: shownBeforeClear, shownAfter: Boolean(shown(G(16))), neighbourKept: Boolean(shown(G(15))) };

// R3: an answer already on its way when the conversation is read here is not posted.
await setAnswer('930004', { delay: 2500, ...dmAnswer(1, false) });
await deliver({ e: '930004', g: G(17), n: '1', s: '1' }); await sleep(400);
await device('clearConversationNotifications', { groupKey: G(17) }); await sleep(3500);
out.R3_lateAnswerAfterRead = { shown: shown(G(17)) };

// R4: no picture to show (avatar 204) -> the bundled Rora icon; the lock-screen version stays generic.
await setAnswer('930005', dmAnswer(2, false));
await deliver({ e: '930005', g: G(18), n: '2', s: '0' }); await sleep(2500);
out.R4_noPicture = shown(G(18));
await deliver({ e: '930006', g: G(19), n: '1', s: '0' }); await sleep(2500);
out.R4_withPicture = shown(G(19));

// R5: a protocol 1 registration deletes the credential; a v2 push then shows nothing and asks nothing.
out.R5_drop = await device('setNotificationCredential', { credential: null });
before = await requests();
await deliver({ e: '930007', g: G(21), n: '1', s: '1' }); await sleep(2000);
out.R5_afterDrop = { shown: shown(G(21)), requests: (await requests()) - before };

out.clear = await device('clearNotificationState'); await sleep(800);
out.leftShown = [15, 16, 17, 18, 19, 21].filter((n) => shown(G(n))).length;
out.fixtureLog = JSON.parse(await fixture('/__log')).map((r) => `${r.t} ${r.path.replace('/rora/main/push/', '')} e=${r.e} bearer=${r.bearer} cookie=${r.cookie}`);
ws.close();
console.log(JSON.stringify(out, null, 1));
