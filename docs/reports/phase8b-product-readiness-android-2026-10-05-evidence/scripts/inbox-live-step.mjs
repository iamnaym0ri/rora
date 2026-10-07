// W-A steps 2-6 and G (inbox v2 live, with [8B test] traffic from the iPhone, account 28 -> 30, conversation 2; for
// G, the group conversation named with --thread).
// Message text is never recorded: the row's message/preview fields are kept only when they are an [8B test] cue or
// the server's generic conversation summary; anything else is written as its length.
// Each run appends one step to <out.json>:
//   snapshot (default): READ-ONLY. GET /inbox/v2 (all) and /unread-count, /messages/unread-summary; the conversation
//     row's unreadCount / countLabel / acknowledged / activityId / sender summary; and, if the inbox is open on
//     screen, that row as shown (title, detail, unread styling). Nothing is acknowledged or read.
//   --action=open        open the inbox panel (loading never acknowledges or reads)
//   --action=mark-read   explicit "Mark read" on the dm:2 row (LIVE: moves the 30-in-thread-2 read position up to the
//                        message the snapshot saw)
//   --action=dismiss     Dismiss on the dm:2 row (LIVE: hides it without reading; new activity brings it back)
//   --action=read-all    "Mark all read" (LIVE: every item of the snapshot; the unavailable old request stays as the
//                        server presents it: unavailable, Dismiss only)
//   --action=tap         tap the dm:2 row (LIVE ack + opens the conversation, whose own read credit then applies)
//   --action=close       close the inbox panel
//   --thread=<id>        observe dm:<id> instead of dm:2 (snapshots, open and close only; its on-screen row is the one
//                        whose label carries the server's conversation title)
// Usage: node inbox-live-step.mjs <out.json> <label> [--action=...] [--thread=<id>]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, LABEL] = process.argv.slice(2);
const ACTION = (process.argv.find((a) => a.startsWith('--action=')) || '').slice(9) || null;
const THREAD = Number((process.argv.find((a) => a.startsWith('--thread=')) || '').slice(9)) || 2;
if (THREAD !== 2 && ACTION && !['open', 'close'].includes(ACTION)) {
  console.error('row actions are for thread 2 only');
  process.exit(2);
}
const ROW_ID = `dm:${THREAD}`;
const log = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { started: new Date().toISOString(), steps: [] };
const s = await attach();
const ev = (expr) => s.eval(expr);
const net = [];
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent' || m.params.request.method === 'OPTIONS') return;
  let u; try { u = new URL(m.params.request.url); } catch { return; }
  if (!/\/rora\/main\/(inbox|messages\/threads\/\d+\/read)/.test(u.pathname)) return;
  let body = null; try { const b = JSON.parse(m.params.request.postData || 'null'); body = b && { ...b, ...(b.snapshotToken ? { snapshotToken: `len ${b.snapshotToken.length}` } : {}) }; } catch { /* none */ }
  net.push({ at: new Date().toISOString().slice(11, 23) + 'Z', method: m.params.request.method, path: u.pathname, body });
});
await s.send('Network.enable');

