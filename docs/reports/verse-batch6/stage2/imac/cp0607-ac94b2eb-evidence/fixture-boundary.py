from phone import *
import sys
name=sys.argv[1]
run(I,'screenshot',str(A/'private'/(name+'.png')))
assert run(I,'app-state')['state']==4
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')
assert active=='com.rorasocial.app',active
v=read("return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,fixture:!!(window.__B6_DEVICE_FIXTURE__||window.__CP0607_FIXTURE__||window.__CP05_FIXTURE__),keyboard:visualViewport.height<innerHeight,focus:document.activeElement?.tagName};")
assert v['origin']=='capacitor://b6-reader-fixture.local' and v['fixture'] and not v['keyboard'],v
v['nativeForegroundRora']=True
(E/(name+'-screen.json')).write_text(json.dumps(v,indent=2)+'\n')
dest=A/'private'/('webkit-'+name)
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(dest),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--quiet'],check=True)
out=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'verify-storage-copy.py'),str(dest)],text=True)
(E/(name+'-real-origin.json')).write_text(out)
print(json.dumps({'boundary':name,'foreground':active,'fixture':True,'realOriginPreserved':True}))
