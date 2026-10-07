// LOCAL FIXTURE, not Rora: the two display routes of notification contract v2 (r1 §4), answering synthetic
// details per event id so the Android renderer can be exercised before the server's routes are live. The phone
// reaches it at http://127.0.0.1:8787 through `adb reverse` (debug builds only allow that cleartext origin).
// Every answer is made up ("fixture.dm", "Fixture group"); no member data is involved.
import http from 'node:http';
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('C:/Users/Joshua/projects/rora-android-testing/backend-logic/node_modules/sharp');
const CREDENTIAL = 'rpd1.fixture-credential-0001';
const avatar = await sharp({ create: { width: 96, height: 96, channels: 4, background: { r: 225, g: 19, b: 100, alpha: 1 } } }).png().toBuffer();
const dm = (unread, extra = {}) => ({
  v: 2, kind: 'dm', unread,
  text: { title: 'fixture.dm', body: unread === 1 ? 'sent you 1 new message' : unread > 9 ? 'sent you 9+ new messages' : `sent you ${unread} new messages` },
  lock: { title: 'Rora', body: unread === 1 ? 'You have 1 new message' : unread > 9 ? 'You have 9+ new messages' : `You have ${unread} new messages` },
  avatar: true, badge: unread + 2, ...extra,
});
const scenarios = {
  900002: { body: dm(3) },
  900003: { body: dm(12) },
  900004: { body: dm(0) },
  900005: { status: 404, body: { code: 'unavailable' } },
  900006: { status: 401, body: { code: 'credential_revoked' } },
  900007: { delay: 6000, body: dm(2) },
  900008: { status: 500, body: { code: 'internal' } },
  900009: { body: { v: 2, kind: 'group', unread: 4, text: { title: 'Fixture group', body: '4 new messages' }, lock: { title: 'Rora', body: 'You have 4 new messages' }, avatar: false, badge: 6 } },
  900010: { delay: 2500, body: dm(2) },
  900011: { body: dm(3) },
};
const overrides = new Map();
const log = [];
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/__log') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(log)); return; }
  if (url.pathname === '/__reset') { log.length = 0; overrides.clear(); res.end('ok'); return; }
  if (url.pathname === '/__set') { overrides.set(url.searchParams.get('e'), JSON.parse(url.searchParams.get('answer'))); res.end('ok'); return; }
  const e = url.searchParams.get('e');
  const auth = req.headers.authorization || '';
  log.push({ t: new Date().toISOString().slice(11, 23), path: url.pathname, e, bearer: auth === `Bearer ${CREDENTIAL}` ? 'fixture' : (auth ? 'other' : 'none'), cookie: Boolean(req.headers.cookie) });
  const send = (status, body, type = 'application/json') => { res.statusCode = status; res.setHeader('content-type', type); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
  if (auth !== `Bearer ${CREDENTIAL}`) return send(401, { code: 'credential_expired' });
  const scenario = overrides.get(e) || scenarios[e] || { body: dm(1) };
  if (scenario.delay) await new Promise((r) => setTimeout(r, scenario.delay));
  if (url.pathname === '/rora/main/push/display') return send(scenario.status || 200, scenario.body);
  if (url.pathname === '/rora/main/push/display/avatar') {
    if (scenario.status) return send(scenario.status, scenario.body);
    if (scenario.body?.avatar === false) { res.statusCode = 204; res.end(); return; }
    res.setHeader('cache-control', 'private, no-store');
    return send(200, avatar, 'image/png');
  }
  send(404, { code: 'unavailable' });
});
server.listen(8787, '127.0.0.1', () => console.log('fixture listening on 127.0.0.1:8787'));
