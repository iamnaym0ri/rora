import hashlib,json,subprocess
from pathlib import Path
HERE=Path(__file__).parent
SOURCE='9b58627cc71850960661e893f1dcbdde62f55570'
BASE='8044e7af4f58e2b58dd885aa93c780051d4f28c8'
RECEIPT='d3def3967b33b15ce314012ef963e33c6fae22fd'
PEER='70132ce91ab4231cf6ec973d8f3f53a9342a52be'
server='docs/reports/platform-sweep-2026-10/server/'
artifacts={
'release-2-2-5-call-lifecycle.md':'c7b009f58b03c57e94bac9bfde4be6d461a5efcbbb84c9456aac1e3db8206edd',
'context.md':'181a68062a235a3bdb26eba5954f688b50004c06060d50d9bb8ca52d87520afd',
'contracts/call-lifecycle-225.json':'488b93f5d91a628292a3ff3f2ffb1bd146618b417cca580ed337f710dfea1328',
'findings.json':'5a60feac00665beab94a014b214acf9a1c5052369e4e4a7b716d3f119d7648f4',
'evidence/release-2-2-5-call-lifecycle/checks.json':'05a7500a13325a83355e16093b92d9d6dd7b2ffeb6fd514398ae0b0ebf907db9',
'evidence/release-2-2-5-call-lifecycle/ci-exact-head.json':'445d3dad051f40bab0b04fb330b567bbc4971d3abb435bf2a5c4e77334dd6802',
'evidence/release-2-2-5-call-lifecycle/migration.json':'03504d756dfb6ca8062fbca5c6f1f3ef02ce74a165ce9f28176a97eb7a343a2a',
'evidence/release-2-2-5-call-lifecycle/pgproof.txt':'76263670c759a216e0b232b8587d687d7c074e1fc8d79dd2f8044e1a54ce4fe2',
'evidence/release-2-2-5-call-lifecycle/legal-proof.json':'e59aec0cca9c810c7df5668d03597289c66983bbe92dd26f74ccb96876518175',
'evidence/release-2-2-5-call-lifecycle/peer-freeze.txt':'456b9878dfcdf868931a719a02b46714bd46ec14a9aea414cbb548db0292b49e'}
git=subprocess.Popen(['git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
def blob(ref,path):
 assert not path.startswith('docs/parking')
 git.stdin.write((ref+':'+path+'\n').encode());git.stdin.flush()
 h=git.stdout.readline().split();assert h[1]==b'blob',(ref,path,h)
 b=git.stdout.read(int(h[2]));assert git.stdout.read(1)==b'\n';return b
sha=lambda b:hashlib.sha256(b).hexdigest()
def changed(a,b,*paths):return subprocess.check_output(['git','diff','--name-only',a,b,'--',*paths],text=True).splitlines()
checks=[]
for p,h in artifacts.items():
 got=sha(blob(RECEIPT,server+p));assert got==h,p
 checks.append({'path':server+p,'sha256':got})
manifest=json.loads(blob(SOURCE,'shared/legal/release.json'));old=json.loads(blob(BASE,'shared/legal/release.json'))
assert manifest['activationAllowed'] is False
metadata={k:v for k,v in manifest.items() if k!='sourceBindings'}
assert metadata=={k:v for k,v in old.items() if k!='sourceBindings'}
binding_changes=[]; mismatches=[]
for p,h in manifest['sourceBindings'].items():
 ref=PEER if p.startswith('rora-frontend/') else SOURCE
 assert sha(blob(ref,p))==h,p
 if sha(blob(SOURCE,p))!=h:mismatches.append(p)
 if old['sourceBindings'].get(p)!=h:binding_changes.append(p)
assert len(binding_changes)==7 and len(mismatches)==11
request=json.loads(blob(PEER,'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'))
entries=request['files'];assert len(entries)==24
if isinstance(entries,dict):pairs=((p,e['required']) for p,e in entries.items())
else:pairs=((e['path'],e.get('sha256',e.get('hash'))) for e in entries)
for p,h in pairs:
 assert manifest['sourceBindings'][p]==h and sha(blob(PEER,p))==h,p
migration=json.loads(blob(RECEIPT,server+'evidence/release-2-2-5-call-lifecycle/migration.json'))
for p,h in migration['sha256'].items():assert sha(blob(SOURCE,p))==h,p
product=[p for p in changed(BASE,SOURCE) if not p.startswith('docs/')]
receipt_changed=changed(SOURCE,RECEIPT);assert all(p.startswith('docs/') for p in receipt_changed)
unchanged={k:not changed(BASE,SOURCE,k) for k in ['.github','rora-frontend','admin-portal','embed-worker']}
assert all(unchanged.values())
guards=[]
for p in subprocess.check_output(['git','ls-tree','-r','--name-only',SOURCE],text=True).splitlines():
 if p.endswith('vercel.json'):
  j=json.loads(blob(SOURCE,p));assert j['git']['deploymentEnabled'] is False;guards.append(p)
# The independent fixture executes these exact runtime bytes.
for p in product:
 if p.startswith(('backend-logic/','shared/')):
  assert Path('.b6-builds/server-review-9b58627c',p).read_bytes()==blob(SOURCE,p),p
result={'source':SOURCE,'base':BASE,'receipt':RECEIPT,'peer':PEER,'artifacts':checks,
 'productPaths':product,'receiptDocsOnly':receipt_changed,'bindingsVerified':len(manifest['sourceBindings']),
 'requestedBindingsVerified':len(entries),'changedBindings':binding_changes,'serverOnlyMismatchPaths':mismatches,
 'metadataUnchanged':True,'activationAllowed':False,'unchangedTrees':unchanged,'deployGuardsFalse':guards,
 'migrationHashes':migration['sha256'],'exactRuntimeExtraction':True,
 'priorSqlUnchangedExcept38':all('2026-11-05_38_' in p for p in changed(BASE,SOURCE,'backend-logic/scripts/sql'))}
git.stdin.close();git.wait();(HERE/'inputs-verified.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'artifacts':len(checks),'bindings':result['bindingsVerified'],'requestedBindings':len(entries),'changedBindings':len(binding_changes),'serverMismatches':len(mismatches),'guards':len(guards),'productPaths':len(product)}))
