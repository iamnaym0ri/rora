from phone import *
tap(label('Open menu'));tap(text('Settings'));tap(text('Privacy'))
target="[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'))"
tap(target,False)
d=read("const e="+target+";return {at:new Date().toISOString(),path:location.pathname,text:e?.textContent,outer:scrollY,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,rect:e?.getBoundingClientRect().toJSON()};")
assert 'Verse one-to-one direct messages check this setting on every send.' in d['text']
(E/'settings-copy.json').write_text(json.dumps(d,indent=2)+'\n');shot('settings-copy');print(json.dumps(d))
