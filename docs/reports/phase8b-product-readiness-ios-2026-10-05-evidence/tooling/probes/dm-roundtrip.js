const sleep = ms => new Promise(r => setTimeout(r, ms));
const rowsN = () => document.querySelectorAll('.main-chat-row').length;
const scroller = () => { let e = document.querySelector('.main-chat-row'); while (e && e !== document.body) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight) return e; e = e.parentElement; } return null; };
const out = {steps: []};
if (location.pathname !== '/main/messages') { history.pushState({}, '', '/main/messages'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2500); }
const paneOpen = () => { const c = document.querySelector('.main-messages-center'); return !!c && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().height > 100; };
if (!paneOpen()) {
  const row = [...document.querySelectorAll('button,[role=button],a')].find(e => /^hack3r/.test((e.getAttribute('aria-label') || e.textContent || '').trim()) && e.getBoundingClientRect().height > 30);
  if (!row) return {err: 'thread row not found'};
  row.click(); await sleep(3500);
}
out.steps.push({opened: rowsN()});
const older = [...document.querySelectorAll('button')].find(b => /load older/i.test(b.textContent || b.getAttribute('aria-label') || ''));
if (!older) return {...out, err: 'no Load older'};
older.click();
for (let i = 0; i < 20 && rowsN() <= 40; i++) await sleep(300);
await sleep(800);
const s = scroller(); if (!s) return {...out, err: 'no scroller'};
s.scrollTop = 500; await sleep(600);
out.steps.push({afterLoadOlder: rowsN(), scrollTop: Math.round(s.scrollTop), scrollHeight: s.scrollHeight});
const header = [...document.querySelectorAll('.main-messages-center button, .main-messages-center a')].find(b => /hack3r|mr\.jj|profile/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')) && b.getBoundingClientRect().top < 160);
if (!header) return {...out, err: 'no header profile control'};
out.headerControl = (header.getAttribute('aria-label') || header.textContent || '').trim().slice(0, 40);
header.click(); await sleep(2800);
out.steps.push({profilePath: location.pathname});
const backBtn = [...document.querySelectorAll('button')].find(b => /back from profile/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')));
if (!backBtn) return {...out, err: 'no Back from profile'};
backBtn.click(); await sleep(3000);
const s2 = scroller();
out.steps.push({backPath: location.pathname, rowsAfterBack: rowsN(), scrollTopAfterBack: s2 ? Math.round(s2.scrollTop) : null, loadOlderVisible: !![...document.querySelectorAll('button')].find(b => /load older/i.test(b.textContent || ''))});
return out;
