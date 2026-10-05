const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2200);
const menuBtn = [...document.querySelectorAll('button[aria-label]')].find(b => /menu/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().top < 140);
out.menuButton = menuBtn && menuBtn.getAttribute('aria-label');
if (menuBtn) { menuBtn.click(); await sleep(900);
  const sheet = document.querySelector('.main-mobile-sheet');
  out.menuItems = sheet ? [...sheet.querySelectorAll('button, a')].map(b => (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean) : 'no sheet';
  const close = sheet && [...sheet.querySelectorAll('button')].find(b => /cancel|close/i.test((b.getAttribute('aria-label') || '') + b.textContent));
  if (close) { close.click(); await sleep(700); }
}
// Inbox: open the overlay (loading reads nothing), list rows, close.
const inboxBtn = [...document.querySelectorAll('button[aria-label]')].find(b => /inbox|notification/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().top < 160);
out.inboxButton = inboxBtn && inboxBtn.getAttribute('aria-label');
const before = await fetch('https://api.rorasocial.com/rora/main/inbox/v2/unread-count', {credentials: 'include'}).then(r => r.json()).catch(e => String(e));
if (inboxBtn) { inboxBtn.click(); await sleep(2500);
  const panel = document.querySelector('.main-inbox-overlay');
  const rows = panel ? [...panel.querySelectorAll('[class*="inbox-row"], li')].filter(n => n.getBoundingClientRect().height > 20).slice(0, 12) : [];
  out.inboxTabs = panel ? [...panel.querySelectorAll('[role=tab]')].map(t => t.textContent.trim().replace(/\s+/g, ' ')) : 'no panel';
  out.inboxRows = rows.map(n => ({text: (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), img: !!n.querySelector('img')}));
  out.someone = panel ? /Someone/.test(panel.textContent) : null;
  const close = panel && [...panel.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + b.textContent));
  if (close) { close.click(); await sleep(700); }
}
const after = await fetch('https://api.rorasocial.com/rora/main/inbox/v2/unread-count', {credentials: 'include'}).then(r => r.json()).catch(e => String(e));
out.unreadBefore = before; out.unreadAfter = after;
return out;
