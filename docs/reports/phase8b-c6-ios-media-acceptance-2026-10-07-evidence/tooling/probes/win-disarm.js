// Removes the recorder: restores XHR/fetch, the change listener and the sampler; drops file references.
const W = window.__win; if (!W) return {disarmed: false, reason: 'not armed'};
XMLHttpRequest.prototype.open = W.origOpen; XMLHttpRequest.prototype.send = W.origSend; if (W.origSetHeader) XMLHttpRequest.prototype.setRequestHeader = W.origSetHeader; window.fetch = W.origFetch;
removeEventListener('change', W.onChange, true); clearInterval(W.timer);
const n = W.events.length; W.picked.length = 0; delete window.__win;
return {disarmed: true, eventsSeen: n, restored: XMLHttpRequest.prototype.open === W.origOpen && window.fetch === W.origFetch};
