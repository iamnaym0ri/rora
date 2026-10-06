// W-A step 5: a live, naturally expired inbox snapshot token (no clock change, no minted token).
//
//   capture   Opens the inbox on the A16 and keeps the action token of the app's own GET /inbox/v2 answer, privately
//             (scratchpad file outside the repo; only its length and time are printed or recorded).
//   stage     At least 15 minutes later: the user's action (Dismiss or Mark read on dm:2) is pressed on the real UI;
//             the request is held at the request stage and its snapshotToken replaced by the captured one (that token
//             is genuinely >= 15 min old, so the server's own check answers 409 inbox_snapshot_expired). Expected
//             from the app: one POST only (never resubmitted with a fresh token), the inbox re-read, and the in-place
//             "Your inbox was out of date ... It's up to date now." notice. Then the user's renewed action (pressed
//             again, nothing intercepted) is sent under the current snapshot and takes effect.
//             Tiers: live server expiry of a real token; harness = only the token substitution (the app re-reads every
//             25 s while the inbox is open, so it never holds a 15-minute-old token by itself).
//   forget    Deletes the private token file.
// Usage: node inbox-expiry-live.mjs capture|stage|forget <out.json> [--action=dismiss|read]
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [MODE, OUT] = process.argv.slice(2);
const ACTION = (process.argv.find((a) => a.startsWith('--action=')) || '--action=dismiss').split('=')[1];
const TOKEN_FILE = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/dbc22706-541f-4f88-a65a-da97f6c6ba2e/scratchpad/private-wa-expiry-token.json';
const LIFETIME_MS = 15 * 60 * 1000;
const log = existsSync(OUT || '') ? JSON.parse(readFileSync(OUT, 'utf8')) : { steps: [] };

if (MODE === 'forget') {
  if (existsSync(TOKEN_FILE)) unlinkSync(TOKEN_FILE);
  log.steps.push({ at: new Date().toISOString(), mode: 'forget', tokenFileGone: !existsSync(TOKEN_FILE) });
  writeFileSync(OUT, JSON.stringify(log, null, 1));
  console.log('token file removed');
  process.exit(0);
}

const s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const openInbox = async () => {
  if (await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`)) return;
  if (!(await ev(`location.pathname.startsWith('/main/')`))) { await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`); await sleep(1500); }
  await ev(`document.querySelector('.main-mobile-inbox-btn')?.click()`);
  await until(`document.querySelector('.main-inbox-overlay.is-visible .main-inbox-row, .main-inbox-overlay.is-visible .main-inbox-empty')`);
  await sleep(800);
};
const net = [];
const listBodies = new Map();
let substitute = null; let substituted = 0;
s.on(async (m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    if (p.request.method === 'OPTIONS' || !/\/rora\/main\/inbox/.test(u.pathname)) return;
    net.push({ at: new Date().toISOString().slice(11, 23) + 'Z', method: p.request.method, path: u.pathname });
    if (p.request.method === 'GET' && u.pathname === '/rora/main/inbox/v2') listBodies.set(p.requestId, true);
  } else if (m.method === 'Network.responseReceived') {
    let u; try { u = new URL(p.response.url); } catch { return; }
    if (/\/rora\/main\/inbox\/v2\/(read|dismiss|ack|read-all)$/.test(u.pathname)) net.push({ at: new Date().toISOString().slice(11, 23) + 'Z', status: p.response.status, path: u.pathname });
  } else if (m.method === 'Fetch.requestPaused') {
    try {
      if (substitute && p.request.method === 'POST' && /\/rora\/main\/inbox\/v2\//.test(p.request.url) && p.request.postData) {
        const body = JSON.parse(p.request.postData);
        body.snapshotToken = substitute;
        substituted += 1;
        await s.send('Fetch.continueRequest', { requestId: p.requestId, postData: Buffer.from(JSON.stringify(body)).toString('base64') });
        return;
      }
      await s.send('Fetch.continueRequest', { requestId: p.requestId });
    } catch { /* gone */ }
  }
});
await s.send('Network.enable');

