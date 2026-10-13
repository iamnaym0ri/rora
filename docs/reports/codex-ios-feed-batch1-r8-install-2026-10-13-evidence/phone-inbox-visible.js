const wait=ms=>new Promise(r=>setTimeout(r,ms));
const opener=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.startsWith('Open inbox') && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0);if(!opener)throw Error('Inbox opener missing');
opener.focus();if(document.activeElement!==opener)throw Error("Visible opener must acquire focus before activation");opener.click();await wait(1800);
const s=document.querySelector('.main-inbox-overlay.is-mobile-sheet');if(!s)throw Error('Inbox missing');
const out={at:new Date().toISOString(),title:s.querySelector('.main-inbox-title h3')?.textContent,envelope:!!s.querySelector('.main-inbox-title .lucide-mail'),rect:s.getBoundingClientRect().toJSON(),focusInside:s.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section').closest('[inert]')};
const select=s.querySelector('[aria-label="Select items"]');
if(select){select.click();await wait(100);out.selectionActive=s.querySelector('[aria-label="Cancel selection"]')?.classList.contains('is-active');s.querySelector('[aria-label="Cancel selection"]').click();await wait(100);out.selectionCancelled=!s.querySelector('.is-delete-toggle')?.classList.contains('is-active');}
else out.selectionLimit='No existing inbox events; no fixture created';
out.handleRect=s.querySelector('.main-inbox-mobile-swipe-handle')?.getBoundingClientRect().toJSON();
s.querySelector('.main-inbox-mobile-swipe-handle').click();await wait(700);
out.closed=!document.querySelector('.main-inbox-overlay.is-mobile-sheet');out.focusRestored=document.activeElement===opener;
out.cleanup={inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow};
out.pass=out.title==='Inbox'&&out.envelope&&out.focusInside&&out.feedInert&&out.closed&&out.focusRestored&&out.cleanup.inert===0&&(!select||(out.selectionActive&&out.selectionCancelled));return out;
