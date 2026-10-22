from matrix import *
import sys
palette=sys.argv[1];prefix='F-profile-'+palette
origin=enter('Open Bench' if palette=='porcelain' else 'Kiln Assembly');reset_bridge();save(prefix+'-origin',origin)
if read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='floor':tap(selector('.ch-phone-channel'))
tap(tb('People'));tap('[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")?.startsWith("Open profile for"))')
for size in [100,200]:
 scale(size);snap(prefix+'-read-'+str(size),'.chp-panel')
 v=read('''const root=document.querySelector('.chp-root'),rgb=s=>s.match(/[\\d.]+/g).map(Number),lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const scrim=rgb(getComputedStyle(root.querySelector('.chp-canvas-scrim')).backgroundColor),panel=rgb(getComputedStyle(root.querySelector('.chp-panel')).backgroundColor),background=panel.slice(0,3).map((v,i)=>v*(1-scrim[3])+scrim[i]*scrim[3]);const rows=[...root.querySelectorAll('.chp-name,.chp-bio,.chp-section-label,.chp-music-note,.chp-music-artist,.chp-shelf,.chp-ordinal,.chp-meta-fact')].map(e=>{const color=getComputedStyle(e).color,a=lum(rgb(color)),b=lum(background);return {class:e.className,color,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});return {rows,background,scrim,nameTop:root.querySelector('.chp-name').getBoundingClientRect().top,canvasTop:root.querySelector('.chp-canvas').getBoundingClientRect().top};''')
 save(prefix+'-contrast-'+str(size),v);assert min(x['ratio'] for x in v['rows'])>=4.5 and v['nameTop']>=v['canvasTop']
scale(100);tap(tb('Edit profile'))
for group in ['What I listen to','Profile canvas']:
 expr='[...document.querySelectorAll(".chp-root button")].find(e=>e.innerText.startsWith('+json.dumps(group)+'))'
 tap(expr)
 if group=='Profile canvas' and exists(tb('Paint my canvas')):tap(tb('Paint my canvas'))
 for size in [100,200]:
  scale(size);snap(prefix+'-edit-'+group.replace(' ','-')+'-'+str(size),'.chp-panel')
  v=read("return [...document.querySelectorAll('.chpe-list-row > button,.chpe-stop button')].filter(e=>e.getBoundingClientRect().width).map(e=>({label:e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON()}));");save(prefix+'-targets-'+group.replace(' ','-')+'-'+str(size),v);assert v and all(x['rect']['width']>=44 and x['rect']['height']>=44 for x in v)
 scale(100)
tap(tb('Close profile'))
if exists(tb('Discard changes')):tap(tb('Discard changes'))
if exists(selector('.sbw-context-close')):tap(selector('.sbw-context-close'))
leave(prefix,origin)
