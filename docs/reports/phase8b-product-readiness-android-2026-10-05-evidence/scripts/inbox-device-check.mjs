// Inbox v2 on the A16 (product readiness): what the shared client does with the LIVE v2 server.
//
// Tiers, per case:
// - live: real server answers, nothing intercepted (open the inbox, rows, identity, pictures, counts, no POST
//   on load, the avatar opening the profile).
// - live answers + harness page size: Load more after a fresh reload, the list's limit rewritten 50 -> 2 at
//   the request stage, so a 7-row inbox pages through its opaque cursor.
// - harness: POSTs to /inbox/v2/* are intercepted with the Fetch domain and answered here, so no inbox
//   action reaches the server (the account's real inbox state is never changed by this script). The list
//   GETs stay live unless the case says it patched one. Unplanned action POSTs are blocked, never sent.
//
// Never prints tokens, cookies or message bodies: tokens appear only as lengths.
// Usage: node inbox-device-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString(), cases: {} };
const s = await attach();
const ev = (expr) => s.eval(expr);
const json = (expr) => ev(`JSON.stringify(${expr})`).then((v) => (v == null ? null : JSON.parse(v)));
const until = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(120); } return false; };

// ── Network log: every inbox request, method + path + (sanitized) body ────────────────────────────
const net = [];
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent') return;
  const r = m.params.request; let u; try { u = new URL(r.url); } catch { return; }
  if (!/\/rora\/main\/(inbox|messages\/unread-summary|push\/badge)/.test(u.pathname) || r.method === 'OPTIONS') return;
  let body = null;
  if (r.postData) { try { const b = JSON.parse(r.postData); body = { ...b, ...(b.snapshotToken ? { snapshotToken: `len ${String(b.snapshotToken).length}` } : {}) }; } catch { body = '(unparsed)'; } }
  net.push({ t: Date.now(), method: r.method, path: u.pathname, query: Object.fromEntries([...u.searchParams].map(([k, v]) => [k, k === 'cursor' ? `len ${v.length}` : v])), body });
});
await s.send('Network.enable');

// ── Fetch interception (harness) ──────────────────────────────────────────────────────────────────
let actionPlan = []; // queue of { status, body } answers for POST /inbox/v2/*
let listRewrite = null; // (url) => url  for GET /inbox/v2 at the request stage
let listBodyPatch = null; // (json) => json  for GET /inbox/v2 at the response stage
const injected = [];
const corsHeaders = [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }];
s.on(async (m) => {
  if (m.method !== 'Fetch.requestPaused') return;
  const p = m.params; const u = new URL(p.request.url);
  const isList = p.request.method === 'GET' && u.pathname === '/rora/main/inbox/v2';
  const isAction = p.request.method === 'POST' && u.pathname.startsWith('/rora/main/inbox/v2/');
  try {
    if (p.responseStatusCode != null) { // response stage
      if (isList && listBodyPatch) {
        const raw = await s.send('Fetch.getResponseBody', { requestId: p.requestId });
        const text = raw.result?.base64Encoded ? Buffer.from(raw.result.body, 'base64').toString('utf8') : raw.result?.body;
        const patched = JSON.stringify(listBodyPatch(JSON.parse(text)));
        injected.push({ t: Date.now(), what: 'list answer patched' });
        await s.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: p.responseStatusCode, responseHeaders: p.responseHeaders, body: Buffer.from(patched).toString('base64') });
        return;
      }
      await s.send('Fetch.continueRequest', { requestId: p.requestId });
      return;
    }
    if (isAction) {
      const answer = actionPlan.shift();
      if (!answer) { // never let an unplanned action through
        injected.push({ t: Date.now(), what: `${u.pathname} BLOCKED (unplanned)` });
        await s.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' });
        return;
      }
      injected.push({ t: Date.now(), what: `${u.pathname} answered ${answer.status}` });
      await s.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: answer.status, responseHeaders: corsHeaders, body: Buffer.from(JSON.stringify(answer.body)).toString('base64') });
      return;
    }
    if (isList && listRewrite) { await s.send('Fetch.continueRequest', { requestId: p.requestId, url: listRewrite(p.request.url) }); return; }
    await s.send('Fetch.continueRequest', { requestId: p.requestId });
  } catch { /* request gone */ }
});
await s.send('Fetch.enable', { patterns: [
  { urlPattern: '*://api.rorasocial.com/rora/main/inbox/v2*', requestStage: 'Request' },
  { urlPattern: '*://api.rorasocial.com/rora/main/inbox/v2?*', requestStage: 'Response' },
] });

