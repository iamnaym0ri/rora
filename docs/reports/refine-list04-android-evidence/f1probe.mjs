// List 04 follow-up 1: why conditional reads preflight every time. In-page XHR A/B on one URL each, through CDP Network.
// A: If-None-Match set by script (as resourceCache.cachedGet does now). B: no script validator (the WebView cache's own).
import { connect, sleep } from './l04cdp.mjs';
const c = await connect();
await c.send('Network.enable', {});
const seen = [];
const byId = new Map();
c.on((m) => {
  const p = m.params || {};
  if (m.method === 'Network.requestWillBeSent' && /_probe=/.test(p.request?.url || '')) {
    const row = { t: Date.now(), method: p.request.method, q: (p.request.url.match(/_probe=([AB])/) || [])[1] };
    byId.set(p.requestId, row); seen.push(row);
  }
  if (m.method === 'Network.requestWillBeSentExtraInfo' && byId.has(p.requestId)) {
    const h = p.headers || {};
    byId.get(p.requestId).wireInm = Boolean(h['If-None-Match'] || h['if-none-match']);
  }
  if (m.method === 'Network.responseReceived' && byId.has(p.requestId)) byId.get(p.requestId).jsStatus = p.response.status;
  if (m.method === 'Network.responseReceivedExtraInfo' && byId.has(p.requestId)) {
    const h = p.headers || {};
    byId.get(p.requestId).wire = p.statusCode;
    const age = h['access-control-max-age'] || h['Access-Control-Max-Age'];
    if (age) byId.get(p.requestId).maxAge = age;
  }
});
const base = await c.evaluate(`(() => { const e = performance.getEntriesByType('resource').map(r => r.name).find(n => n.includes('/rora/main/')); return e ? e.slice(0, e.indexOf('/rora/main/')) : null; })()`);
console.log('api base found:', Boolean(base));
const xhr = (q, etag) => c.evaluate(`new Promise((res) => { const x = new XMLHttpRequest(); x.open('GET', ${JSON.stringify(base)} + '/rora/main/messages/threads?_probe=' + ${JSON.stringify(q)}); x.withCredentials = true;
  x.setRequestHeader('X-Requested-With', 'XMLHttpRequest'); x.setRequestHeader('X-Request-ID', crypto.randomUUID()); ${etag ? `x.setRequestHeader('If-None-Match', ${JSON.stringify(etag)});` : ''}
  x.onloadend = () => res({ status: x.status, etag: x.getResponseHeader('ETag') ? 'yes' : 'no', bytes: (x.responseText || '').length }); x.send(); })`, { awaitPromise: true });
const tag = Date.now().toString(36);
const out = {};
out.B1 = await xhr('B' + tag); await sleep(3000);
const etag = await c.evaluate(`new Promise((res) => { const x = new XMLHttpRequest(); x.open('GET', ${JSON.stringify(base)} + '/rora/main/messages/threads?_probe=C${tag}'); x.withCredentials = true; x.onloadend = () => res(x.getResponseHeader('ETag')); x.send(); })`, { awaitPromise: true });
await sleep(1000);
out.A1 = await xhr('A' + tag, etag); await sleep(3000); out.A2 = await xhr('A' + tag, etag); await sleep(3000); out.A3 = await xhr('A' + tag, etag); await sleep(3000);
out.B2 = await xhr('B' + tag); await sleep(3000); out.B3 = await xhr('B' + tag); await sleep(2000);
console.log(JSON.stringify(out));
const t0 = seen[0]?.t || 0;
for (const r of seen) if (r.q) console.log(JSON.stringify({ ...r, t: Math.round((r.t - t0) / 100) / 10 }));
c.close();
