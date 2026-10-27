from phone import *
subprocess.run(['xcrun','devicectl','device','info','lockState','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--json-output',str(A/'private/before-ordinary-lock.json'),'--quiet'],check=True)
assert not json.loads((A/'private/before-ordinary-lock.json').read_text())['result']['passcodeRequired']
assert run(I,'app-state')['state']==4
run(I,'screenshot',str(A/'private/before-ordinary.png'))
v=read("return {origin:location.origin,path:location.pathname,focus:document.activeElement.tagName,dialogs:document.querySelectorAll('[role=dialog]').length,viewport:visualViewport.height,scale:visualViewport.scale,fixture:!!window.__B6_DEVICE_FIXTURE__};")
assert v['fixture'] and v['origin']=='capacitor://b6-reader-fixture.local' and v['dialogs']==0 and v['viewport']==896 and v['scale']==1
(A/'private/before-ordinary-ui.json').write_text(json.dumps(v));print(v)
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private/webkit-before-restore'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private/webkit-copy.json'),'--quiet'],check=True)
out=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'verify-storage-copy.py')],text=True)
(E/'preservation-before-restore.json').write_text(out);v=json.loads(out);print({'copiedOrdinaryJournalUnchanged':v['allRowsUnchangedByExactWholeJournal'],'counts':v['counts']})
