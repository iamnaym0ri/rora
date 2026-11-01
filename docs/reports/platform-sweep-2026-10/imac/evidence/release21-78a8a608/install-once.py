from phone import *
receipt=E/'install-receipt.json'
assert not receipt.exists(), 'Install already attempted; inspect receipt instead of retrying'
p=json.loads((E/'preinstall-preservation.json').read_text())
assert p['account']==28 and p['meStatus']==200 and p['dialogs']==0 and p['focus']=='BODY' and p['path']=='/main/feed'
baseline=json.loads((E/'initial-preservation.json').read_text())
assert p['rows']==baseline['rows'] and p['journalHash']==baseline['journalHash'] and p['durable']['matchesWorking']
run(I,'screenshot',str(A/'private/preinstall.png'))
assert run(I,'app-state')['state']==4
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10))['value']['bundleId']
assert active=='com.rorasocial.app',active
app=A/'DerivedData/Build/Products/Debug-iphoneos/App.app'
r=subprocess.run(['xcrun','devicectl','device','install','app','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--json-output',str(receipt),str(app)],capture_output=True,text=True)
(A/'source/install.log').write_text(r.stdout+r.stderr)
print('in-place install:',r.returncode)
assert r.returncode==0,r.stderr
print(json.dumps(run(I,'activate')))
