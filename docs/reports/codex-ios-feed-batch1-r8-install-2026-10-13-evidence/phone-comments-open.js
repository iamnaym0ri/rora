const preview=document.querySelector('.main-feed-post-overlay-shell.is-reader-preview');
if(!preview)throw Error('Reader preview missing');
preview.querySelector('[title="Open comments"]').click();
await new Promise(r=>setTimeout(r,2500));
const s=document.querySelector('.main-comments-sheet');
if(!s)throw Error('Reader comments missing');
const t=s.querySelector('textarea'),r=s.getBoundingClientRect();
return {at:new Date().toISOString(),title:s.querySelector('#main-comments-title')?.textContent,rect:r.toJSON(),visible:visualViewport.height,threads:s.querySelector('.main-comments-threads')?.className,rows:s.querySelectorAll('.rd-thread').length,loading:!!s.querySelector('[role=status]'),error:s.querySelector('[role=alert]')?.textContent||null,composer:{present:!!t,empty:t?.value==='',hint:t?.enterKeyHint,rect:t?.getBoundingClientRect().toJSON(),disabled:s.querySelector('[aria-label="Send comment"]')?.disabled,visiblePost:[...s.querySelectorAll('button')].some(e=>e.textContent.trim()==='Post')},focusInside:s.contains(document.activeElement),previewInert:!!preview.closest('[inert]'),capPass:r.height<=visualViewport.height*.5+1};