const step = { at: new Date().toISOString(), mode: MODE, action: ACTION };
try {
  if (MODE === 'capture') {
    const got = new Promise((resolve) => {
      s.on(async (m) => {
        if (m.method !== 'Network.loadingFinished' || !listBodies.has(m.params.requestId)) return;
        const b = await s.send('Network.getResponseBody', { requestId: m.params.requestId });
        try { const j = JSON.parse(b.result?.body || '{}'); if (j.snapshotToken && j.account === 30) resolve(j); } catch { /* not json */ }
      });
    });
    await openInbox();
    // A refresh, so the answer is captured even if the inbox was already open.
    await ev(`document.querySelector('.main-inbox-overlay [aria-label="Refresh inbox"]')?.click()`);
    const answer = await Promise.race([got, sleep(12000).then(() => null)]);
    if (!answer) throw new Error('no inbox answer captured');
    const capturedAt = Date.now();
    writeFileSync(TOKEN_FILE, JSON.stringify({ token: answer.snapshotToken, capturedAt, account: answer.account }));
    const dm2 = (answer.events || []).find((e) => e.id === 'dm:2') || null;
    Object.assign(step, { capturedAtUtc: new Date(capturedAt).toISOString(), tokenLength: answer.snapshotToken.length, usableFromUtc: new Date(capturedAt + LIFETIME_MS + 30000).toISOString(),
      snapshot: { counts: answer.counts, dm2: dm2 && { unreadCount: dm2.unreadCount, countLabel: dm2.countLabel, activityId: dm2.activityId } } });
    console.log(`captured a ${answer.snapshotToken.length}-char token at ${step.capturedAtUtc}; stage it after ${step.usableFromUtc}`);
  } else if (MODE === 'stage') {
    const kept = JSON.parse(readFileSync(TOKEN_FILE, 'utf8'));
    const age = Date.now() - kept.capturedAt;
    step.tokenAgeSeconds = Math.round(age / 1000);
    if (age < LIFETIME_MS + 20000) throw new Error(`token only ${Math.round(age / 1000)} s old: natural expiry needs >= ${LIFETIME_MS / 1000 + 20} s`);
    await openInbox();
    await sleep(1500);
    const label = ACTION === 'read' ? 'Mark read' : 'Dismiss notification';
    const press = () => ev(`(() => { const r = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]')); if (!r) return 'no dm:2 row'; const b = [...r.querySelectorAll('.main-inbox-row-actions button')].find((x) => (x.getAttribute('aria-label') || x.textContent) === ${JSON.stringify(label)} && !x.disabled); if (!b) return 'no ${label} button'; b.click(); return 'pressed'; })()`);
    // 1. The staged action, carrying the genuinely expired token.
    substitute = kept.token;
    await s.send('Fetch.enable', { patterns: [{ urlPattern: '*://api.rorasocial.com/rora/main/inbox/v2/*', requestStage: 'Request' }] });
    net.length = 0;
    step.firstPress = await press();
    await sleep(1200);
    step.noticeAfterExpired = await ev(`[...document.querySelectorAll('.rora-app-notice, .rora-app-notice-line, [role="alert"]')].map((n) => n.textContent.trim()).filter(Boolean).join(' | ')`);
    await sleep(3000);
    await s.send('Fetch.disable');
    substitute = null;
    step.requestsAfterExpired = [...net];
    step.actionPostsAfterExpired = net.filter((r) => r.method === 'POST').length;
    step.substituted = substituted;
    // 2. The user's renewed action, nothing intercepted: the current snapshot.
    net.length = 0;
    await sleep(4500); // let the notice fade
    step.renewedPress = await press();
    await sleep(3500);
    step.requestsAfterRenewed = [...net];
    step.after = JSON.parse(await ev(`(async () => { const j = await (await fetch('https://api.rorasocial.com/rora/main/inbox/v2?filter=all&limit=50', { credentials: 'include' })).json(); const d = (j.events || []).find((e) => e.id === 'dm:2') || null; return JSON.stringify({ counts: j.counts, dm2: d && { unreadCount: d.unreadCount, countLabel: d.countLabel, activityId: d.activityId } }); })()`));
    console.log(JSON.stringify({ tokenAgeSeconds: step.tokenAgeSeconds, firstPress: step.firstPress, actionPostsAfterExpired: step.actionPostsAfterExpired, noticeAfterExpired: step.noticeAfterExpired, requestsAfterExpired: step.requestsAfterExpired, renewedPress: step.renewedPress, requestsAfterRenewed: step.requestsAfterRenewed, after: step.after }, null, 1));
  } else {
    throw new Error('mode must be capture, stage or forget');
  }
} catch (err) {
  step.error = String(err?.message || err);
  console.log('ERROR', step.error);
} finally {
  try { await s.send('Fetch.disable'); } catch { /* closed */ }
  s.close();
  log.steps.push(step);
  if (OUT) writeFileSync(OUT, JSON.stringify(log, null, 1));
}
