import hashlib,json,os,subprocess
from pathlib import Path
from datetime import datetime,timezone
repo=Path('/home/iamnaym0ri/projects/rora-service-error-r11')
out=Path('/tmp/rora-feed3-release');out.mkdir(exist_ok=True)
evidence=repo/'docs/reports/feed-batch3-release-evidence'
base='718d27d625d889d4d29ff77396d7c0a43f892605'
parent='6cf64d66ff7a945f02c99a13367f34a7d6db6a00'
server='79b56524cfd64e52d574a683a9f42fef4a7175e9'
client='5d8e78da4ccc2918678b1d188a42be6913d9bd04'
env={**os.environ,'GIT_INDEX_FILE':str(out/'reviewed-combined.index')}
def g(*args,input=None):return subprocess.check_output(['git',*args],cwd=repo,env=env,input=input)
def at(ref,path):return g('rev-parse',ref+':'+path).decode().strip()
client_review=json.loads((evidence/'client-review.json').read_text())
server_review=json.loads((evidence/'backend-review.json').read_text())
assert client_review['C']==client and client_review['disposition']=='PASS_SCOPED'
assert server_review['backend']['source']==server and server_review['backend']['disposition']=='PASS_SCOPED'
assert server_review['backend']['sqlSha256']==hashlib.sha256((repo/'docs/reports/feed-batch3-server/proposed-share-contract.sql').read_bytes()).hexdigest()
rows=json.loads((evidence/'client-delta.json').read_text())
g('read-tree',base)
for r in rows:
 assert r['status'] in ['modified','added']
 assert r['path'].startswith(('rora-frontend/src/','docs/reports/feed-batch3/')) or r['path']=='shared/legal/release.json',r['path']
 g('update-index','--add','--cacheinfo','100644',r['sha'],r['path'])
client_tree=g('write-tree').decode().strip()
assert client_tree=='18daf23ea6e68b6e7b025efbeee2247e9e06591b'
assert at(client_tree,'rora-frontend')==client_review['frontend']=='21ff1fa264ff690d8ca5dbef0718e01e0a9a778f'
g('read-tree',parent)
for r in rows:
 if r['path']!='shared/legal/release.json':g('update-index','--add','--cacheinfo','100644',r['sha'],r['path'])
for r in json.loads((evidence/'client-receipt-delta.json').read_text()):
 assert r['path'].startswith('docs/reports/feed-batch3/')
 g('update-index','--add','--cacheinfo','100644',r['sha'],r['path'])
original=json.loads(g('show',base+':shared/legal/release.json'))
client_legal=json.loads(g('show',client_tree+':shared/legal/release.json'))
merged=json.loads(g('show',server+':shared/legal/release.json'))
for m in [client_legal,merged]:
 assert m.keys()==original.keys() and m['sourceBindings'].keys()==original['sourceBindings'].keys()
 for k in m:
  if k!='sourceBindings':assert m[k]==original[k],k
client_bindings=[p for p,v in client_legal['sourceBindings'].items() if original['sourceBindings'][p]!=v]
server_bindings=[p for p,v in merged['sourceBindings'].items() if original['sourceBindings'][p]!=v]
assert set(client_bindings)=={'rora-frontend/src/main/MainShell.jsx','rora-frontend/src/main/sections/FeedSection.jsx'}
assert set(server_bindings)=={'backend-logic/roraArch/mainController.js','backend-logic/roraArch/services/mainContentService.js','backend-logic/roraArch/services/messagingService.js'}
for p in client_bindings:merged['sourceBindings'][p]=client_legal['sourceBindings'][p]
assert len(merged['sourceBindings'])==306 and merged['activationAllowed'] is False
for p,v in merged['sourceBindings'].items():assert hashlib.sha256(g('show',':'+p)).hexdigest()==v,p
raw=(json.dumps(merged,indent=2)+'\n').encode()
blob=g('hash-object','-w','--stdin',input=raw).decode().strip()
g('update-index','--cacheinfo','100644',blob,'shared/legal/release.json')
newpaths=list(evidence.glob('*'))+[repo/'docs/reports/feed-batch3-server/cleared-candidate.md']
for p in newpaths:
 if p.is_file():
  sha=g('hash-object','-w','--stdin',input=p.read_bytes()).decode().strip()
  g('update-index','--add','--cacheinfo','100644',sha,str(p.relative_to(repo)))
tree=g('write-tree').decode().strip()
assert at(tree,'backend-logic')==server_review['backend']['tree']=='42a5b36b0708e8428afd36fa468943a7db7401fe'
assert at(tree,'rora-frontend')==client_review['frontend']
for p in g('ls-tree','--name-only',base).decode().splitlines():
 if p not in ['backend-logic','rora-frontend','shared','docs']:assert at(tree,p)==at(base,p),p
assert g('diff','--name-only',base,tree,'--','shared').decode().splitlines()==['shared/legal/release.json']
for p in ['package.json','package-lock.json','vercel.json','capacitor.config.ts','android','ios']:
 assert at(tree,'rora-frontend/'+p)==at(base,'rora-frontend/'+p),p
assert at(tree,'backend-logic/package.json')==at(base,'backend-logic/package.json')
assert at(tree,'backend-logic/package-lock.json')==at(base,'backend-logic/package-lock.json')
record={'state':'REVIEWED_ASSEMBLY_AWAITING_EXACT_SQL_API_AUTHORIZATION','revision':12,'at':datetime.now(timezone.utc).isoformat(),'client':client,'clientRoot':client_tree,'clientPublication':'106ee3eaf9c76431dc1c4465f943757751ffda08','clientReview':'874a4f6ad24ebd4ed8c87194de2582aa7b65ac19','backendReview':'eff70e901a3863460812113879075031f71336cd','serverSource':server,'parent':parent,'root':tree,'frontend':at(tree,'rora-frontend'),'backend':at(tree,'backend-logic'),'shared':at(tree,'shared'),'legalBlob':blob,'bindingsVerified':306,'clientBindings':client_bindings,'serverBindings':server_bindings,'activationAllowed':False,'nativeDependenciesAdminGuardsPreserved':True,'oldPreparationRootReused':False,'olderClientBackendExcluded':True,'sqlApplied':False,'productionAuthorized':False,'operativeDeviceHandoff':False,'installedBoth':'R11','unaffectedSuitesRepeated':False,'evidence':'Exact matching reviews carried; corrected complete C/root and final frontend/backend/legal/native/settings integrity verified.'}
(out/'assembly.json').write_text(json.dumps(record,indent=2)+'\n')
entries=[]
for line in g('diff','--name-only',parent,tree).decode().splitlines():
 mode,kind,sha=g('ls-tree',tree,'--',line).decode().split()[:3]
 assert kind=='blob'
 entries.append({'path':line,'mode':mode,'type':kind,'sha':sha})
(out/'assembly-publication.json').write_text(json.dumps({'baseTree':g('rev-parse',parent+'^{tree}').decode().strip(),'expectedTree':tree,'parent':parent,'clientParent':client,'entries':entries}))
print(json.dumps(record,indent=2))
