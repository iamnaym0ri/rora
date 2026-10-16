// Read-only inspection, with compact background/selection summaries. No DOM writes.
const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};
const desc=n=>n?{tag:n.tagName,class:n.className,role:n.getAttribute('role'),label:n.getAttribute('aria-label'),inert:n.inert,underInert:!!n.closest('[inert]'),rect:rect(n)}:null;
const sheet=document.querySelector('.main-comments-sheet'),input=sheet?.querySelector('textarea'),shell=document.querySelector('.main-shell-root');
let resource=null;const key=sheet&&Object.keys(sheet).find(k=>k.startsWith('__reactFiber$'));
for(let f=key?sheet[key]:null;f;f=f.return){const p=f.memoizedProps;if(p?.resource?.workId)resource={key:p.resource.key,verseId:p.resource.verseId,workId:p.resource.workId,recipe:p.resource.recipe};}
return {at:new Date().toISOString(),path:location.pathname,entry:[...document.scripts].map(n=>n.src).filter(x=>x.includes('/assets/')),resource,
 scrollY,htmlScrollTop:document.documentElement.scrollTop,layoutHeight:innerHeight,visualHeight:visualViewport?.height,offsetTop:visualViewport?.offsetTop,sheet:desc(sheet),layer:desc(sheet?.parentElement),active:desc(document.activeElement),activeInSheet:!!sheet?.contains(document.activeElement),
 input:input?{...desc(input),length:input.value.length,selectionStart:input.selectionStart,selectionEnd:input.selectionEnd,focused:document.activeElement===input}:null,
 inertCount:document.querySelectorAll('[inert]').length,
 background:[...shell?.children||[]].filter(n=>/^(HEADER|MAIN|NAV)$/.test(n.tagName)).map(desc),
 backgroundControls:[...document.querySelectorAll('.main-mobile-topbar button,.main-mobile-dock a,.main-mobile-dock button')].map(desc),
 scrollers:[...document.querySelectorAll('.main-mobile-sheet-body,.main-feed-scroll,.main-shell-stage')].map(n=>({...desc(n),scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight})),
 dialogs:[...document.querySelectorAll('[role="dialog"]')].map(desc)};
