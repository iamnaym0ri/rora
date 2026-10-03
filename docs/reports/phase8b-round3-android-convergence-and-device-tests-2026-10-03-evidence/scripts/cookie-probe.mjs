// Do the native display requests carry the WebView's cookies, and do their response cookies land in its jar?
// LOCAL FIXTURE only (notification-fixture-server.mjs via `adb reverse tcp:8787`). A probe cookie is put in the
// WebView's jar for the fixture origin through DevTools; the renderer's details/avatar GETs, a reconcile and (r5
// builds) the binding check then go to the fixture, which logs cookie NAMES. Ends by clearing the fixture
// credential, every Rora notification and both probe cookies. Usage: node cookie-probe.mjs <label>
const label = process.argv[2] || 'run';
const FTAG = 'ab'.repeat(16);
const ORIGIN = 'http://127.0.0.1:8787';
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const device = async (method, arg) => (await send('Runtime.evaluate', { expression: `(async () => { try { const r = await window.Capacitor.Plugins.RoraDevice.${method}(${JSON.stringify(arg ?? {})}); return JSON.stringify(r ?? 'ok'); } catch (e) { return 'rejected: ' + (e.code || '') + ' ' + e.message; } })()`, returnByValue: true, awaitPromise: true })).result?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fixture = async (path) => (await fetch(`${ORIGIN}${path}`)).text();
const jar = async () => ((await send('Network.getCookies', { urls: [`${ORIGIN}/`, `${ORIGIN}/rora/main/push/display`] })).result?.cookies || []).map((c) => c.name).sort();
const out = { label, at: new Date().toISOString() };
await send('Network.enable');
await fixture('/__reset');
out.setProbe = (await send('Network.setCookie', { name: 'fixture_probe', value: '1', url: `${ORIGIN}/`, path: '/' })).result?.success ?? null;
out.jarBefore = await jar();
out.store = await device('setNotificationCredential', { credential: 'rpd1.fixture-credential-0001', expiresAt: '2026-11-01T00:00:00.000Z', apiOrigin: ORIGIN, detailsPath: '/rora/main/push/display', avatarPath: '/rora/main/push/display/avatar', bindingPath: '/rora/main/push/display/binding', attachmentTag: FTAG });
await device('debugDeliverConversationPush', { data: { v: '2', c: 'directMessages', a: FTAG, e: '900001', g: '01'.repeat(16), n: '1', s: '1' } });
await sleep(3500);
await device('reconcileNotifications');
await sleep(2500);
out.binding = await device('notificationBindingStatus');
await sleep(500);
out.requests = JSON.parse(await fixture('/__log')).map(({ path, bearer, cookie, cookieNames }) => ({ path, bearer, cookie, cookieNames }));
out.jarAfter = await jar();
out.responseCookieWrittenToJar = out.jarAfter.includes('fixture_display_set');
out.requestsWithCookie = out.requests.filter((r) => r.cookie).length;
// Cleanup: the fixture credential, the notification it posted, both probe cookies.
out.clear = await device('clearNotificationState');
await send('Network.deleteCookies', { name: 'fixture_probe', url: `${ORIGIN}/` });
await send('Network.deleteCookies', { name: 'fixture_display_set', url: `${ORIGIN}/` });
await send('Network.deleteCookies', { name: 'fixture_display_set', url: `${ORIGIN}/rora/main/push/display` });
out.jarCleaned = await jar();
console.log(JSON.stringify(out, null, 1));
ws.close();
