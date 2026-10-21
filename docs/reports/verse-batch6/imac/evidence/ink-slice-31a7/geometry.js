// Read-only Web Inspector supplement; native input is recorded separately.
const rect = e => { const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom}; };
const vars=['--verse-safe-top','--verse-safe-bottom','--mobile-keyboard-inset','--mobile-visible-height','--rd-bg','--rdz-bg'];
const selectors=['.rora-verse-runtime','.rd-ink','.rd-scroll','.rd-reading','.rd-command-page','.rd-dialog','[role=dialog]','.verse-command-launcher','.main-verses-mobile-stage','form','textarea','input'];
return {at:new Date().toISOString(),method:'Web Inspector read-only, not native input',path:location.pathname,origin:location.origin,
 viewport:{width:innerWidth,height:innerHeight,visibleHeight:visualViewport?.height,top:visualViewport?.offsetTop,scale:visualViewport?.scale},
 outer:{x:scrollX,y:scrollY},active:{tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label')},
 fixture:!!window.__B6_DEVICE_FIXTURE__,textScale:document.documentElement.style.webkitTextSizeAdjust,rootClass:document.documentElement.className,
 elements:selectors.flatMap(selector=>[...document.querySelectorAll(selector)].slice(0,12).map(e=>{const s=getComputedStyle(e);return {selector,rect:rect(e),scrollTop:e.scrollTop,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,inert:!!e.closest('[inert]'),font:s.fontFamily,fontSize:s.fontSize,bg:s.backgroundColor,vars:Object.fromEntries(vars.map(k=>[k,s.getPropertyValue(k)]))};})),
 controls:[...document.querySelectorAll('button,a,input,textarea,[role=tab]')].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height).map(e=>({tag:e.tagName,label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,100),placeholder:e.getAttribute('placeholder'),rect:rect(e),disabled:!!e.disabled,inert:!!e.closest('[inert]')}))};
