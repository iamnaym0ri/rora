from walk import *
capture('iphone-daylight-200-states-disabled')
d=read("const e=document.querySelector('[data-b6-state-samples]');return {top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight,rect:e.getBoundingClientRect().toJSON(),vv:visualViewport.height};")
state_swipe('daylight-200-meta-reveal',d);capture('iphone-daylight-200-states-meta')
tap('daylight-final-close',"[...document.querySelectorAll('button')].find(e=>e.textContent==='Close state samples')")
scale(100);tap('daylight-final-exit',label('Exit Verse to Rora'))
print('CREAM COMPLETE',flush=True)
