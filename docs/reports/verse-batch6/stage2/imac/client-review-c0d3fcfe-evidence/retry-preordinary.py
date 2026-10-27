from flow import *
run(I,'screenshot',str(A/'private/retry-before-ordinary.png'))
assert run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')=='com.rorasocial.app'
v=read("return {origin:location.origin,route:location.pathname+location.search,focus:document.activeElement.tagName,keyboardClosed:visualViewport.height===innerHeight,textAdjust:getComputedStyle(document.documentElement).webkitTextSizeAdjust,outer:scrollY};")
assert v['origin']=='capacitor://b6-reader-fixture.local' and v['keyboardClosed'] and v['focus'] not in ['INPUT','TEXTAREA'] and v['textAdjust'] in ['100%','auto'] and v['outer']==0,v
(E/'retry-preordinary.json').write_text(json.dumps(v,indent=2))
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private/webkit-retry-preordinary'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private/webkit-retry-preordinary-copy.json'),'--quiet'],check=True)
print(json.dumps(v))
