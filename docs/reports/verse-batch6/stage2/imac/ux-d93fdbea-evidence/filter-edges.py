from phone import *
import phone
phone.ALLOW_LIVE=True
phone.log=lambda v: (A/'private/filter-events.jsonl').open('a').write(json.dumps(v)+'\n')
rows=[]
for side,dx,dy in [('left',-21.5,0),('right',21.5,0),('top',0,-21.5),('bottom',0,21.5)]:
 run(I,'screenshot',str(A/'private'/('filter-'+side+'-before.png')))
 v=read("const e=document.querySelector('[data-role=resource-filter-open]');if(!e)throw Error('missing filter');const r=e.getBoundingClientRect(),x=r.x+r.width/2+"+str(dx)+",y=r.y+r.height/2+"+str(dy)+";const t=document.elementFromPoint(x,y),c=getComputedStyle(e,'::after');return {x,y,box:r.toJSON(),pseudo:{w:c.width,h:c.height,inset:c.inset},hit:e===t||e.contains(t),expanded:e.getAttribute('aria-expanded'),outer:scrollY,keyboard:innerHeight-visualViewport.height};")
 assert v['hit'] and v['expanded']=='false' and v['keyboard']==0,v
 assert run(I,'app-state')['state']==4
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId');assert active=='com.rorasocial.app'
 native=run(I,'tap',str(v['x']),str(v['y']));time.sleep(.5)
 after=read("return {expanded:document.querySelector('[data-role=resource-filter-open]')?.getAttribute('aria-expanded'),picker:!![...document.querySelectorAll('h2,h3')].find(e=>e.innerText==='Filters'&&e.getBoundingClientRect().height),keyboard:innerHeight-visualViewport.height,outer:scrollY};")
 run(I,'screenshot',str(A/'private'/('filter-'+side+'-open.png')))
 rows.append({'side':side,'before':v,'native':native,'after':after});(E/'filter-edges.json').write_text(json.dumps(rows,indent=2)+'\n')
 assert after['expanded']=='true' and after['keyboard']==0,after
 tap(label('Close'));time.sleep(.4)
 print(side+' PASS',flush=True)
