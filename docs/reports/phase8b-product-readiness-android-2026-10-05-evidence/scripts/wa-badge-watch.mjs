// W-A step 6 (read elsewhere): the A16 never opens the conversation; its badges (the app's own state, kept current
// by realtime and its own refreshes) are recorded every 500 ms, only when they change, with the inbox/messages
// requests the app makes by itself. No request is added, nothing is acknowledged or read. Stops 8 s after the
// Messages badge has reached <peak> and come back to no count, or after 12 minutes.
// Usage: node wa-badge-watch.mjs <out.json> <peak Messages unread>
import { writeFileSync } from 'node:fs';
import { attach, sleep } from './cdp.mjs';

const [OUT, PEAK] = process.argv.slice(2);
const out = { started: new Date().toISOString(), peak: Number(PEAK), timeline: [], requests: [] };
const s = await attach();
const ev = (e) => s.eval(e);
s.on((m) => {
  if (m.method !== 'Network.requestWillBeSent' || m.params.request.method === 'OPTIONS') return;
  let u; try { u = new URL(m.params.request.url); } catch { return; }
  if (/\/rora\/main\/(inbox|messages\/(unread|threads))/.test(u.pathname)) out.requests.push({ at: new Date().toISOString().slice(11, 23) + 'Z', method: m.params.request.method, path: u.pathname });
});
await s.send('Network.enable');
const STATE = `JSON.stringify({ route: location.pathname, inboxOpen: Boolean(document.querySelector('.main-inbox-overlay.is-visible')),
  threadOnScreen: (() => { const c = document.querySelector('.main-messages-center'); const b = c ? c.getBoundingClientRect() : null; return Boolean(b && b.width > 0 && b.height > 0); })(),
  inboxBadge: document.querySelector('.main-mobile-inbox-btn')?.getAttribute('aria-label') || null,
  messagesBadge: document.querySelector('[aria-label^="Messages"]')?.getAttribute('aria-label') || null })`;
let last = ''; let peaked = false; let clearedAt = 0; const t0 = Date.now();
try {
  while (Date.now() - t0 < 720000) {
    const now = await ev(STATE);
    if (now !== last) { out.timeline.push({ atMs: Date.now() - t0, at: new Date().toISOString().slice(11, 23) + 'Z', ...JSON.parse(now) }); last = now; }
    const st = JSON.parse(now);
    const n = Number((/Messages, (\d+) unread/.exec(st.messagesBadge || '') || [])[1] || 0);
    if (n >= out.peak) peaked = true;
    if (peaked && n === 0 && !clearedAt) clearedAt = Date.now();
    if (clearedAt && Date.now() - clearedAt > 8000) break;
    await sleep(500);
  }
} catch (err) { out.error = String(err?.stack || err); }
out.peaked = peaked; out.cleared = Boolean(clearedAt);
out.posts = out.requests.filter((r) => r.method === 'POST');
out.ended = new Date().toISOString();
s.close();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ peaked: out.peaked, cleared: out.cleared, posts: out.posts, timeline: out.timeline }, null, 1));
