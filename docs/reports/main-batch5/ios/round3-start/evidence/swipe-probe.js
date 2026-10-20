// Read-only event and geometry recorder around real XCTest touches.
window.__b5SwipeProbe={events:[],frames:[]};
const probe=window.__b5SwipeProbe;
const handler=e=>{const t=e.changedTouches?.[0];probe.events.push({type:e.type,x:t?.clientX,y:t?.clientY,at:performance.now(),cancelable:e.cancelable,prevented:e.defaultPrevented});};
for(const name of ['touchstart','touchmove','touchend','touchcancel'])document.addEventListener(name,handler,{passive:true});
const start=performance.now();
const tick=()=>{const e=document.querySelector('.main-messages-center');probe.frames.push({at:performance.now(),path:location.pathname,active:document.documentElement.classList.contains('is-swipe-back-active'),x:e?.getBoundingClientRect().x,translate:e?getComputedStyle(e).translate:null,view:document.querySelector('.main-messages-section')?.dataset.phoneView,y:scrollY});if(performance.now()-start<7000)requestAnimationFrame(tick);else{for(const name of ['touchstart','touchmove','touchend','touchcancel'])document.removeEventListener(name,handler);probe.complete=true}};
requestAnimationFrame(tick);return {started:true};
