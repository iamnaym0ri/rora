from phone import *

def control(value):
 if read("return [...document.querySelectorAll('button')].some(e=>e.textContent==='Advance fixture time 28 minutes');"):
  tap(text('Advance fixture time 28 minutes'))
 tap(label('Fixture '+str(value)+'%'));time.sleep(.6)

def metrics(name):
 v=read((E/'header-metrics.js').read_text());assert v['fixture'] and v['origin']=='capacitor://b6-reader-fixture.local'
 (E/(name+'-metrics.json')).write_text(json.dumps(v,indent=2));capture(name)
 return v

def enter_work():
 expr="[...document.querySelectorAll('button')].find(e=>e.textContent.includes('The shape of a quiet morning')&&e.getBoundingClientRect().width&&!e.closest('[inert]'))"
 tap(expr);time.sleep(.4)
 assert read("return !!document.querySelector('.rd-phone-paper');")

def edge_back(css,name):
 # Fresh screen, geometry, hit-test and foreground immediately precede native tap.
 shot(name+'-before-edge')
 t=read('const b=document.querySelector('+json.dumps(css)+');const r=b.getBoundingClientRect(),x=r.right-1,y=r.y+r.height/2;return {origin:location.origin,x,y,back:r.toJSON(),hit:document.elementFromPoint(x,y)?.closest("button")===b};')
 assert t['origin']=='capacitor://b6-reader-fixture.local' and t['hit'] and t['back']['width']>=44 and t['back']['height']>=44
 assert run(I,'app-state')['state']==4
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10))['value']['bundleId'];assert active=='com.rorasocial.app'
 log({'freshEdgeTarget':t,'nativeEdgeTap':run(I,'tap',str(t['x']),str(t['y']))});time.sleep(.4)
 out=read('return {route:location.pathname+location.search,readerWork:!!document.querySelector(".rd-phone-paper"),hubBack:!!document.querySelector(".ch-phone-back"),showcaseBack:!!document.querySelector(".sw-phone-back"),outer:scrollY};')
 (E/(name+'-edge-result.json')).write_text(json.dumps({'target':t,'after':out},indent=2));capture(name+'-edge-back');return out

if __name__=='__main__':
 for slug in ['night-margins','reading-room-0','broadsheet-0']:
  actual=read('return location.pathname;');assert slug in actual,actual
  enter_work();allmetrics=[]
  for value in [100,130,200,100]:
   control(value);name=slug+'-'+str(value)+('-restored'if len(allmetrics)==3 else '')
   v=metrics(name);assert v['scale']==str(value/100).rstrip('0').rstrip('.') if value!=100 else v['scale']=='1'
   assert v['back']['width']==44 and v['back']['height']==44 and all(v['edgeHits'])
   assert v['outer']=={'x':0,'y':0,'overflow':0};allmetrics.append(v)
  for k in ['header','titleBox','glyph','menu','paper']:assert allmetrics[0][k]==allmetrics[-1][k],(slug,k)
  out=edge_back('.rd-phone-back',slug);assert not out['readerWork']
  tap(text('Next fixture'));time.sleep(.6);reset_bridge()
 print('THREE_READER_LAYOUTS_COMPLETE',flush=True)
 brief()