const snapshot = async () => JSON.parse(await ev(`(async () => {
  const api = 'https://api.rorasocial.com/rora/main';
  const get = async (p) => { const r = await fetch(api + p, { credentials: 'include' }); return r.ok ? r.json() : { status: r.status }; };
  const list = await get('/inbox/v2?filter=all&limit=50');
  const conv = (list.events || []).find((e) => e.id === ${JSON.stringify(ROW_ID)}) || null;
  const safe = (t) => t == null ? t : (/\\[8B test\\]/.test(t) || /Conversation activity$/.test(t) ? t : '(text not recorded, ' + String(t).length + ' chars)');
  const title = conv?.conversation?.title || '';
  const rows = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')];
  const row = ${THREAD === 2}
    ? rows.find((r) => r.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]'))
    : (title ? rows.find((r) => (r.getAttribute('aria-label') || '').includes(title) || (r.textContent || '').includes(title)) : null);
  return JSON.stringify({
    at: new Date().toISOString(),
    thread: ${THREAD},
    counts: list.counts || null,
    unreadCountV2: await get('/inbox/v2/unread-count'),
    messagesUnread: await get('/messages/unread-summary'),
    row: conv && { unreadCount: conv.unreadCount, countLabel: conv.countLabel, status: conv.status, acknowledged: conv.acknowledged, activityId: conv.activityId,
      created_at: conv.created_at, title: title || null, senders: (conv.senderSummary?.senders || []).map((x) => x.username), senderCount: conv.senderSummary?.senderCount, message: safe(conv.message), bodyPreview: safe(conv.body_preview) },
    rowsWithId: (list.events || []).filter((e) => e.id === ${JSON.stringify(ROW_ID)}).length,
    dmCarrierRowsUngrouped: (list.events || []).filter((e) => e.itemKind === 'event' && e.event_type === 'direct_message_received').length,
    ui: row ? { primary: row.querySelector('.main-inbox-row-head p')?.textContent, detail: row.querySelector('.main-inbox-row-sub')?.textContent, unread: row.classList.contains('is-unread'), buttons: [...row.querySelectorAll('.main-inbox-row-actions button')].map((b) => b.getAttribute('aria-label') || b.textContent),
      picture: (() => { const i = row.querySelector('.main-inbox-row-avatar img'); return i ? (i.complete && i.naturalWidth > 0 ? 'loaded' : 'not loaded') : 'none (initial)'; })(),
      avatarLabel: row.querySelector('.main-inbox-row-avatarBtn')?.getAttribute('aria-label') || null } : null,
    badges: { inbox: document.querySelector('.main-mobile-inbox-btn')?.getAttribute('aria-label') || null, messages: document.querySelector('[aria-label^="Messages"]')?.getAttribute('aria-label') || null },
  });
})()`));

const openInbox = async () => {
  if (await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible'))`)) return true;
  await ev(`(() => { if (!location.pathname.startsWith('/main/')) { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); } })()`);
  await sleep(1200);
  await ev(`document.querySelector('.main-mobile-inbox-btn')?.click()`);
  for (let i = 0; i < 40 && !(await ev(`Boolean(document.querySelector('.main-inbox-overlay.is-visible .main-inbox-row'))`)); i += 1) await sleep(150);
  await sleep(800);
  return true;
};
const dmRowButton = (label) => ev(`(() => { const r = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]')); if (!r) return 'no dm:2 row'; const b = [...r.querySelectorAll('.main-inbox-row-actions button')].find((x) => (x.getAttribute('aria-label') || x.textContent) === ${JSON.stringify(label)} && !x.disabled); if (!b) return 'no button ' + ${JSON.stringify(label)}; b.click(); return 'clicked'; })()`);

const step = { label: LABEL, action: ACTION, thread: THREAD, before: await snapshot() };
try {
  if (ACTION === 'open') step.result = await openInbox();
  else if (ACTION === 'mark-read') { await openInbox(); step.result = await dmRowButton('Mark read'); }
  else if (ACTION === 'dismiss') { await openInbox(); step.result = await dmRowButton('Dismiss notification'); }
  else if (ACTION === 'read-all') { await openInbox(); step.result = await ev(`(() => { const b = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-mark-read')].find((x) => x.offsetParent); if (!b) return 'no button'; if (b.disabled) return 'disabled'; b.click(); return 'clicked'; })()`); }
  else if (ACTION === 'tap') { await openInbox(); step.result = await ev(`(() => { const r = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]')); if (!r) return 'no dm:2 row'; r.click(); return 'clicked'; })()`); }
  else if (ACTION === 'close') step.result = await ev(`(() => { const b = document.querySelector('.main-inbox-overlay .main-icon-btn.is-close'); if (!b) return 'not open'; b.click(); return 'closed'; })()`);
  if (ACTION) { await sleep(2500); step.after = await snapshot(); }
} catch (err) { step.error = String(err?.stack || err); }
step.requests = net;
log.steps.push(step);
writeFileSync(OUT, JSON.stringify(log, null, 1));
s.close();
const show = (x) => x && { counts: x.counts, row: x.row && { unread: x.row.unreadCount, label: x.row.countLabel, ack: x.row.acknowledged, senders: x.row.senders, senderCount: x.row.senderCount }, rowsWithId: x.rowsWithId, carriers: x.dmCarrierRowsUngrouped, ui: x.ui, msgs: x.messagesUnread?.direct };
console.log(JSON.stringify({ label: LABEL, action: ACTION, thread: THREAD, result: step.result, before: show(step.before), after: show(step.after), requests: net, error: step.error || null }, null, 1));
