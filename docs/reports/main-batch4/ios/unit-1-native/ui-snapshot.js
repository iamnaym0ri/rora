// DOM inspection only: coordinates for later native touches; no activation.
const rect = e => {const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height};};
const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight;};
const packet=e=>{let f=e[Object.keys(e).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<50;i++,f=f.return){if(f.memoizedProps?.packet?.content?.contentId)return f.memoizedProps.packet;}return null;};
return {at:new Date().toISOString(),path:location.pathname,scrollY,
  fields:[...document.querySelectorAll('input,textarea')].filter(visible).map(e=>({label:e.getAttribute('aria-label'),placeholder:e.placeholder,valueLength:e.value.length,rect:rect(e),focused:e===document.activeElement})),
  buttons:[...document.querySelectorAll('button,a,[role=button]')].filter(visible).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent.trim().slice(0,40),rect:rect(e),inert:!!e.closest('[inert]')})),
  comments:[...document.querySelectorAll('button')].filter(e=>/comments?|discussion/i.test(e.getAttribute('aria-label')||'')).map(e=>{const p=packet(e);return {label:e.getAttribute('aria-label'),rect:rect(e),verseId:p?.verse?.verseId,recipe:p?.verse?.recipeKey,workId:p?.content?.contentId};}),
  scrollers:[...document.querySelectorAll('.main-feed-stream,.main-joined-grid,.main-mobile-sheet-body')].map(e=>({class:e.className,scrollTop:e.scrollTop,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,rect:rect(e)}))};
