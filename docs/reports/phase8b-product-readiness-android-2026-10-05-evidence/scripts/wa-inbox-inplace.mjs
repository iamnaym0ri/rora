// W-A step 3: with the inbox open on the A16, a new message from the iPhone must update the same conversation row in
// place (no reopening, no remount) and send no inbox POST. The open panel and the dm:2 row are tagged in the page;
// every 300 ms the watcher records whether they are still the same elements, the row's visible detail, unread
// styling and the badges' labels (exact counts), only when something changes. Inbox requests are logged by method and
// path. Stops 6 s after the Messages badge reaches the expected count, or after 7 minutes. Rora's labels only.
// Usage: node wa-inbox-inplace.mjs <out.json> <expected Messages unread>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, EXPECT] = process.argv.slice(2);
const out = { started: new Date().toISOString(), expectMessagesUnread: Number(EXPECT), timeline: [], requests: [] };
const s = await attach();
const ev = (e) => s.eval(e);
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent' || m.params.request.method === 'OPTIONS') return;
  let u; try { u = new URL(m.params.request.url); } catch { return; }
  if (/\/rora\/main\/(inbox|messages\/(unread|threads\/\d+\/read))/.test(u.pathname)) out.requests.push({ at: new Date().toISOString().slice(11, 23) + 'Z', method: m.params.request.method, path: u.pathname });
});
await s.send('Network.enable');

const FIND_ROW = `[...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].find((x) => x.querySelector('.main-inbox-row-avatarBtn[aria-label*="iamnaym0ri"]'))`;
out.tagged = JSON.parse(await ev(`(() => { const o = document.querySelector('.main-inbox-overlay.is-visible'); const r = ${FIND_ROW}; if (o) o.__waTag = 'panel'; if (r) r.__waTag = 'row'; return JSON.stringify({ panel: Boolean(o), row: Boolean(r) }); })()`));
const STATE = `JSON.stringify((() => {
  const o = document.querySelector('.main-inbox-overlay.is-visible');
  const r = ${FIND_ROW};
  return { panelOpen: Boolean(o), samePanel: Boolean(o && o.__waTag === 'panel'), rowPresent: Boolean(r), sameRow: Boolean(r && r.__waTag === 'row'),
    detail: r ? r.querySelector('.main-inbox-row-sub')?.textContent : null, unread: r ? r.classList.contains('is-unread') : null,
    rowIndex: r ? [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].indexOf(r) : null,
    inboxBadge: document.querySelector('.main-mobile-inbox-btn')?.getAttribute('aria-label') || null,
    messagesBadge: document.querySelector('[aria-label^="Messages"]')?.getAttribute('aria-label') || null };
})())`;
let last = ''; let reachedAt = 0; const t0 = Date.now();
try {
  while (Date.now() - t0 < 420000) {
    const now = await ev(STATE);
    if (now !== last) { out.timeline.push({ atMs: Date.now() - t0, at: new Date().toISOString().slice(11, 23) + 'Z', ...JSON.parse(now) }); last = now; }
    const st = JSON.parse(now);
    if (!reachedAt && new RegExp(`Messages, ${out.expectMessagesUnread} unread`).test(st.messagesBadge || '')) reachedAt = Date.now();
    if (reachedAt && Date.now() - reachedAt > 6000) break;
    await sleep(300);
  }
} catch (err) { out.error = String(err?.stack || err); }
out.reached = Boolean(reachedAt);
out.inboxPosts = out.requests.filter((r) => r.method === 'POST').length;
out.ended = new Date().toISOString();
s.close();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ reached: out.reached, inboxPosts: out.inboxPosts, tagged: out.tagged, timeline: out.timeline, requests: out.requests }, null, 1));
