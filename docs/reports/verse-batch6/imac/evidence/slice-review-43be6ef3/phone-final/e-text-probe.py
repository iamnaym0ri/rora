from matrix import *
origin=enter('White Cube cabinet V2');reset_bridge();tap(selector('.sw-phone-piece'))
for size in [100,200]:
 scale(size);snap('E-cabinet-text-'+str(size),'.sw-phone')
 save('E-cabinet-text-colors-'+str(size),read('const e=document.querySelector(".sc-deskbar .steel"),s=getComputedStyle(e),b=document.querySelector(".sc-deskbar");return {label:e.innerText,color:s.color,font:s.fontSize,weight:s.fontWeight,background:getComputedStyle(b).backgroundColor,recordRect:e.getBoundingClientRect().toJSON(),barRect:b.getBoundingClientRect().toJSON(),steel:getComputedStyle(document.querySelector(".sw-phone")).getPropertyValue("--steel")};'))
leave('E-cabinet-text',origin)
