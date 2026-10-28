from phone import *
import sys
name=sys.argv[1]
run(I,'screenshot',str(A/'private'/(name+'.png')))
assert run(I,'app-state')['state']==4
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')
assert active=='com.rorasocial.app',active
v=read((E/'preservation.js').read_text())
assert v['account']==28 and v['meStatus']==200 and v['path'] in ['/main/feed','/profile/iamnaym0ri'] and v['dialogs']==0 and v['focus']=='BODY',v
assert v['viewport']['vvHeight']==v['viewport']['height']
(E/(name+'.json')).write_text(json.dumps(v,indent=2)+'\n')
subprocess.run(['xcrun','devicectl','device','copy','from','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--source','Library/WebKit','--destination',str(A/'private'/('webkit-'+name)),'--domain-type','appDataContainer','--domain-identifier','com.rorasocial.app','--json-output',str(A/'private'/('webkit-'+name+'-copy.json')),'--quiet'],check=True)
print(json.dumps({'name':name,'account':v['account'],'counts':v['counts'],'at':v['at'],'journalHash':v['journalHash'],'path':v['path'],'ready':True}))
