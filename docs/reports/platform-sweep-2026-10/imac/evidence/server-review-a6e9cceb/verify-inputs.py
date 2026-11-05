import hashlib,json,subprocess
from pathlib import Path
HERE=Path(__file__).parent
SOURCE='a6e9cceba7fad9784e489aa97193cf8bfaa54f28'
BASE='9b58627cc71850960661e893f1dcbdde62f55570'
RECEIPT='16e93db74c018617f2d271275f9034e71b9dc10f'
PEER='70132ce91ab4231cf6ec973d8f3f53a9342a52be'
server='docs/reports/platform-sweep-2026-10/server/'
artifacts={'context.md': '5255879786ab878d37f1357e0d3152244cfe4de24ed8f8c167e045e08f6a1c24', 'release-2-2-5-call-review.md': '021bdc2590c7d92f0f740f7d8ca4933990b07137869214da729f0733e36ac8f1', 'findings.json': '428fcbe01c5aa16492492a90afcd155864a7bc1c9103a444731286f722562484', 'evidence/release-2-2-5-call-review/migration.json': '1fe51c00de20090338ad95779f11b48b723eb1d7ff1755a3e3fe9385cd43a5d4', 'evidence/release-2-2-5-call-review/ci-exact-head.json': '2d95e073d30588c097fbff8c4c8ead354d9d632d02709ccb5c47ccad6f168b5a', 'evidence/release-2-2-5-call-review/ci-disposition.json': '2de75de0b9aeb61738db4aa2e8fc77145a892130e5722b77a2200adddc50153f', 'evidence/release-2-2-5-call-review/pgproof.txt': 'a8cd8f0147aba7e80a8c026b09b4f865db85d335d66efa712cf2754adc37b5b9'}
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
assert manifest['sourceBindings'].keys()==old['sourceBindings'].keys()
metadata={k:v for k,v in manifest.items() if k!='sourceBindings'}
assert metadata=={k:v for k,v in old.items() if k!='sourceBindings'}
binding_changes=[]; mismatches=[]
for p,h in manifest['sourceBindings'].items():
 ref=PEER if p.startswith('rora-frontend/') else SOURCE
 assert sha(blob(ref,p))==h,p
 if sha(blob(SOURCE,p))!=h:mismatches.append(p)
 if old['sourceBindings'].get(p)!=h:binding_changes.append(p)
assert len(binding_changes)==1 and len(mismatches)==11
request=json.loads(blob(PEER,'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'))
entries=request['files'];assert len(entries)==24
if isinstance(entries,dict):pairs=((p,e['required']) for p,e in entries.items())
else:pairs=((e['path'],e.get('sha256',e.get('hash'))) for e in entries)
for p,h in pairs:
 assert manifest['sourceBindings'][p]==h and sha(blob(PEER,p))==h,p
migration=json.loads(blob(RECEIPT,server+'evidence/release-2-2-5-call-review/migration.json'))
for p,h in migration['sha256'].items():assert sha(blob(SOURCE,p))==h,p
assert all('2026-11-05_39_' in p for p in changed(BASE,SOURCE,'backend-logic/scripts/sql'))
assert not changed(BASE,SOURCE,'backend-logic/package.json','backend-logic/package-lock.json')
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
  assert Path('.b6-builds/server-review-a6e9cceb',p).read_bytes()==blob(SOURCE,p),p
result={'source':SOURCE,'base':BASE,'receipt':RECEIPT,'peer':PEER,'artifacts':checks,
 'productPaths':product,'receiptDocsOnly':receipt_changed,'bindingsVerified':len(manifest['sourceBindings']),
 'requestedBindingsVerified':len(entries),'changedBindings':binding_changes,'serverOnlyMismatchPaths':mismatches,
 'metadataUnchanged':True,'activationAllowed':False,'unchangedTrees':unchanged,'deployGuardsFalse':guards,
 'migrationHashes':migration['sha256'],'exactRuntimeExtraction':True,
 'priorSqlUnchangedExcept39':all('2026-11-05_39_' in p for p in changed(BASE,SOURCE,'backend-logic/scripts/sql'))}
git.stdin.close();git.wait();(HERE/'inputs-verified.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'artifacts':len(checks),'bindings':result['bindingsVerified'],'requestedBindings':len(entries),'changedBindings':len(binding_changes),'serverMismatches':len(mismatches),'guards':len(guards),'productPaths':len(product)}))
