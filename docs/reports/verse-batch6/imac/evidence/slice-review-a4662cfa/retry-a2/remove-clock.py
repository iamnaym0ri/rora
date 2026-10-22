from walk import *
shot('clock-obstruction-current')
clock="[...document.querySelectorAll('button')].find(e=>e.textContent==='Advance fixture time 28 minutes')"
tap('clear-clock-native-once',clock)
log({'action':'fixture-clock-control-only','reason':'remove test overlay; no new long-visit or lifecycle claim','state':read('return {path:location.pathname,clock:window.__B6_DEVICE_FIXTURE__?.clock};')})
