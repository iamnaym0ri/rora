from pathlib import Path
import json,hashlib
p=Path(__file__).resolve().parent
load=lambda name:json.loads((p/name).read_text())
build=load('build.json');assert build['source']=='55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3'
base=load('before-preservation.json');assert base['account']==28 and base['counts']=={'drafts':30,'actions':3,'mutations':0}
assert all(r['state']=='failed' for r in base['rows'] if r['type']=='action')
preservation=[]
for name in ['before-preservation','preinstall-preservation','after-preservation','final-preservation']:
 d=load(name+'.json')
 for k in ['account','counts','journalHash','rows','durable','origin']:assert d[k]==base[k],(name,k)
 assert d['meStatus']==200 and d['durable']['matchesWorking'] and d['visibility']=='visible',name
 for key,value in base['push'].items():
  if name=='after-preservation' and key=='rora.push.installation.v1':assert key not in d['push'];continue
  assert d['push'][key]==value,(name,key)
 assert set(d['push'])==set(base['push'])-({'rora.push.installation.v1'} if name=='after-preservation' else set())
 preservation.append({'checkpoint':name,'at':d['at'],'account':d['account'],'counts':d['counts'],'journalHash':d['journalHash'],'allRowHashesEqual':True,'durableEqual':True,'persistentPushBindingOwnerAndTapsEqual':True,'optionalPushInstallationHintPresent':'rora.push.installation.v1' in d['push'],'allPushHashesEqual':d['push']==base['push'],'authenticatedMeStatus':d['meStatus']})
assert load('before-assets.json')=={'count':160,'matching':160,'mismatches':[]}
assert load('after-assets.json')=={'count':160,'matching':160,'mismatches':[]}
assert load('fixture-absence.json')['fixtureAbsent']
assert load('install.json')['info']['outcome']=='success'
for name in ['installed-ui','final-ui']:
 d=load(name+'.json')
 for k in ['fixtures','fixtureButtons','layers','resume','inert','dialogs','fixtureRequests']:assert d[k]==0,(name,k)
 assert d['viewport']['scale']==1 and d['viewport']['vvHeight']==d['viewport']['height']
 assert not d['bodyOverflow'] and not d['bodyTouchAction'] and not d['htmlOverflow']
assert load('final-ui.json')['path']=='/main/feed'
assert load('final-app-state.json')['state']==4
out={'source':build['source'],'client':build['client'],'build':build,'installedOnceInPlace':True,'replaces':'a422d17433a2a1125c9aa6bf6b311393395c81fc opt-in dev fixture','go':{'ios-build':True,'ios-install':True},'terms':'#548','deployVerified':'#557','assetVerification':load('after-assets.json'),'preservation':preservation,'pushReconciliation':load('push-reconciliation.json'),'fixtureAbsent':True,'modalBundleProof':load('modal-bundle.json'),'installedObservation':load('final-ui.json'),'physicalModalEvidenceCarriedFrom':'#552 exact equal frontend a422d174; all3 native pixels, Close/outside/diagnostic focus','physicalModalInducedThisTurn':False,'realSocialActions':False,'networkSettingChanges':False,'ownerAccepted':False,'verseLaneFilesTouched':[],'verseLaneContact':[],'unresolved':['Server final reconciliation with Android exact-R4 receipt','Owner natural recheck and round3 carried items; no owner acceptance']}
(p/'receipt.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out,indent=2))
