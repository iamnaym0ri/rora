// 2.2.19y A16 timed live-count window (#2642). One CDP session, attached from placement through the window.
//  - Until T_QUIET (10:18:30Z): every 1 s writes <out>.status.json (cards on screen: post, verse, rect; Rora in front;
//    path; open dialogs) so placement can be done by adb swipes from another shell. No touches from this script.
//  - T_QUIET-T_END (10:18:30Z-10:24:30Z): DOM poll every 250 ms of every card with data-count-post-id (post id,
//    verse id, top, count labels/numbers); network the whole time: count reads (post ids), subscription syncs and
//    answers (verse.stats topics accepted/refused), stream opens (topics on the URL), SSE frames (verse.stats: topic,
//    post id, counts; never message content); the realtime client's debug log.
// usage: node y19window.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';

const out = process.argv[2] || 'y19window.json';
const at = (iso) => Date.parse(iso);
const T_QUIET = at(process.env.Y19_QUIET || '2026-11-23T10:18:30Z'), T_END = at(process.env.Y19_END || '2026-11-23T10:24:30Z');
const EVENTS = [['star 5274 by 28', '10:20:00'], ['undo 5274', '10:21:00'], ['30 stars 55', '10:22:00'], ['undo 55', '10:23:00']]
  .map(([what, hms]) => ({ what, t: at(`2026-11-23T${hms}Z`) }));
const iso = (ms) => new Date(ms).toISOString();
const log = (...a) => console.log(iso(Date.now()).slice(11, 23), ...a);
const c = await connect();
await c.send('Network.enable', {});
const attachedAt = Date.now();

const net = [];
const reqs = new Map();
const route = (url) => { try { const u = new URL(url); return /rorasocial\.com$/.test(u.hostname) ? u.pathname.replace(/\/\d+(?=\/|$)/g, '/#') : null; } catch { return null; } };
const statsTopics = (list) => (Array.isArray(list) ? list : []).map(String).filter((t) => t.startsWith('verse.stats:'));
c.on(async (m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    const r = route(p.request.url);
    if (!r) return;
    reqs.set(p.requestId, { r, method: p.request.method });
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
      net.push({ t: Date.now(), kind: 'subscribe-answer', id: p.requestId, accepted: statsTopics(data.topics), refused: (data.refused || []).filter((e) => String(e.topic).startsWith('verse.stats:')).map((e) => ({ topic: e.topic, code: e.code })) });
    } catch { /* body gone */ }
  } else if (m.method === 'Network.eventSourceMessageReceived') {
    let frame = {};
    try { frame = JSON.parse(p.data || '{}'); } catch { /* not JSON */ }
    const row = { t: Date.now(), kind: 'sse', name: p.eventName, topic: frame.topic || null, event: frame.event || null };
    if (String(frame.topic || '').startsWith('verse.stats:')) { row.verseId = frame.data?.verseId ?? null; row.postId = frame.data?.postId ?? null; row.surface = frame.data?.surface ?? null; row.counts = frame.data?.counts ?? null; }
    if (p.eventName === 'subscribed' || p.eventName === 'ready') { row.accepted = statsTopics(frame.topics); row.refused = (frame.refused || []).map((e) => ({ topic: e.topic, code: e.code })); }
    if (p.eventName !== 'hb') net.push(row);
  }
});

const front = () => (adb('shell', 'dumpsys', 'window').split('\n').find((l) => l.includes('mCurrentFocus')) || '').includes('com.rorasocial.app');
const SNAP = `(() => {
  const cards = [...document.querySelectorAll('[data-count-post-id]')].map((n) => {
    const r = n.getBoundingClientRect();
    const labels = [...n.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((l) => /\\d/.test(l) && /like|star|comment|share|view|save/i.test(l));
    const nums = [...n.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter((s) => /^[\\d.,]+[KkMm]?$/.test(s));
    return { post: n.dataset.countPostId, verse: n.dataset.countVerseId || null, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), labels, nums };
  });
  const dbg = (window.__roraRealtimeGatewayDebug || []).slice(-40).map((e) => ({ at: e.at, event: e.event, topic: e.topic || null, count: e.count, refused: e.refused, reason: e.reason }));
  return JSON.stringify({ path: location.pathname, h: innerHeight, w: innerWidth, dialogs: document.querySelectorAll('[role=dialog]').length, cards, dbg,
    entry: [...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()) });
})()`;
const onScreen = (card, h) => card.bottom > 0 && card.top < h - 48 && card.right > 0 && card.left < 384;
const dbgSeen = new Set();
const debug = [];
const takeDbg = (snap) => { for (const e of snap.dbg || []) { const k = `${e.at}|${e.event}|${e.topic}`; if (!dbgSeen.has(k)) { dbgSeen.add(k); debug.push(e); } } };

