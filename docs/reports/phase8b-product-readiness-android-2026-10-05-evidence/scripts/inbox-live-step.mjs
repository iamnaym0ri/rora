// W-A step 6 (inbox v2 live, with [8B test] traffic from the iPhone, account 28 -> 30, conversation 2).
// Each run appends one step to <out.json>:
//   snapshot (default): READ-ONLY. GET /inbox/v2 (all) and /unread-count, /messages/unread-summary; the dm:2 row's
//     unreadCount / countLabel / acknowledged / activityId / sender summary; and, if the inbox is open on screen,
//     the dm:2 row as shown (title, detail, unread styling). Nothing is acknowledged or read.
//   --action=open        open the inbox panel (loading never acknowledges or reads)
//   --action=mark-read   explicit "Mark read" on the dm:2 row (LIVE: moves the 30-in-thread-2 read position up to the
//                        message the snapshot saw)
//   --action=dismiss     Dismiss on the dm:2 row (LIVE: hides it without reading; new activity brings it back)
//   --action=read-all    "Mark all read" (LIVE: every item of the snapshot; requests stay actionable)
//   --action=tap         tap the dm:2 row (LIVE ack + opens the conversation, whose own read credit then applies)
//   --action=close       close the inbox panel
// Usage: node inbox-live-step.mjs <out.json> <label> [--action=...]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, LABEL] = process.argv.slice(2);
const ACTION = (process.argv.find((a) => a.startsWith('--action=')) || '').slice(9) || null;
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
  const dm = (list.events || []).find((e) => e.id === 'dm:2') || null;
  const row = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((r) => r.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]'));
  return JSON.stringify({
    at: new Date().toISOString(),
    counts: list.counts || null,
    unreadCountV2: await get('/inbox/v2/unread-count'),
    messagesUnread: await get('/messages/unread-summary'),
    dm2: dm && { unreadCount: dm.unreadCount, countLabel: dm.countLabel, status: dm.status, acknowledged: dm.acknowledged, activityId: dm.activityId,
      created_at: dm.created_at, title: dm.conversation?.title, senders: (dm.senderSummary?.senders || []).map((x) => x.username), senderCount: dm.senderSummary?.senderCount, message: dm.message, bodyPreview: dm.body_preview },
    dm2Rows: (list.events || []).filter((e) => e.id === 'dm:2').length,
    dmCarrierRowsUngrouped: (list.events || []).filter((e) => e.itemKind === 'event' && e.event_type === 'direct_message_received').length,
    ui: row ? { primary: row.querySelector('.main-inbox-row-head p')?.textContent, detail: row.querySelector('.main-inbox-row-sub')?.textContent, unread: row.classList.contains('is-unread'), buttons: [...row.querySelectorAll('.main-inbox-row-actions button')].map((b) => b.getAttribute('aria-label') || b.textContent) } : null,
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

const step = { label: LABEL, action: ACTION, before: await snapshot() };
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
const show = (x) => x && { counts: x.counts, dm2: x.dm2 && { unread: x.dm2.unreadCount, label: x.dm2.countLabel, ack: x.dm2.acknowledged, senders: x.dm2.senders }, dm2Rows: x.dm2Rows, carriers: x.dmCarrierRowsUngrouped, ui: x.ui, msgs: x.messagesUnread?.direct };
console.log(JSON.stringify({ label: LABEL, action: ACTION, result: step.result, before: show(step.before), after: show(step.after), requests: net, error: step.error || null }, null, 1));
