// iPhone window recorder (temporary; removed by win-disarm.js). Nothing is uploaded,
// stored or sent by it. It keeps:
//  - references to files picked into a file input (capture-phase change listener), for
//    local inspection by win-media.js before the owner sends;
//  - request timings: method, path (ids shortened), status, duration, and for the send,
//    thread and action routes only ids and admission fields (no message text);
//  - every 250 ms, changes in the open conversation's last own rows: pending/failed
//    classes, the status/failed label, media elements present (no message text).
if (window.__win) return {armed: true, already: true, events: window.__win.events.length};
const iso = () => new Date().toISOString();
const short = p => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, m => m.slice(0, 8) + '…');
const W = window.__win = {events: [], picked: [], rows: new Map(), sendStarts: [], inflight: 0, origOpen: XMLHttpRequest.prototype.open, origSend: XMLHttpRequest.prototype.send, origSetHeader: XMLHttpRequest.prototype.setRequestHeader, origFetch: window.fetch, timer: null, onChange: null, me: null};
const push = e => { W.events.push(e); if (W.events.length > 600) W.events.splice(0, W.events.length - 600); };
fetch('https://api.rorasocial.com/rora/main/me', {credentials: 'include', cache: 'no-store'}).then(r => r.json()).then(j => { W.me = j?.user?.id ?? null; }).catch(() => {});
const summarize = (method, path, text) => {
  if (!text) return {};
  let j = null; try { j = JSON.parse(text); } catch { return {}; }
  if (/\/rora\/main\/messages\/send$/.test(path)) {
    const p = j?.payload || {};
    return {messageId: p.id ?? null, admission: p._moderation?.admission?.state ?? null, since: p._moderation?.admission?.since ?? null, visibleAt: p.visibleAt ?? null, code: j?.code ?? null, definite: j?.definite ?? null, attachments: Array.isArray(p.attachments) ? p.attachments.map(a => ({type: a?.type ?? null, size: a?.size ?? null})) : null};
  }
  if (/\/rora\/main\/actions\//.test(path)) return {state: j?.state ?? null, code: j?.code ?? null};
  if (method === 'GET' && /\/rora\/main\/messages\/threads\/\d+$/.test(path)) {
    const list = j?.messages || j?.payload?.messages || [];
    const own = (Array.isArray(list) ? list : []).filter(m => String(m?.senderId) === String(W.me)).slice(-4);
    return {own: own.map(m => ({id: m.id, admission: m?._moderation?.admission?.state ?? null, viewerVisibility: m?._moderation?.viewerVisibility ?? null, visibleAt: m?.visibleAt ?? null, media: Array.isArray(m?.attachments) ? m.attachments.length : 0}))};
  }
  return {};
};
const wanted = path => /\/rora\/main\/(messages\/send|actions\/|messages\/threads\/\d+$)/.test(path);
XMLHttpRequest.prototype.open = function (m, url, ...rest) { this.__w = {m: String(m).toUpperCase(), url, t0: 0}; return W.origOpen.call(this, m, url, ...rest); };
XMLHttpRequest.prototype.setRequestHeader = function (k, v) { try { if (/^idempotency-key$/i.test(String(k)) && this.__w) this.__w.op = String(v).slice(0, 8); } catch {} return W.origSetHeader.call(this, k, v); };
XMLHttpRequest.prototype.send = function (...args) {
  const x = this; const meta = x.__w || {m: '?', url: ''}; meta.t0 = performance.now(); const started = iso();
  const isSend = /\/rora\/main\/messages\/send$/.test(String(meta.url)); if (isSend) { W.inflight += 1; W.sendStarts.push(started); }
  try {
    x.addEventListener('loadend', () => {
      if (isSend) W.inflight = Math.max(0, W.inflight - 1);
      try {
        const path = new URL(meta.url, location.href).pathname;
        if (!/^\/rora\//.test(path)) return;
        push({k: 'net', t: started, m: meta.m, p: short(path), status: x.status, ms: Math.round(performance.now() - meta.t0), op: meta.op || null, ...(wanted(path) ? summarize(meta.m, path, x.responseText) : {})});
      } catch {}
    });
  } catch {}
  return W.origSend.apply(this, args);
};
window.fetch = async function (input, init = {}) {
  const url = typeof input === 'string' ? input : input?.url; const m = String(init?.method || input?.method || 'GET').toUpperCase();
  const t0 = performance.now(); const started = iso();
  const isSend = /\/rora\/main\/messages\/send$/.test(String(url)); if (isSend) { W.inflight += 1; W.sendStarts.push(started); }
  let res; try { res = await W.origFetch.apply(this, arguments); } finally { if (isSend) W.inflight = Math.max(0, W.inflight - 1); }
  try { const path = new URL(url, location.href).pathname; if (/^\/rora\//.test(path)) push({k: 'net', t: started, m, p: short(path), status: res.status, ms: Math.round(performance.now() - t0), ...(wanted(path) ? summarize(m, path, await res.clone().text()) : {})}); } catch {}
  return res;
};
W.onChange = e => { const t = e.target; if (t && t.type === 'file' && t.files && t.files.length) { W.rows.clear(); for (const f of t.files) W.picked.push({at: iso(), file: f}); push({k: 'pick', t: iso(), count: t.files.length, types: [...t.files].map(f => f.type), sizes: [...t.files].map(f => f.size)}); } };
addEventListener('change', W.onChange, true);
W.timer = setInterval(() => {
  try {
    const center = document.querySelector('.main-messages-center');
    const visible = !!center && getComputedStyle(center).display !== 'none' && center.getBoundingClientRect().height > 100;
    if (!visible) return;
    const own = [...center.querySelectorAll('article.main-chat-row.is-self')].slice(-3);
    own.forEach((row, i) => {
      const id = row.parentElement?.getAttribute('data-message-id') || `local#${own.length - i}`;
      const sig = {pending: row.classList.contains('is-pending'), failed: row.classList.contains('is-failed'),
        status: row.querySelector('.main-chat-row-status')?.textContent || null, failedLabel: row.querySelector('.main-chat-row-failed')?.textContent || null,
        img: row.querySelectorAll('img:not(.main-chat-row-avatar)').length, video: row.querySelectorAll('video').length,
        videoReady: [...row.querySelectorAll('video')].some(v => v.readyState >= 2), unavailable: /Attachment unavailable|could not play/i.test(row.textContent || '')};
      const key = JSON.stringify(sig);
      if (W.rows.get(id) !== key) { W.rows.set(id, key); push({k: 'row', t: iso(), id, ...sig}); }
    });
  } catch {}
}, 250);
return {armed: true, at: iso()};
