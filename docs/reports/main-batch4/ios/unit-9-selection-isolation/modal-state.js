// Read-only DOM/selection inspection. Does not focus, change selection or write state.
const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
const desc=n=>n?{tag:n.tagName,class:n.className,id:n.id,role:n.getAttribute('role'),label:n.getAttribute('aria-label'),hidden:n.getAttribute('aria-hidden'),inert:n.inert,rect:rect(n)}:null;
const sheet=document.querySelector('.main-comments-sheet');
const active=document.activeElement;
const input=sheet?.querySelector('textarea');
const shell=document.querySelector('.main-shell-root');
const route=document.querySelector('.main-layout, .main-shell-content');
return {at:new Date().toISOString(),path:location.pathname,entry:[...document.scripts].map(n=>n.src).filter(x=>x.includes('/assets/')),scrollY,htmlScrollTop:document.documentElement.scrollTop,layoutHeight:innerHeight,visualHeight:visualViewport?.height,offsetTop:visualViewport?.offsetTop,
 sheet:desc(sheet),active:desc(active),activeInSheet:!!sheet?.contains(active),input:input?{rect:rect(input),length:input.value.length,selectionStart:input.selectionStart,selectionEnd:input.selectionEnd,selectionDirection:input.selectionDirection,focused:active===input}:null,
 resource:document.querySelector('[data-comments-resource-key]')?.getAttribute('data-comments-resource-key'),
 inertNodes:[...document.querySelectorAll('[inert]')].map(desc),shellChildren:[...shell?.children||[]].map(desc),
 scrollers:[...sheet?.querySelectorAll('.main-mobile-sheet-body,.main-comments-threads')||[]].map(n=>({...desc(n),scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight})),
 triggers:[...document.querySelectorAll('[data-native-work-id]')].slice(0,1).map(n=>({workId:n.getAttribute('data-native-work-id')}))};
