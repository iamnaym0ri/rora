// Temporary passive diagnostic (removed by net-monitor-stop.js): records XHR/fetch requests that fail, time out,
// abort, return >=500 or take >5 s, plus when a "Can't reach Rora" dialog appears. It only adds listeners; every
// request is sent unchanged by the original open/send/fetch.
if (window.__ownerFixesNet) return { already: true };
const log = [], dialogs = [], counts = { xhr: 0, fetch: 0 };
const api = u => String(u || '').replace(/^https:\/\/api\.rorasocial\.com/, '').slice(0, 140);
const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send, F = window.fetch;
XMLHttpRequest.prototype.open = function (m, u, ...rest) { try { this.__ofReq = { m: String(m), u: api(u) }; } catch {} return XO.call(this, m, u, ...rest); };
XMLHttpRequest.prototype.send = function (...args) {
  try { counts.xhr++; const x = this, rec = { kind: 'xhr', method: x.__ofReq?.m, url: x.__ofReq?.u, startUtc: new Date().toISOString(), timeoutMs: x.timeout }; const s = performance.now();
    const fin = how => { if (rec.endUtc) return; rec.endUtc = new Date().toISOString(); rec.ms = Math.round(performance.now() - s); rec.how = how; rec.status = x.status;
      if (how !== 'load' || x.status === 0 || x.status >= 500 || rec.ms > 5000) log.push(rec); };
    for (const k of ['load', 'timeout', 'abort', 'error']) x.addEventListener(k, () => fin(k)); } catch {}
  return XS.apply(this, args); };
window.fetch = function (input, init) { const p = F.apply(this, arguments);
  try { counts.fetch++; const rec = { kind: 'fetch', method: String(init?.method || input?.method || 'GET'), url: api(input?.url || input), startUtc: new Date().toISOString() }; const s = performance.now();
    p.then(r => { rec.ms = Math.round(performance.now() - s); rec.status = r.status; if (r.status >= 500 || rec.ms > 5000) log.push({ ...rec, how: 'load', endUtc: new Date().toISOString() }); },
           e => { rec.ms = Math.round(performance.now() - s); log.push({ ...rec, how: String(e?.name || e), endUtc: new Date().toISOString() }); }); } catch {}
  return p; };
const obs = new MutationObserver(() => { const d = document.querySelector('.rora-service-dialog'); if (d && !d.__ofSeen) { d.__ofSeen = true;
  dialogs.push({ atUtc: new Date().toISOString(), path: location.pathname, text: d.innerText.trim().replace(/\s+/g, ' ').slice(0, 140), recentFailures: log.slice(-6) }); } });
obs.observe(document.body, { childList: true, subtree: true });
window.__ownerFixesNet = { log, dialogs, counts, since: new Date().toISOString(),
  stop: () => { XMLHttpRequest.prototype.open = XO; XMLHttpRequest.prototype.send = XS; window.fetch = F; obs.disconnect(); } };
return { installed: true, since: window.__ownerFixesNet.since };
