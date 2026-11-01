from phone import *
tap(label('Back to settings'));tap(text('Privacy'))
target="[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'))"
tap(target,False)
d=read("const e="+target+";return {path:location.pathname,outer:scrollY,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,text:e?.textContent,rect:e?.getBoundingClientRect().toJSON(),font:e&&getComputedStyle(e).fontSize};")
(E/'settings-largest-text.json').write_text(json.dumps(d,indent=2)+'\n');shot('settings-largest-text');print(json.dumps(d))
