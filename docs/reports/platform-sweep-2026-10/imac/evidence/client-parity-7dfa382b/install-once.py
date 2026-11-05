from phone import *
from pathlib import Path
assert not (E/'install-attempt.json').exists(), 'Already attempted; inspect result, never replay'
p=read(Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text())
(E/'preinstall-preservation.json').write_text(json.dumps(p,indent=2)+'\n')
base=json.loads((E/'initial-preservation.json').read_text())
assert p['account']==28 and p['meStatus']==200 and p['dialogs']==0 and p['focus']=='BODY' and p['path']=='/main/feed'
assert p['rows']==base['rows'] and p['journalHash']==base['journalHash'] and p['durable']['matchesWorking'] and p['push']==base['push']
run(I,'screenshot',str(A/'private/preinstall.png'))
assert run(I,'app-state')['state']==4
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10))['value']['bundleId']
assert active=='com.rorasocial.app', 'Another app/prompt: no installation'
app=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-7dfa382b/DerivedData/Build/Products/Debug-iphoneos/App.app')
(E/'install-attempt.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'client':'7dfa382b983809ab185d643ccb4bc4066b3ffba0','native':'35b27392b4df3f7147fbccf2111988492968991c','zipSha256':json.loads((E/'signed-build.json').read_text())['zipSha256']},indent=2)+'\n')
r=subprocess.run(['xcrun','devicectl','device','install','app','--device','2DC98319-C439-5E32-8993-AB992FE43FB9','--json-output',str(E/'install-receipt.json'),str(app)],capture_output=True,text=True,timeout=55)
(A/'private/install.log').write_text(r.stdout+r.stderr)
print('in-place install exit',r.returncode)
assert r.returncode==0, 'Install failed; inspect saved log'
print(json.dumps(run(I,'activate')))
