from phone import *
run(I,'screenshot',str(A/'private/preinstall.png'))
assert run(I,'app-state')['state']==4
v=read((E/'preservation.js').read_text())
assert v['account']==28 and v['meStatus']==200 and v['path']=='/main/feed' and v['dialogs']==0 and v['focus']=='BODY'
assert v['viewport']['vvHeight']==v['viewport']['height']
old=json.loads((E/'preservation-before.json').read_text())
assert v['journalHash']==old['journalHash'] and v['rows']==old['rows'] and v['push']==old['push']
(A/'private/preservation-preinstall.json').write_text(json.dumps(v,indent=2))
(E/'preservation-preinstall.json').write_text(json.dumps(v,indent=2))
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private/webkit-preinstall'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private/webkit-preinstall-copy.json'),'--quiet'],check=True)
print(json.dumps({'account':v['account'],'counts':v['counts'],'at':v['at'],'journalHash':v['journalHash'],'path':v['path'],'ready':True}))
