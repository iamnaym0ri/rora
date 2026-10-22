from matrix import *
origin=enter('Open Bench');reset_bridge();tap(tb('People'));tap('[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")?.startsWith("Open profile for"))')
for size in [100,200]:
 scale(size);snap('I6-D-PROFILE-01-remaining-'+str(size),'.chp-panel')
 v=read("return [...document.querySelectorAll('.chp-panel,.chp-canvas-paint,.chp-canvas-scrim,.chp-name,.chp-bio,.chp-music,.chp-music-note,.chp-section-label')].map(e=>({class:e.className,text:e.children.length?null:e.textContent,color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor,image:getComputedStyle(e).backgroundImage,opacity:getComputedStyle(e).opacity,rect:e.getBoundingClientRect().toJSON()}));")
 save('I6-D-PROFILE-01-colors-'+str(size),v)
tap(tb('Close profile'))
if exists(selector('.sbw-context-close')):tap(selector('.sbw-context-close'))
leave('I6-D-PROFILE-01',origin)
