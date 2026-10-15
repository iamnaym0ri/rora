const before=location.pathname;
if(document.querySelector('[role=dialog]')||document.activeElement?.matches('input,textarea,[contenteditable=true]'))throw Error('Busy owner boundary');
if(location.pathname!=='/main/feed'){
 const link=document.querySelector('a[href="/main/feed"]');
 const button=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').trim()==='Feed'||b.textContent.trim()==='Feed');
 const trigger=link||button;if(!trigger)return {before,navigationAvailable:false,buttonLabels:[...document.querySelectorAll('nav button')].map(b=>b.getAttribute('aria-label')||b.textContent.trim())};
 trigger.click();
}
const end=performance.now()+6000;while((location.pathname!=='/main/feed'||!document.querySelector('.main-feed-section'))&&performance.now()<end)await new Promise(r=>setTimeout(r,100));
return {at:new Date().toISOString(),before,after:location.pathname,feedVisible:!!document.querySelector('.main-feed-section'),cards:document.querySelectorAll('.main-recipe-card,.main-post-card,.main-media-tile').length};
