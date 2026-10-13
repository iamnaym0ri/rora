const card=document.querySelector('.main-recipe-card.is-reader');
if(!card)throw Error('No existing Reader card');
card.click();
await new Promise(r=>setTimeout(r,1800));
const shell=document.querySelector('.main-feed-post-overlay-shell.is-reader-preview');
if(!shell)throw Error('Reader row did not open preview');
const rect=shell.getBoundingClientRect(), frame=shell.querySelector('.main-feed-post-overlay-frame'), footer=shell.querySelector('.main-feed-reader-overlay-footer');
return {at:new Date().toISOString(),rect:rect.toJSON(),viewport:{height:innerHeight,visible:visualViewport.height,top:visualViewport.offsetTop},title:shell.querySelector('.main-reader-preview-header strong')?.textContent,close:!!shell.querySelector('[aria-label="Close preview"]'),frame:{height:frame.clientHeight,total:frame.scrollHeight,overflow:getComputedStyle(frame).overflowY},footer:!!footer,enter:[...footer.querySelectorAll('button')].some(e=>e.textContent.includes('Enter Verse')),focusInside:shell.contains(document.activeElement),buttons:[...footer.querySelectorAll('button')].map(e=>({label:e.getAttribute('aria-label'),title:e.title,text:e.textContent}))};
