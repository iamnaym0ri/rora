const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = 'https://api.rorasocial.com';
const rel = async () => { const r = await fetch(api + '/rora/main/settings/blocks/relation/54', {credentials: 'include'}); let b = null; try { b = await r.json(); } catch {} return {s: r.status, b}; };
const btn = (re, root = document) => [...root.querySelectorAll('button, [role=button], a')].find(b => re.test(((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).trim()) && b.getBoundingClientRect().height > 0);
const out = {at: new Date().toISOString(), relationBefore: await rel()};
history.pushState({}, '', '/profile/rora'); dispatchEvent(new PopStateEvent('popstate')); await sleep(3000);
out.path = location.pathname;
const more = btn(/more profile actions|profile actions/i);
if (!more) return {...out, err: 'no profile actions button', buttons: [...document.querySelectorAll('button[aria-label]')].slice(0, 12).map(b => b.getAttribute('aria-label'))};
more.click(); await sleep(900);
const sheet = document.querySelector('.main-mobile-sheet');
out.sheetItems = sheet ? [...sheet.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean) : null;
const block = sheet && btn(/^block/i, sheet);
if (!block) return {...out, err: 'no Block in sheet'};
block.click(); await sleep(1200);
// A confirmation, if any.
const dialog = document.querySelector('[role=dialog], [role=alertdialog]');
out.confirmText = dialog ? (dialog.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 160) : null;
const confirm = dialog && [...dialog.querySelectorAll('button')].find(b => /^block/i.test(b.textContent.trim()));
if (confirm) { confirm.click(); await sleep(1800); }
out.relationAfterBlock = await rel();
out.profileShowsBlocked = /You blocked @rora/i.test(document.body.innerText);
const unblock = btn(/^unblock/i);
out.unblockOffered = !!unblock;
if (unblock) { unblock.click(); await sleep(1200);
  const d2 = document.querySelector('[role=dialog], [role=alertdialog]');
  out.unblockConfirmText = d2 ? (d2.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 160) : null;
  const c2 = d2 && [...d2.querySelectorAll('button')].find(b => /^unblock/i.test(b.textContent.trim()));
  if (c2) { c2.click(); await sleep(1800); } }
out.relationAfterUnblock = await rel();
out.profileShowsBlockedAfter = /You blocked @rora/i.test(document.body.innerText);
return out;
