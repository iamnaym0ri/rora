// 2.2.19x A16 timed live-count window (#2624). One CDP session, no touches except one pull-to-refresh at 07:57:00Z.
//  - 07:57:00Z: on the Joined feed at the top, pull to refresh once (adb swipe, Rora in front checked).
//  - 07:58:00Z-08:06:00Z: DOM poll every 250 ms of every card with data-count-verse-id (post id, its count labels),
//    the inbox badge, the app's realtime debug log; network: count reads, subscription syncs (verse.stats topics
//    sent/accepted/refused), SSE frames (topic + event + post id + counts only; never message content).
// usage: node x19window.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';

const out = process.argv[2] || 'x19window.json';
const at = (iso) => Date.parse(iso);
const T_PULL = at('2026-11-23T07:57:00Z'), T_START = at('2026-11-23T07:58:00Z'), T_END = at('2026-11-23T08:06:00Z');
const iso = (ms) => new Date(ms).toISOString();
const log = (...a) => console.log(iso(Date.now()).slice(11, 23), ...a);
const c = await connect();
await c.send('Network.enable', {});

const net = [];           // { t, kind, ... }
const reqs = new Map();
const route = (url) => { try { const u = new URL(url); return /rorasocial\.com$/.test(u.hostname) ? u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') : null; } catch { return null; } };
const statsTopics = (list) => (Array.isArray(list) ? list : []).map(String).filter((t) => t.startsWith('verse.stats:'));
c.on(async (m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    const r = route(p.request.url);
    if (!r) return;
    reqs.set(p.requestId, { r, method: p.request.method, url: p.request.url });
    const now = Date.now();
    if (r === '/rora/main/content/counts') net.push({ t: now, kind: 'count-read', postIds: new URL(p.request.url).searchParams.get('postIds') });
    else if (r === '/rora/realtime/v1/subscriptions' && p.request.method === 'POST') {
      let topics = [];
      try { topics = JSON.parse(p.request.postData || '{}').topics || []; } catch { /* none */ }
      net.push({ t: now, kind: 'subscribe-sent', id: p.requestId, statsTopics: statsTopics(topics), allTopics: topics.length });
    } else if (r === '/rora/realtime/v1/stream') {
      const topics = (new URL(p.request.url).searchParams.get('topics') || '').split(',').filter(Boolean);
      net.push({ t: now, kind: 'stream-open', statsTopics: statsTopics(topics), allTopics: topics.length });
    } else if (p.request.method !== 'OPTIONS') net.push({ t: now, kind: 'api', method: p.request.method, route: r });
  } else if (m.method === 'Network.loadingFinished' && reqs.get(p.requestId)?.r === '/rora/realtime/v1/subscriptions') {
    try {
      const body = await c.send('Network.getResponseBody', { requestId: p.requestId });
      const data = JSON.parse(body?.result?.body || '{}');
      net.push({ t: Date.now(), kind: 'subscribe-answer', id: p.requestId, accepted: statsTopics(data.topics), refused: (data.refused || []).filter((e) => String(e.topic).startsWith('verse.stats:')) });
    } catch { /* body gone */ }
  } else if (m.method === 'Network.eventSourceMessageReceived') {
    let frame = {};
    try { frame = JSON.parse(p.data || '{}'); } catch { /* not JSON */ }
    const row = { t: Date.now(), kind: 'sse', name: p.eventName, topic: frame.topic || null, event: frame.event || null };
    if (String(frame.topic || '').startsWith('verse.stats:')) { row.postId = frame.data?.postId ?? null; row.surface = frame.data?.surface ?? null; row.counts = frame.data?.counts ?? null; }
    if (p.eventName === 'subscribed') { row.accepted = statsTopics(frame.topics); row.refused = (frame.refused || []).length; }
    if (p.eventName !== 'hb') net.push(row);
  }
});

const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');

// ─── 07:57:00Z pull to refresh once ──────────────────────────────────────────────────────────────────────────────
const state = async () => JSON.parse(await c.evaluate(`JSON.stringify({ path: location.pathname, y: Math.round((document.querySelector('.main-feed-scroll, .main-feed-list') || document.scrollingElement)?.scrollTop || 0), sy: Math.round(window.scrollY), dialogs: document.querySelectorAll('[role=dialog]').length, entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()) })`));
log('READY', JSON.stringify(await state()));
while (Date.now() < T_PULL) await sleep(Math.min(500, T_PULL - Date.now()));
const pre = await state();
const pulled = { at: null, skipped: null, pre };
if (!front()) pulled.skipped = 'Rora not in front';
else if (pre.path !== '/main/feed') pulled.skipped = `not on the feed (${pre.path})`;
else {
  pulled.at = Date.now();
  adb('shell', 'input', 'swipe', '540', '700', '540', '1700', '900');
}
log('PULL', JSON.stringify(pulled));

// ─── 07:58:00Z-08:06:00Z poll ────────────────────────────────────────────────────────────────────────────────────
const SNAP = `(() => {
  const cards = [...document.querySelectorAll('[data-count-verse-id]')].map((n) => {
    const r = n.getBoundingClientRect();
    const labels = [...n.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((l) => /\\d/.test(l) && /like|star|comment|share|view|save/i.test(l));
    const nums = [...n.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter((s) => /^[\\d.,]+[KkMm]?$/.test(s));
    return { post: n.dataset.countPostId || null, verse: n.dataset.countVerseId, top: Math.round(r.top), labels, nums };
  });
  const badges = [...document.querySelectorAll('button[aria-label]')].filter((b) => /inbox|messages|mail/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().top < 140).map((b) => ({ label: b.getAttribute('aria-label'), text: (b.textContent || '').trim() }));
  const dbg = (window.__roraRealtimeGatewayDebug || []).slice(-30).map((e) => ({ at: e.at, event: e.event, topic: e.topic || null, count: e.count, refused: e.refused }));
  return JSON.stringify({ path: location.pathname, cards, badges, dbg });
})()`;
while (Date.now() < T_START) await sleep(Math.min(250, T_START - Date.now()));
log('POLLING');
const changes = [];
const dbgSeen = new Set();
const debug = [];
let last = new Map(), lastBadges = null, lastPath = null, polls = 0, frontChecks = [];
let first = null;
for (let tick = T_START; Date.now() < T_END; tick += 250) {
  if (Date.now() < tick) await sleep(tick - Date.now());
  let snap;
  try { snap = JSON.parse(await c.evaluate(SNAP)); } catch { continue; }
  const now = Date.now();
  polls += 1;
  if (!first) first = { t: now, ...snap, dbg: undefined };
  for (const card of snap.cards) {
    const key = `${card.post}|${card.verse}`;
    const value = JSON.stringify([card.labels, card.nums]);
    const prev = last.get(key);
    if (prev === undefined) last.set(key, value);
    else if (prev !== value) { changes.push({ t: now, post: card.post, verse: card.verse, top: card.top, from: JSON.parse(prev), to: JSON.parse(value) }); last.set(key, value); }
  }
  const badges = JSON.stringify(snap.badges);
  if (badges !== lastBadges) { changes.push({ t: now, kind: 'badge', badges: snap.badges }); lastBadges = badges; }
  if (snap.path !== lastPath) { changes.push({ t: now, kind: 'path', path: snap.path }); lastPath = snap.path; }
  for (const e of snap.dbg) { const k = `${e.at}|${e.event}|${e.topic}`; if (!dbgSeen.has(k)) { dbgSeen.add(k); debug.push(e); } }
  if (polls % 120 === 0) { frontChecks.push({ t: now, front: front() }); writeFileSync(out, JSON.stringify({ partial: true, polls, changes, net }, null, 1)); }
}
log('DONE polls', polls);
const result = { window: { pull: T_PULL, start: T_START, end: T_END }, pulled, polls, first, changes, net: net.filter((n) => n.t >= T_PULL - 60_000),
  debug: debug.filter((d) => d.at >= T_PULL - 60_000), frontChecks, finalCards: [...last.entries()].map(([k, v]) => ({ k, v: JSON.parse(v) })) };
writeFileSync(out, JSON.stringify(result, null, 1));
for (const ch of changes) console.log(iso(ch.t), JSON.stringify(ch).slice(0, 300));
console.log('count reads', net.filter((n) => n.kind === 'count-read').map((n) => iso(n.t).slice(11, 23)).join(' '));
console.log('stats frames', net.filter((n) => n.kind === 'sse' && String(n.topic).startsWith('verse.stats:')).map((n) => `${iso(n.t).slice(11, 23)} ${n.topic} ${n.postId}`).join(' | '));
c.close();
process.exit(0);
