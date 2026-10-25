from phone import *
v=read('const e=document.querySelector(".rd-phone-back"),r=e.getBoundingClientRect(),hit=[];for(let x=0;x<60;x++){const t=document.elementFromPoint(x,r.y+r.height/2);if(t&&e.contains(t))hit.push(x)}return {navigationAPI:!!window.navigation,rect:r.toJSON(),before:getComputedStyle(e,"::before").content,after:getComputedStyle(e,"::after").content,hitX:hit};')
(E/'reader-back-hit-region.json').write_text(json.dumps(v,indent=2))
swipe_area(selector('.rora-verse-runtime'),'up');capture('reader-work-internal-scroll');search_enter('Daylight Edition');tap(selector('select[aria-label="Filter the catalogue by topic"]'));shot('broadsheet-native-filter');run(I,'source','--out',str(E/'broadsheet-native-filter-tree.json'));print('NATIVE_PICKER_OPEN',flush=True)
