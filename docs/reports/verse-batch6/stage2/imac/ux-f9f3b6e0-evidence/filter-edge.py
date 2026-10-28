from phone import *
import phone
phone.ALLOW_LIVE=True
run(I,'screenshot',str(A/'private/filter-edge-before.png'))
p=read("const f=document.querySelector('[data-role=resource-filter-open]');const r=f.getBoundingClientRect();const x=r.x+r.width/2+21.5,y=r.y+r.height/2;const t=document.elementFromPoint(x,y);return {x,y,target:t?.getAttribute('data-role'),filter:f===t||f.contains(t),rect:r.toJSON(),origin:location.origin};")
assert p['origin']=='capacitor://app.rorasocial.com' and p['rect']['width']==30 and 80<p['y']<820
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
assert run(I,'app-state')['state']==4
native=run(I,'tap',str(p['x']),str(p['y']));time.sleep(.6)
actual=read("return {focus:document.activeElement?.getAttribute('data-role'),filterExpanded:document.querySelector('[data-role=resource-filter-open]')?.getAttribute('aria-expanded'),keyboard:innerHeight-visualViewport.height,outer:scrollY};")
run(I,'screenshot',str(A/'private/filter-edge-after.png'))
(E/'filter-edge-result.json').write_text(json.dumps({'method':'P2 native WDA tap; I hit-test/geometry','before':p,'native':native,'after':actual},indent=2)+'\n');print(json.dumps(actual))
