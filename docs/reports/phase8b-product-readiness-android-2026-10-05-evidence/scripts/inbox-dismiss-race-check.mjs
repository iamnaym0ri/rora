// C5 (server repair 98b15344) on the A16: a Dismiss must be sent under the snapshot of the row that was on screen
// when it was pressed, even when a fresh inbox answer replaces the rows during its 220 ms exit animation.
// Harness tier for the action: POST /inbox/v2/dismiss is held at the request stage, its token compared, then answered
// 200 here (the account's inbox is not changed). The list answers are live. Tokens are never written out: only
// "equals the clicked snapshot's token" / "equals the newer one".
// Usage: node inbox-dismiss-race-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString() };
const s = await attach();
const ev = (expr) => s.eval(expr);
const until = async (expr, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(120); } return false; };
const lists = []; // tokens of list answers, in arrival order (memory only)
const pendingList = new Set();
let dismissToken = null; let dismissCount = 0;
s.on(async (m) => {
  const p = m.params || {};
  try {
    if (m.method === 'Network.requestWillBeSent' && p.request.method === 'GET' && /\/rora\/main\/inbox\/v2\?/.test(p.request.url)) pendingList.add(p.requestId);
    else if (m.method === 'Network.loadingFinished' && pendingList.has(p.requestId)) {
      pendingList.delete(p.requestId);
      const b = await s.send('Network.getResponseBody', { requestId: p.requestId });
      const j = JSON.parse(b.result?.body || '{}');
      if (j.snapshotToken) lists.push({ at: Date.now(), token: j.snapshotToken });
    } else if (m.method === 'Fetch.requestPaused') {
      if (p.request.method === 'POST' && /\/inbox\/v2\/dismiss$/.test(new URL(p.request.url).pathname)) {
        dismissCount += 1;
        try { dismissToken = JSON.parse(p.request.postData || '{}').snapshotToken || null; } catch { dismissToken = null; }
        await s.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }],
          body: Buffer.from(JSON.stringify({ version: 2, account: 30, updated: true })).toString('base64') });
        return;
      }
      await s.send('Fetch.continueRequest', { requestId: p.requestId });
    }
  } catch { /* gone */ }
});
await s.send('Network.enable');
await s.send('Fetch.enable', { patterns: [{ urlPattern: '*://api.rorasocial.com/rora/main/inbox/v2/*', requestStage: 'Request' }] });

try {
  if (!(await ev(`location.pathname.startsWith('/main/')`))) { await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`); await sleep(1500); }
  if (!(await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`))) await ev(`document.querySelector('.main-mobile-inbox-btn')?.click()`);
  await until(`document.querySelector('.main-inbox-overlay.is-visible .main-inbox-row')`);
  // A fresh answer on screen first, so "the clicked snapshot" is a known one.
  await ev(`document.querySelector('.main-inbox-overlay [aria-label="Refresh inbox"]')?.click()`);
  await sleep(2500);
  const shownToken = lists.at(-1)?.token || null;
  out.listsBeforePress = lists.length;
  // Press Dismiss on dm:2, then make a new answer land during the exit animation (the Refresh button, ~60 ms later).
  out.press = await ev(`(() => { const r = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]')); if (!r) return 'no dm:2 row'; const b = r.querySelector('button[aria-label="Dismiss notification"]'); if (!b) return 'no dismiss'; b.click(); setTimeout(() => document.querySelector('.main-inbox-overlay [aria-label="Refresh inbox"]')?.click(), 60); return 'pressed'; })()`);
  await sleep(3000);
  const newer = lists.filter((x) => x.token !== shownToken);
  out.listAnswersDuringAnimation = newer.length;
  out.dismissPosts = dismissCount;
  out.dismissCarried = !dismissToken ? 'none' : dismissToken === shownToken ? 'the clicked snapshot' : newer.some((x) => x.token === dismissToken) ? 'a NEWER snapshot (defect)' : 'another token';
  out.newerAnswerArrivedBeforeSend = newer.length > 0;
  await sleep(2000);
  out.rowBack = await ev(`Boolean([...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]')))`);
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  try { await s.send('Fetch.disable'); } catch { /* closed */ }
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