const okAnswer = { status: 200, body: { version: 2, account: 30, updated: true } };
const expired = { status: 409, body: { code: 'inbox_snapshot_expired' } };
const rowsNow = () => json(`[...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].map((r) => ({
  label: r.getAttribute('aria-label'),
  primary: r.querySelector('.main-inbox-row-head p')?.textContent || null,
  sub: [...r.querySelectorAll('.main-inbox-row-sub')].map((x) => x.textContent),
  unread: r.classList.contains('is-unread'),
  avatarBtn: r.querySelector('.main-inbox-row-avatarBtn')?.getAttribute('aria-label') || null,
  img: (() => { const i = r.querySelector('.main-inbox-row-avatar img'); return i ? { state: i.getAttribute('data-media-state'), src: (i.getAttribute('src') || '').slice(0, 26), w: i.naturalWidth } : null; })(),
  actorLink: r.querySelector('.main-inbox-actor-link')?.textContent || null,
  buttons: [...r.querySelectorAll('.main-inbox-row-actions button')].map((b) => b.getAttribute('aria-label') || b.textContent),
}))`);
// Click a button inside the FIRST row that has it (rows can share their text).
const clickFirst = (label) => ev(`(() => { for (const r of document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')) { const b = [...r.querySelectorAll('.main-inbox-row-actions button')].find((x) => (x.getAttribute('aria-label') || x.textContent) === ${JSON.stringify(label)} && !x.disabled); if (b) { b.click(); return r.querySelector('.main-inbox-row-head p')?.textContent || 'clicked'; } } return null; })()`);
const openInbox = async () => {
  await ev(`(document.querySelector('.main-mobile-inbox-btn') || document.querySelector('.main-mail-btn'))?.click()`);
  return until(`document.querySelector('.main-inbox-overlay.is-visible .main-inbox-row, .main-inbox-overlay.is-visible .main-inbox-empty')`);
};
const closeInbox = async () => { await ev(`document.querySelector('.main-inbox-overlay .main-icon-btn.is-close')?.click()`); await sleep(600); };
const noticeText = () => ev(`[...document.querySelectorAll('.rora-app-notice, .rora-app-notice-line, [role="alert"]')].map((n) => n.textContent.trim()).filter(Boolean).join(' | ')`);
const toMain = async () => {
  if (!/^\/main\//.test(await ev('location.pathname'))) { await ev(`history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate'))`); await sleep(1500); }
};
const snap = () => net.map(({ method, path, query, body }) => ({ method, path, ...(Object.keys(query || {}).length ? { query } : {}), ...(body ? { body } : {}) }));

try {
  out.routeBefore = await ev('location.pathname');
  await toMain();
  out.route = await ev('location.pathname');
  out.badge = await ev(`document.querySelector('.main-mobile-inbox-btn')?.getAttribute('aria-label') || null`);

  // ── A. live: opening the inbox reads v2 and sends nothing else ─────────────────────────────────
  net.length = 0;
  const opened = await openInbox();
  await sleep(2500);
  out.cases.A_openLive = { tier: 'live', opened, rows: await rowsNow(), requests: snap(), postsOnOpen: net.filter((r) => r.method === 'POST').length };
  await closeInbox();

  // ── B. Load more from a fresh start: live answers, page size 2 ─────────────────────────────────
  listRewrite = (url) => { const u = new URL(url); if (u.searchParams.get('limit') === '50') u.searchParams.set('limit', '2'); return u.toString(); };
  await ev('location.reload()');
  await sleep(1500);
  await until(`document.querySelector('.main-mobile-inbox-btn')`, 20000);
  await toMain();
  net.length = 0;
  await openInbox(); await sleep(1800);
  const pageCounts = [(await rowsNow()).length];
  for (let i = 0; i < 6; i += 1) {
    const more = await ev(`(() => { const b = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-footer button')].find((x) => /Load more/.test(x.textContent) && !x.disabled); if (!b) return false; b.click(); return true; })()`);
    if (!more) break;
    await sleep(1500);
    pageCounts.push((await rowsNow()).length);
  }
  const listed = (await rowsNow()).map((r) => r.label);
  out.cases.B_loadMore = {
    tier: 'live answers; the list limit rewritten 50 -> 2 at the request stage (harness page size)',
    pageCounts, finalRows: listed.length, footerStillOffered: await ev(`Boolean([...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-footer button')].find((x) => /Load more/.test(x.textContent)))`),
    listGets: net.filter((r) => r.method === 'GET' && r.path.endsWith('/inbox/v2')).map((r) => r.query),
    order: listed,
  };
  listRewrite = null;
  await closeInbox();

  // ── C. harness: explicit Mark read sends exactly that item with the token ───────────────────────
  await openInbox(); await sleep(2000);
  net.length = 0; injected.length = 0; actionPlan = [okAnswer];
  const rowC = await clickFirst('Mark read');
  await sleep(400);
  const optimistic = (await rowsNow()).filter((r) => r.buttons.includes('Mark read')).length;
  await sleep(2500);
  out.cases.C_markReadHarness = {
    tier: 'harness (POST answered 200 here; the server is unchanged, so its live re-read shows the row unread again)',
    row: rowC, markReadButtonsRightAfter: optimistic, requests: snap(), injected: [...injected],
  };

  // ── D. harness: an expired token: live re-read, the inbox shown as it is, and NOTHING resent (contract r2) ──
  net.length = 0; injected.length = 0; actionPlan = [expired];
  const rowD = await clickFirst('Mark read');
  await sleep(1200);
  const noticeD = await noticeText();
  await sleep(2300);
  out.cases.D_expiredNoResend = { tier: 'harness (409 inbox_snapshot_expired injected); the re-read GET after it is live', row: rowD, notice: noticeD, actionPosts: net.filter((r) => r.method === 'POST').length, requests: snap(), injected: [...injected] };
  await sleep(4000);

  // ── E. harness: expired, and the re-read shows newer activity on that row → nothing is resent ──
  net.length = 0; injected.length = 0; actionPlan = [expired];
  listBodyPatch = (body) => {
    let done = false;
    const events = (body.events || []).map((e) => {
      if (done || e.itemKind !== 'event' || e.status !== 'unread') return e;
      done = true; return { ...e, activityId: String(Number(e.activityId) + 1000000) };
    });
    return { ...body, events };
  };
  const rowE = await clickFirst('Mark read');
  await sleep(1500);
  const noticeE = await noticeText();
  await sleep(1500);
  listBodyPatch = null;
  out.cases.E_changedNoResend = { tier: 'harness (409 injected; the live re-read answer patched: the first unread event has newer activity)', row: rowE, notice: noticeE, requests: snap(), injected: [...injected] };
  await sleep(4000);

  // ── F. harness: Dismiss and Mark all read bodies ────────────────────────────────────────────────
  net.length = 0; injected.length = 0; actionPlan = [okAnswer];
  const rowF = await clickFirst('Dismiss notification');
  await sleep(2500);
  out.cases.F_dismiss = { tier: 'harness (POST answered 200 here)', row: rowF, requests: snap(), injected: [...injected] };
  net.length = 0; injected.length = 0; actionPlan = [okAnswer];
  const clickG = await ev(`(() => { const b = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-mark-read')].find((x) => !x.disabled && x.offsetParent); if (!b) return 'no enabled Mark all read'; b.click(); return 'clicked'; })()`);
  await sleep(2500);
  out.cases.F_markAllRead = { tier: 'harness (POST answered 200 here)', click: clickG, requests: snap(), injected: [...injected] };

  // ── G. live: the conversation row's picture opens the peer's profile (no inbox action) ────────────
  net.length = 0; injected.length = 0; actionPlan = [];
  const avatarLabel = await ev(`(() => { const b = document.querySelector('.main-inbox-overlay.is-visible .main-inbox-row-avatarBtn'); if (!b) return null; b.click(); return b.getAttribute('aria-label'); })()`);
  await sleep(2500);
  out.cases.G_avatarProfile = { tier: 'live', avatarLabel, routeAfter: await ev('location.pathname'), inboxOpen: await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`), requests: snap(), injected: [...injected] };
  await toMain();

  // ── H. harness ack: a tap on the conversation row acknowledges it and opens that conversation ────
  await openInbox(); await sleep(2000);
  net.length = 0; injected.length = 0; actionPlan = [okAnswer];
  const tapped = await ev(`(() => { const r = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn')); if (!r) return null; r.click(); return r.getAttribute('aria-label'); })()`);
  await until(`document.querySelector('.main-chat-head')`, 8000);
  await sleep(1200);
  out.cases.H_tapConversation = {
    tier: 'harness for the ack POST (answered 200 here); navigation and the conversation live',
    tapped, routeAfter: await ev('location.pathname'),
    threadHeader: await ev(`document.querySelector('.main-chat-head-profile-link')?.textContent || document.querySelector('.main-chat-head')?.textContent?.slice(0, 60) || null`),
    requests: snap(), injected: [...injected],
  };
  // Leave the conversation (Back), as a user would.
  await ev(`document.querySelector('.main-messages-mobile-back')?.click()`);
  await sleep(1000);
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  actionPlan = []; listRewrite = null; listBodyPatch = null;
  try { await s.send('Fetch.disable'); } catch { /* gone */ }
  out.ended = new Date().toISOString();
  s.close();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
}
