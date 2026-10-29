from phone import *
import phone
phone.ALLOW_LIVE=True
phone.log=lambda v: (A/'private/filter-events.jsonl').open('a').write(json.dumps(v)+'\n')
rows=json.loads((E/'filter-edges.json').read_text())
shot('filter-failure-before-dismiss');assert run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
run(I,'dismiss-keyboard');time.sleep(.4)
for side,dx,dy in [('right-2',21.5,0),('left',-21.5,0),('top',0,-21.5),('bottom',0,21.5)]:
 run(I,'screenshot',str(A/'private'/('filter-'+side+'-before.png')))
 v=read("const e=document.querySelector('[data-role=resource-filter-open]');if(!e)throw Error('missing filter');const r=e.getBoundingClientRect(),x=r.x+r.width/2+"+str(dx)+",y=r.y+r.height/2+"+str(dy)+";const t=document.elementFromPoint(x,y),c=getComputedStyle(e,'::before'),a=getComputedStyle(e,'::after'),s=getComputedStyle(e);return {x,y,box:r.toJSON(),circle:{w:c.width,h:c.height,inset:c.inset,boxSizing:c.boxSizing,border:c.borderWidth,radius:c.borderRadius,z:c.zIndex,background:c.backgroundColor},button:{background:s.backgroundColor,color:s.color,transform:s.transform},afterContent:a.content,label:e.getAttribute('aria-label'),active:e.hasAttribute('data-active'),hit:e===t||e.contains(t),expanded:e.getAttribute('aria-expanded'),outer:scrollY,keyboard:innerHeight-visualViewport.height};")
 assert v['hit'] and v['expanded']=='false' and v['keyboard']==0,v
 assert v['box']['width']==44 and v['box']['height']==44,v
 assert v['circle']['w']=='30px' and v['circle']['h']=='30px',v
 assert run(I,'app-state')['state']==4
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId');assert active=='com.rorasocial.app'
 native=run(I,'tap',str(v['x']),str(v['y']));time.sleep(.5)
 after=read("return {expanded:document.querySelector('[data-role=resource-filter-open]')?.getAttribute('aria-expanded'),heading:[...document.querySelectorAll('h2,h3')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>e.innerText),keyboard:innerHeight-visualViewport.height,outer:scrollY,focus:document.activeElement?.tagName,filters:[...document.querySelectorAll('.cp-resource-filters button[aria-pressed=true]')].map(e=>e.innerText)};")
 run(I,'screenshot',str(A/'private'/('filter-'+side+'-open.png')))
 rows.append({'side':side,'before':v,'native':native,'after':after});(E/'filter-edges.json').write_text(json.dumps(rows,indent=2)+'\n')
 if after['expanded']=='true' and after['keyboard']==0:
  assert 'Filters' in after['heading'] or 'Filter resources' in after['heading'],after
  tap(label('Close'));time.sleep(.4)
  print(side+' PASS',flush=True)
 else:
  print(side+' FAIL '+json.dumps(after),flush=True)
  shot('filter-'+side+'-before-dismiss');assert run(I,'app-state')['state']==4
  assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
  if after['keyboard']>0:run(I,'dismiss-keyboard');time.sleep(.4)
  if after['expanded']=='true':tap(label('Close'));time.sleep(.4)
passed=[r for r in rows if r['after']['expanded']=='true'];assert all(r['after']['filters']==passed[0]['after']['filters'] for r in passed)
