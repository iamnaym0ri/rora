// 2.2.19x: the verse.stats topics the Joined feed subscribes and the server confirms. Background Rora (HOME) and bring
// it back (am start of the running task): the stream reopens with the desired topics on its URL; its `subscribed`
// frame names what was refused; any later sync POST and its answer are logged too.
// usage: node x19topics.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';
const out = process.argv[2] || 'x19topics.json';
const c = await connect();
await c.send('Network.enable', {});
const rows = [];
const ids = new Map();
const stats = (list) => (Array.isArray(list) ? list : []).map(String).filter((t) => t.startsWith('verse.stats:'));
c.on(async (m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent') {
    let u; try { u = new URL(p.request.url); } catch { return; }
    if (u.pathname === '/rora/realtime/v1/stream') { ids.set(p.requestId, 'stream'); const topics = (u.searchParams.get('topics') || '').split(',').filter(Boolean); rows.push({ t: Date.now(), kind: 'stream-open', all: topics.length, stats: stats(topics) }); }
    if (u.pathname === '/rora/realtime/v1/subscriptions' && p.request.method === 'POST') { ids.set(p.requestId, 'sub'); let topics = []; try { topics = JSON.parse(p.request.postData || '{}').topics || []; } catch { /* */ } rows.push({ t: Date.now(), kind: 'subscribe-sent', all: topics.length, stats: stats(topics) }); }
  } else if (m.method === 'Network.loadingFinished' && ids.get(p.requestId) === 'sub') {
    try { const b = await c.send('Network.getResponseBody', { requestId: p.requestId }); const d = JSON.parse(b?.result?.body || '{}'); rows.push({ t: Date.now(), kind: 'subscribe-answer', accepted: stats(d.topics), refused: (d.refused || []).map((e) => ({ topic: e.topic, code: e.code })).filter((e) => String(e.topic).startsWith('verse.stats:')) }); } catch { /* */ }
  } else if (m.method === 'Network.eventSourceMessageReceived' && p.eventName !== 'hb') {
    let f = {}; try { f = JSON.parse(p.data || '{}'); } catch { /* */ }
    if (p.eventName === 'subscribed' || p.eventName === 'ready') rows.push({ t: Date.now(), kind: `sse-${p.eventName}`, accepted: stats(f.topics), refused: (f.refused || []).map((e) => ({ topic: e.topic, code: e.code })) });
    else if (String(f.topic || '').startsWith('verse.stats:')) rows.push({ t: Date.now(), kind: 'sse-stats', topic: f.topic, event: f.event });
  }
});
const vis = () => c.evaluate('document.visibilityState');
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
await sleep(4000);
const hidden = await vis();
adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity');
await sleep(9000);
const state = JSON.parse(await c.evaluate(`JSON.stringify({ vis: document.visibilityState, path: location.pathname, first: (() => { const n = document.querySelector('[data-count-post-id]'); return n ? Math.round(n.getBoundingClientRect().top) : null; })(), verseCards: [...new Set([...document.querySelectorAll('[data-count-verse-id]')].filter(n => { const r = n.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).map(n => n.dataset.countVerseId))] })`));
const result = { hidden, state, rows };
writeFileSync(out, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
c.close();
process.exit(0);
