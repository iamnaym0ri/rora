// Read-only composer check in group 209 (0 unread). Navigation only through the
// app's own buttons (no pushState). Records request methods/paths caused by the
// probe through a temporary XHR/fetch wrapper that is removed before returning.
// Prints no message text.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = fn(); if (v) return v; await sleep(150); } return null; };
const calls = [];
const origOpen = XMLHttpRequest.prototype.open, origFetch = window.fetch;
XMLHttpRequest.prototype.open = function (method, url, ...rest) { try { calls.push({m: String(method).toUpperCase(), p: new URL(url, location.href).pathname.replace(/[0-9a-f-]{36}/gi, '<uuid>')}); } catch {} return origOpen.call(this, method, url, ...rest); };
window.fetch = function (input, init = {}) { try { const u = typeof input === 'string' ? input : input.url; calls.push({m: String(init.method || (input && input.method) || 'GET').toUpperCase(), p: new URL(u, location.href).pathname.replace(/[0-9a-f-]{36}/gi, '<uuid>')}); } catch {} return origFetch.apply(this, arguments); };
const out = {at: new Date().toISOString(), steps: []};
const step = (name, extra = {}) => out.steps.push({name, path: location.pathname, idx: history.state ? history.state.idx : null, ...extra});
try {
  step('start');
  const dock = [...document.querySelectorAll('.main-dock-btn')].find(b => /^Messages/.test(b.getAttribute('aria-label') || ''));
  if (!dock) throw new Error('no Messages dock button');
  dock.click();
  const row = await until(() => [...document.querySelectorAll('button,[role=button],a,[data-thread-id]')].find(e => /\[8B test\] WA1 G/.test(e.textContent || e.getAttribute('aria-label') || '') && e.getBoundingClientRect().height > 30));
  const statusWords = ['Not confirmed', 'Not sent', 'Sending', 'Checking media', 'Awaiting review', 'Not delivered', 'Pick the same file'];
  const listText = (document.querySelector('.main-messages-list, .main-messages-sidebar, .main-messages-left') || document.body).innerText || '';
  step('messagesList', {found209: !!row, listStatusWords: statusWords.filter(w => listText.includes(w))});
  if (!row) throw new Error('row for group 209 not found');
  row.click();
  const composer = await until(() => document.querySelector('textarea[aria-label="Message"], [aria-label="Message"]'), 8000);
  await sleep(1500);
  const input = document.querySelector('input.main-chat-attach-input');
  const attach = document.querySelector('button.main-chat-attach-btn[aria-label="Attach image or file"]');
  const center = document.querySelector('.main-messages-center') || document.body;
  const ctext = center.innerText || '';
  step('conversation209', {
    composer: !!composer, composerDisabled: composer ? !!composer.disabled : null,
    attachButton: attach ? {disabled: !!attach.disabled, title: attach.getAttribute('title')} : null,
    accept: input ? input.getAttribute('accept') : null, multiple: input ? input.multiple : null,
    rows: center.querySelectorAll('[data-message-id]').length,
    statusWordsInThread: statusWords.filter(w => ctext.includes(w)),
    removeFromPhone: ctext.includes('Remove from this phone'),
  });
  const back = [...document.querySelectorAll('button,a')].find(b => /^(Back|Back to messages|Back to conversations)/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().top < 140 && b.getBoundingClientRect().width > 0);
  step('backControl', {label: back ? back.getAttribute('aria-label') : null});
  if (back) { back.click(); await sleep(1500); step('afterBack'); }
  const prof = [...document.querySelectorAll('.main-dock-btn')].find(b => (b.getAttribute('aria-label') || '') === 'Profile');
  if (prof) { prof.click(); await sleep(1500); step('afterProfile'); }
} catch (e) { out.error = String(e && e.message || e); }
finally {
  XMLHttpRequest.prototype.open = origOpen; window.fetch = origFetch;
  out.instrumentationRestored = XMLHttpRequest.prototype.open === origOpen && window.fetch === origFetch;
}
const byMethod = calls.reduce((m, c) => (m[c.m] = (m[c.m] || 0) + 1, m), {});
out.requests = {byMethod, nonGet: calls.filter(c => c.m !== 'GET'), paths: [...new Set(calls.map(c => c.m + ' ' + c.p))].slice(0, 40)};
return out;
