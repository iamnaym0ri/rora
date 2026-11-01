from phone import *
shot('settings-large-before-scroll')
d=read("const e=[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'));let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;return {path:location.pathname,rect:p.getBoundingClientRect().toJSON(),scroll:p.scrollTop};")
assert d['path']=='/settings';r=d['rect'];x=r['x']+r['width']*.7;lo=min(r['bottom'],896)-100;hi=max(r['y']+80,lo-360)
log({'settingsLargeScroll':d,'nativeSwipe':run(I,'swipe',str(x),str(lo),str(x),str(hi),'--ms','400')});shot('settings-large-visible')
run(I,'activate','com.apple.Preferences')
