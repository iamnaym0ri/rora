import hashlib,json,subprocess
from pathlib import Path
HERE=Path(__file__).parent
SOURCE='c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e'
BASE='a6e9cceba7fad9784e489aa97193cf8bfaa54f28'
RECEIPT='8416e5e4a605a3e186ff5fb9d7659f31a63fa1f8'
PEER='99c751c4a103304497535f0375abab347ddc1188'
server='docs/reports/platform-sweep-2026-10/server/'
artifacts={'release-2-2-5-text-receipt.md': 'df72adb3a5531bdc8689ecc38c2355a3ee960f257ee3d867c2218be26c8b3896', 'context.md': '9c4502e3ff12b49ca1a8f7a8d900ba4c433a4e8a8c7ec24c33aeee0841b68577', 'contracts/text-post-receipt-225.json': 'eb4f186b7d500cd4445f61495fd0ae272cf0928c16cd0616ad41a05253ad7284', 'evidence/release-2-2-5-text-receipt/migration.json': '0b56a08eeb08fc2b51db1538c23f865e1867c273d4691e0365e8031b38a3d5b4', 'evidence/release-2-2-5-text-receipt/ci-exact-head.json': 'facdbf25b843709e13daeef5b27c94f4f92faa43033317985db76e0fd6a23fe5', 'backend-logic/tests/fixtures/textPostReceipt225.json': 'e95f0f6680df991f9eba8a0a8bd941de0b6ec61b605418b766ac6e24bcb4e4e3'}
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
 path=p if p.startswith('backend-logic/') else server+p
 got=sha(blob(RECEIPT,path));assert got==h,p
 checks.append({'path':path,'sha256':got})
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
assert len(binding_changes)==3 and len(mismatches)==11
request=json.loads(blob(PEER,'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'))
entries=request['files'];assert len(entries)==24
if isinstance(entries,dict):pairs=((p,e['required']) for p,e in entries.items())
else:pairs=((e['path'],e.get('sha256',e.get('hash'))) for e in entries)
for p,h in pairs:
 assert manifest['sourceBindings'][p]==h and sha(blob(PEER,p))==h,p
migration=json.loads(blob(RECEIPT,server+'evidence/release-2-2-5-text-receipt/migration.json'))
migrationHashes={e['path']:e['sha256'] for e in migration['files']}
for p,h in migrationHashes.items():assert sha(blob(SOURCE,p))==h,p
assert all('2026-11-05_40_' in p for p in changed(BASE,SOURCE,'backend-logic/scripts/sql'))
assert not changed(BASE,SOURCE,'backend-logic/package.json','backend-logic/package-lock.json')
product=[p for p in changed(BASE,SOURCE) if not p.startswith('docs/')]
receipt_changed=changed(SOURCE,RECEIPT);assert all(p.startswith('docs/') for p in receipt_changed)
unchanged={k:not changed(BASE,SOURCE,k) for k in ['.github','rora-frontend','admin-portal','embed-worker']}
assert all(unchanged.values())
assert not changed(BASE,SOURCE,'backend-logic/roraArch/services/callService.js','backend-logic/roraArch/services/callWebhook.js')
guards=[]
for p in subprocess.check_output(['git','ls-tree','-r','--name-only',SOURCE],text=True).splitlines():
 if p.endswith('vercel.json'):
  j=json.loads(blob(SOURCE,p));assert j['git']['deploymentEnabled'] is False;guards.append(p)
# The independent fixture executes these exact runtime bytes.
for p in product:
 if p.startswith(('backend-logic/','shared/')):
  assert Path('.b6-builds/server-review-c6294d6f',p).read_bytes()==blob(SOURCE,p),p
result={'source':SOURCE,'base':BASE,'receipt':RECEIPT,'peer':PEER,'artifacts':checks,
 'productPaths':product,'receiptDocsOnly':receipt_changed,'bindingsVerified':len(manifest['sourceBindings']),
 'requestedBindingsVerified':len(entries),'changedBindings':binding_changes,'serverOnlyMismatchPaths':mismatches,
 'metadataUnchanged':True,'activationAllowed':False,'unchangedTrees':unchanged,'deployGuardsFalse':guards,
 'migrationHashes':migrationHashes,'exactRuntimeExtraction':True,
 'priorSqlUnchangedExcept40':all('2026-11-05_40_' in p for p in changed(BASE,SOURCE,'backend-logic/scripts/sql'))}
git.stdin.close();git.wait();(HERE/'inputs-verified.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'artifacts':len(checks),'bindings':result['bindingsVerified'],'requestedBindings':len(entries),'changedBindings':len(binding_changes),'serverMismatches':len(mismatches),'guards':len(guards),'productPaths':len(product)}))
