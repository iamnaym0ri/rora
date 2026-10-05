const sleep = ms => new Promise(r => setTimeout(r, ms));
const style = el => { if (!el) return null; const cs = getComputedStyle(el); return {cls: String(el.className).slice(0, 60), animation: cs.animationName + ' ' + cs.animationDuration, transition: cs.transitionProperty + ' ' + cs.transitionDuration, transform: cs.transform}; };
const out = {reduce: matchMedia('(prefers-reduced-motion: reduce)').matches};
history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2000);
const inboxBtn = [...document.querySelectorAll('button[aria-label]')].find(b => /inbox/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().top < 160);
inboxBtn.click(); await sleep(60);
const ov = document.querySelector('.main-inbox-overlay');
out.inboxOpening = {overlay: style(ov), panel: style(ov && ov.querySelector('[class*="inbox-panel"], .main-inbox-sheet, .main-inbox-overlay-panel'))};
await sleep(1500);
const close = ov && [...ov.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + b.textContent));
if (close) { close.click(); await sleep(40); out.inboxClosing = style(document.querySelector('.main-inbox-overlay')); await sleep(800); }
history.pushState({}, '', '/profile/iamnaym0ri'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2200);
const commentsBtn = [...document.querySelectorAll('button')].find(b => /^\d+ comments?$/.test((b.getAttribute('aria-label') || b.textContent || '').trim()));
out.commentsButton = commentsBtn ? (commentsBtn.getAttribute('aria-label') || commentsBtn.textContent).trim() : null;
if (commentsBtn) { commentsBtn.click(); await sleep(60);
  const sheet = [...document.querySelectorAll('.main-mobile-sheet, [class*="comment-sheet"], [class*="comments-sheet"]')].pop();
  out.commentsOpening = style(sheet); await sleep(1200);
  const c2 = sheet && [...sheet.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + b.textContent));
  if (c2) { c2.click(); await sleep(40); out.commentsClosing = style([...document.querySelectorAll('.main-mobile-sheet, [class*="comment-sheet"], [class*="comments-sheet"]')].pop()); await sleep(800); } }
return out;
