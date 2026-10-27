from flow import *
dismiss()
run(I,'screenshot',str(A/'private'/'ordinary-preinstall-native.png'))
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')
assert active=='com.rorasocial.app' and run(I,'app-state')['state']==4
state=read("return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,visibility:document.visibilityState,outer:scrollY,keyboardOpen:visualViewport.height<innerHeight,focus:document.activeElement?.tagName};")
assert state['origin']=='capacitor://b6-reader-fixture.local' and not state['keyboardOpen'] and state['focus'] not in ['INPUT','TEXTAREA']
state.update(nativeForeground=active,ownFixtureAtSafeStoppingPoint=True,ownerUseObserved=False)
(E/'ordinary-preinstall-state.json').write_text(json.dumps(state,indent=2)+'\n')
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private'/'webkit-before-restore'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private'/'webkit-before-restore-copy.json'),'--quiet'],check=True)
print(json.dumps(state))
