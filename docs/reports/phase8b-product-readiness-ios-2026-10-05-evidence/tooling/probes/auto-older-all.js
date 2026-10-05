const sleep = ms => new Promise(r => setTimeout(r, ms));
const body = () => document.querySelector('.main-chat-body');
const rowsN = () => document.querySelectorAll('.main-chat-body [data-message-id]').length;
const olderEl = () => body().querySelector('.main-chat-older');
const olderRequests = () => performance.getEntriesByType('resource').filter(e => /\/messages\/threads\/[^?]+\?.*before=/.test(e.name)).length;
const pages = [];
for (let i = 0; i < 12 && olderEl(); i++) {
  const before = rowsN(); const r = olderRequests();
  const s = body(); const top = s.getBoundingClientRect().top;
  body().scrollTop = 0;
  await sleep(150);
  for (let k = 0; k < 80 && rowsN() === before && olderEl() && olderEl().getAttribute('data-older') !== 'failed'; k++) await sleep(100);
  await sleep(300);
  const rows = [...body().querySelectorAll('[data-message-id]')];
  pages.push({rows: rowsN(), requests: olderRequests() - r, older: olderEl() ? olderEl().getAttribute('data-older') : null, firstId: rows[0] && rows[0].getAttribute('data-message-id'), scrollTop: Math.round(body().scrollTop)});
  if (olderEl() && olderEl().getAttribute('data-older') === 'failed') break;
}
const r = olderRequests();
body().scrollTop = 0; await sleep(1500);
return {pages, atStartExtraRequests: olderRequests() - r, olderElement: !!olderEl(), totalOlderRequests: olderRequests()};