// ─── placement: status file every second ─────────────────────────────────────────────────────────────────────────
log('ATTACHED');
while (Date.now() < T_QUIET - 1000) {
  try {
    const snap = JSON.parse(await c.evaluate(SNAP));
    takeDbg(snap);
    const shown = snap.cards.filter((card) => onScreen(card, snap.h)).map(({ post, verse, top, bottom, left, right }) => ({ post, verse, top, bottom, left, right }));
    const p5274 = snap.cards.find((card) => card.post === '5274') || null;
    writeFileSync(`${out}.status.json`, JSON.stringify({ t: iso(Date.now()), front: front(), path: snap.path, dialogs: snap.dialogs, entry: snap.entry,
      p5274: p5274 && { top: p5274.top, bottom: p5274.bottom, left: p5274.left, verse: p5274.verse, labels: p5274.labels, nums: p5274.nums },
      shown, inDom: snap.cards.length, verses: [...new Set(snap.cards.map((card) => card.verse))],
      stats: net.filter((n) => n.kind !== 'api' && n.kind !== 'count-read' && !(n.kind === 'sse' && !n.topic?.startsWith('verse.stats:') && !['subscribed', 'ready'].includes(n.name))).slice(-12) }, null, 1));
  } catch (error) { log('status error', String(error).slice(0, 120)); }
  await sleep(1000);
}
while (Date.now() < T_QUIET) await sleep(Math.min(100, T_QUIET - Date.now()));

// ─── the window: 250 ms poll, no touches ─────────────────────────────────────────────────────────────────────────
log('QUIET: polling');
const changes = [];
let last = new Map(), lastPath = null, polls = 0, first = null;
const frontChecks = [];
for (let tick = T_QUIET; Date.now() < T_END; tick += 250) {
  if (Date.now() < tick) await sleep(tick - Date.now());
  let snap;
  try { snap = JSON.parse(await c.evaluate(SNAP)); } catch { continue; }
  const now = Date.now();
  polls += 1;
  takeDbg(snap);
  if (!first) first = { t: now, path: snap.path, entry: snap.entry, cards: snap.cards.filter((card) => onScreen(card, snap.h)).map(({ post, verse, top, labels, nums }) => ({ post, verse, top, labels, nums })) };
  for (const card of snap.cards) {
    const key = `${card.post}|${card.verse}`;
    const value = JSON.stringify([card.labels, card.nums]);
    const prev = last.get(key);
    if (prev === undefined) last.set(key, value);
    else if (prev !== value) { changes.push({ t: now, post: card.post, verse: card.verse, top: card.top, from: JSON.parse(prev), to: JSON.parse(value) }); last.set(key, value); }
  }
  if (snap.path !== lastPath) { changes.push({ t: now, kind: 'path', path: snap.path }); lastPath = snap.path; }
  if (polls % 120 === 0) { frontChecks.push({ t: now, front: front() }); writeFileSync(out, JSON.stringify({ partial: true, polls, changes, net }, null, 1)); }
}
frontChecks.push({ t: Date.now(), front: front() });
log('DONE polls', polls);

// ─── summary ─────────────────────────────────────────────────────────────────────────────────────────────────────
const frames = net.filter((n) => n.kind === 'sse' && String(n.topic).startsWith('verse.stats:') && n.t >= T_QUIET);
const reads = net.filter((n) => n.kind === 'count-read');
const events = EVENTS.map((e) => {
  const next = EVENTS.find((x) => x.t > e.t)?.t ?? T_END;
  const fs = frames.filter((f) => f.t >= e.t - 2000 && f.t < next).map((f) => ({ at: iso(f.t), afterMs: f.t - e.t, topic: f.topic, verseId: f.verseId, postId: f.postId, counts: f.counts }));
  const cardChanges = changes.filter((ch) => ch.post && ch.t >= e.t - 2000 && ch.t < next).map((ch) => ({
    at: iso(ch.t), afterMs: ch.t - e.t, post: ch.post, verse: ch.verse, top: ch.top, from: ch.from, to: ch.to,
    readsWithin2sBefore: reads.filter((r) => r.t <= ch.t && r.t >= ch.t - 2000).map((r) => ({ at: iso(r.t), postIds: r.postIds })),
  }));
  return { ...e, at: iso(e.t), frames: fs, cardChanges };
});
const result = { window: { quiet: iso(T_QUIET), end: iso(T_END), attached: iso(attachedAt) }, polls, first, frontChecks, events,
  topics: net.filter((n) => ['subscribe-sent', 'subscribe-answer', 'stream-open'].includes(n.kind) || (n.kind === 'sse' && ['subscribed', 'ready'].includes(n.name))).map((n) => ({ ...n, at: iso(n.t) })),
  countReads: reads.filter((r) => r.t >= T_QUIET).map((r) => ({ at: iso(r.t), postIds: r.postIds })),
  allStatsFrames: frames.map((f) => ({ at: iso(f.t), topic: f.topic, verseId: f.verseId, postId: f.postId, counts: f.counts })),
  changes: changes.map((ch) => ({ ...ch, at: iso(ch.t) })), api: net.filter((n) => n.kind === 'api' && n.t >= T_QUIET).map((n) => ({ at: iso(n.t), method: n.method, route: n.route })),
  debug: debug.filter((d) => d.at >= attachedAt - 120_000) };
writeFileSync(out, JSON.stringify(result, null, 1));
for (const e of events) console.log(e.at.slice(11, 19), e.what, 'frames', JSON.stringify(e.frames.map((f) => [f.afterMs, f.topic, f.postId])), 'cards', JSON.stringify(e.cardChanges.map((ch) => [ch.afterMs, ch.post, ch.to, ch.readsWithin2sBefore.length])));
console.log('count reads', result.countReads.map((r) => `${r.at.slice(11, 23)}[${r.postIds}]`).join(' '));
console.log('stats frames', result.allStatsFrames.map((f) => `${f.at.slice(11, 23)} ${f.topic} ${f.postId}`).join(' | '));
c.close();
process.exit(0);
