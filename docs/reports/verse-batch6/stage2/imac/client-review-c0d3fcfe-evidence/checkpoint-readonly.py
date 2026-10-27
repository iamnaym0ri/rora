from phone import *
# No native input, activation, install, or retry. Snapshot only while XCTest blocks.
v=read((E/'preservation.js').read_text())
assert v['account']==28 and v['meStatus']==200 and v['path']=='/main/feed'
old=json.loads((E/'carried-preservation.json').read_text())
for k in ['journalHash','rows','push','counts']:assert v[k]==old[k],k
assert v['durable']['matchesWorking']
(E/'preservation-checkpoint.json').write_text(json.dumps(v,indent=2)+'\n')
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private/webkit-checkpoint'),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private/webkit-checkpoint-copy.json'),'--quiet'],check=True)
print(json.dumps({'account':v['account'],'path':v['path'],'counts':v['counts'],'journalHash':v['journalHash'],'rowsPushDurableUnchanged':True}))
