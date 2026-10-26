from phone import *
run(I,'screenshot',str(A/'private'/'before-ordinary-restore.png'))
assert run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')=='com.rorasocial.app'
v=read("return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__CP04_FIXTURE__,operations:window.__CP04_FIXTURE__?.operations(),focus:document.activeElement.tagName,keyboard:visualViewport.height<innerHeight,heading:document.querySelector('.cp-task-heading h2')?.textContent};")
assert v['origin']=='capacitor://b6-reader-fixture.local' and v['fixture'] and not v['keyboard'] and not v['operations'],v
(E/'fixture-before-restore.json').write_text(json.dumps(v,indent=2)+'\n')
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private'/'webkit-before-restore'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private'/'webkit-before-restore-copy.json'),'--quiet'],check=True)
r=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'verify-storage-copy.py')],text=True)
(E/'preservation-before-restore.json').write_text(r);print(r)
