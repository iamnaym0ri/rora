// DOM inspection accompanying native input; not touch evidence.
const box=e=>e?.getBoundingClientRect().toJSON();
const visible=e=>{const r=box(e);return r&&r.height>0&&r.width>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
const style=e=>{const s=getComputedStyle(e);return {display:s.display,height:s.height,minHeight:s.minHeight,flex:s.flex,alignItems:s.alignItems,alignSelf:s.alignSelf,padding:s.padding,margin:s.margin,position:s.position,bottom:s.bottom,background:s.backgroundColor,translate:s.translate,transform:s.transform}};
return {at:new Date().toISOString(),path:location.pathname,viewport:{width:innerWidth,height:innerHeight,vv:visualViewport.height,offset:visualViewport.offsetTop,scale:visualViewport.scale,scrollY},
 cards:[...document.querySelectorAll('article.main-verses-mobile-card')].map(e=>({id:e.dataset.verseId,title:e.querySelector('strong')?.innerText,description:e.querySelector('.main-verses-mobile-card-copy span')?.innerText,card:box(e),row:box(e.querySelector('.main-verses-mobile-card-actions')),body:box(e.querySelector('.main-verses-mobile-card-body')),style:style(e),parentStyle:style(e.parentElement)})),
 sheets:[...document.querySelectorAll('[role=dialog],.main-mobile-sheet,.main-share-sheet-card,.main-surface-modal-card,.main-feed-post-overlay-shell')].filter(visible).map(e=>({class:e.className,rect:box(e),style:style(e)})),
 fields:[...document.querySelectorAll('input,textarea')].filter(visible).map(e=>({placeholder:e.placeholder,valueLength:e.value.length,rect:box(e)})),
 buttons:[...document.querySelectorAll('button,a')].filter(visible).map(e=>({text:(e.innerText||e.getAttribute('aria-label')||'').slice(0,65),class:e.className,rect:box(e)})).filter(e=>e.text),
};
