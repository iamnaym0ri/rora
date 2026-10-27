from flow import *
run(I,'screenshot',str(A/'private/ordinary-immediate-preinstall.png'))
assert run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')=='com.rorasocial.app'
assert read("return location.origin==='capacitor://b6-reader-fixture.local'&&visualViewport.height===innerHeight&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName);")
subprocess.run(['xcrun','devicectl','device','install','app','--device','2DC98319-C439-5E32-8993-AB992FE43FB9',str(A/'ordinary.app'),'--json-output',str(E/'ordinary-install.json'),'--quiet'],check=True,timeout=120)
log({'ordinaryActivated':run(I,'activate')});reset_bridge();print('Ordinary installed and activated',flush=True)
