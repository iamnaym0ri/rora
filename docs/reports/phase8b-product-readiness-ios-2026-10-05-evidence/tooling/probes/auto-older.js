const sleep = ms => new Promise(r => setTimeout(r, ms));
const rowsN = () => document.querySelectorAll('.main-chat-body [data-message-id]').length;
const body = () => document.querySelector('.main-chat-body');
const paneOpen = () => { const c = document.querySelector('.main-messages-center'); return !!c && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().height > 100; };
const view = () => { const s = body(); const top = s.getBoundingClientRect().top; const rows = [...s.querySelectorAll('[data-message-id]')];
  const inView = rows.find(n => n.getBoundingClientRect().bottom > top);
  return {count: rows.length, scrollTop: Math.round(s.scrollTop), anchorId: inView && inView.getAttribute('data-message-id'), anchorOffset: inView ? Math.round(inView.getBoundingClientRect().top - top) : null,
    older: (s.querySelector('.main-chat-older') || {}).getAttribute ? s.querySelector('.main-chat-older').getAttribute('data-older') : null,
    note: (s.querySelector('.main-chat-older-note') || {}).textContent || null,
    loadOlderButton: !![...s.querySelectorAll('button')].find(b => /load older/i.test(b.textContent || ''))}; };
const olderRequests = () => performance.getEntriesByType('resource').filter(e => /\/messages\/threads\/[^?]+\?.*before=/.test(e.name)).length;
const out = {at: new Date().toISOString(), steps: []};
if (location.pathname !== '/main/messages') { history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2500); }
if (!paneOpen()) {
  const row = [...document.querySelectorAll('button,[role=button],a')].find(e => /^hack3r/.test((e.getAttribute('aria-label') || e.textContent || '').trim()) && e.getBoundingClientRect().height > 30);
  if (!row) return {err: 'thread row not found'};
  row.click();
}
for (let i = 0; i < 30 && !(paneOpen() && rowsN() > 0); i++) await sleep(200);
await sleep(2600); // past the open settle window
const r0 = olderRequests();
out.steps.push({opened: view(), olderRequestsSoFar: r0});
body().scrollTop = 300;
await sleep(120);
const during = view();
out.steps.push({justAfterScroll: during});
const t0 = performance.now();
for (let i = 0; i < 60 && rowsN() <= during.count; i++) await sleep(100);
out.steps.push({landedAfterMs: Math.round(performance.now() - t0), landed: view(), newOlderRequests: olderRequests() - r0});
await sleep(1200);
out.steps.push({settled: view()});
return out;
