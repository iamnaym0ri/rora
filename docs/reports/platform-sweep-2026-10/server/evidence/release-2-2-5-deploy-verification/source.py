"""Git-blob identity checks only; never executes operator scripts or reads credentials."""
import datetime, hashlib, json, os, pathlib, re, subprocess
OUT = pathlib.Path(__file__).parent
R = 'ddfbe34e8a03efd6bb8284e139cfc19375f7c678'
API = '868614a3c9e0fd38f6a840324501eeb134aa8393'
WEB = '9f9cb21075d0e6c768a476b542d782cb301e5328'
RECEIPT = 'c9f168872788876c62354c691bb503ab2969e988'
PREFIX = 'docs/reports/platform-sweep-2026-10/server/'
def git(*args): return subprocess.check_output(['git', *args])
def blob(ref, path): return git('show', ref + ':' + path)
def digest(b): return hashlib.sha256(b).hexdigest()
def doc(ref, path): return json.loads(blob(ref, path))
supplied = {
 'context.md':'6ed96805e74d4be0a2faad302c603d54e6a403b12ca7b5f9512dee532e4c7c57',
 'evidence/release-2-2-5-release-assembly/assembly-inputs.json':'6bc13121311cc76b0b23de4ab2c79f994e3cb412e0589bbb0a8dd24c2fb0a6bf',
 'evidence/release-2-2-5-release-assembly/local-checks.json':'463210ad55db48df8bd20fdf721de74501a106cd0341cf3a69b3e4bef5044502',
 'evidence/release-2-2-5-release-assembly/read-ci.mjs':'13439111d251a1529994c17d26a8e90674ebdc5b8caedc682c90a948385d0880',
 'evidence/release-2-2-5-release-assembly/reconciliation-carry.json':'8bfb048cfe16129be6719f4a71752acb0dd628de08643decb6895e25255560b3',
 'evidence/release-2-2-5-release-assembly/source-scan.json':'9475800b67cf5962acfd787f3082faa465b7afbc3d7ef491d1b7c42fee9f297f',
 'release-2-2-5-release-assembly.md':'f8cf3f34b2645ca0f40c7e6516ef6293da4d8f78893917325dcf04e4db72516e',
 'release-proposal-2-2-5.md':'ec287168dd975bd05924e0ea9d79698afe3b58cb6730cb136b584d70025eee60'}
artifacts = [{'path':PREFIX+p,'expected':h,'sha256':digest(blob(R,PREFIX+p))} for p,h in supplied.items()]
for a in artifacts: a['pass'] = a['sha256'] == a['expected']
release = doc(API,'shared/legal/release.json')
old = doc(R,'shared/legal/release.json')
bindings = [{'path':p,'sha256':digest(blob(API,p)),'expected':h} for p,h in release['sourceBindings'].items()]
for b in bindings: b['pass'] = b['sha256'] == b['expected']
changed = [p for p,h in release['sourceBindings'].items() if old['sourceBindings'].get(p)!=h]
legal = {'count':len(bindings),'activationAllowed':release['activationAllowed'],'mismatches':[b for b in bindings if not b['pass']], 'changedBindingsSinceAssembly':changed,'nonBindingMetadataUnchanged':{k:v for k,v in release.items() if k!='sourceBindings'}=={k:v for k,v in old.items() if k!='sourceBindings'},'catalogUnchanged':blob(API,'shared/legal/catalog.json')==blob(R,'shared/legal/catalog.json')}
sqlpaths=git('ls-tree','-r','--name-only',API,'backend-logic/scripts/sql').decode().splitlines()
applied=doc(RECEIPT,PREFIX+'evidence/release-2-2-5-application/apply/summary.json')
applied.append({'number':42,'sha256':'51fe31f5e9650c7a833bdabedd65b5d6d4ce4e50f93822ec2272b2f3be7b2269','rollbackSha256':'8ed93aa84640d1d5c2f724d61ee4f9b1c961d070693f133c8fb7d0fe1bcd4633'})
migrations=[]
for m in applied:
 paths=[p for p in sqlpaths if re.search(r'PLATFORM_SWEEP_.*_'+str(m['number'])+r'_',p)]
 for p in paths:
  expected=m['rollbackSha256'] if p.endswith('.rollback.sql') else m['sha256']
  actual=digest(blob(API,p));migrations.append({'number':m['number'],'path':p,'sha256':actual,'expected':expected,'pass':actual==expected})
prior=[]
for p in sqlpaths:
 match=re.search(r'PLATFORM_SWEEP_\d{4}-\d{2}-\d{2}_(\d+)_',p)
 if match and 5<=int(match[1])<=30:
  prior.append({'path':p,'pass':blob(API,p)==blob('77f4db665eb4de6f95fadad6780ce5315615ce01',p)})
components=[]
for path in ['rora-frontend','embed-worker','shared/legal/catalog.json']:
 components.append({'path':path,'assembly':git('rev-parse',R+':'+path).decode().strip(),'web':git('rev-parse',WEB+':'+path).decode().strip(),'api':git('rev-parse',API+':'+path).decode().strip()})
 for_check=components[-1];for_check['pass']=len({for_check['assembly'],for_check['web'],for_check['api']})==1
ancestry=[]
for a,b in [(R,WEB),(WEB,API),(API,RECEIPT)]:
 ancestry.append({'ancestor':a,'descendant':b,'pass':subprocess.run(['git','merge-base','--is-ancestor',a,b],check=False).returncode==0})
receipts=[]
names=[PREFIX+'evidence/release-2-2-5-application.md',PREFIX+'evidence/release-2-2-5-canonical-erasure-application.md']
paths=['docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/apply/verify-41.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/p0/schema-before.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/catalog-after.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/d066-after-sweep.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/sweep-pass.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/completion-gate.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/rail-final.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/rollback-after-deploy.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/health-final.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/deploy/worker-capabilities.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/web/verification.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/smoke/completion-gate.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/smoke/ledger.jsonl', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-canonical-erasure-application/transport-after.json', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/tools/migration-common.mjs', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/smoke/common.mjs', 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application/web/identity.json']
paths += names + [PREFIX+'evidence/release-2-2-5-application/apply/'+p for p in ['summary.json','verify-31.json','verify-40.json']]
paths += [PREFIX+'evidence/release-2-2-5-canonical-erasure-application/pin-trigger-observations.jsonl']
for p in sorted(set(paths)): receipts.append({'source':RECEIPT,'path':p,'sha256':digest(blob(RECEIPT,p))})
runtime=[]
for n in [31,40,41]:
 d=doc(RECEIPT,PREFIX+f'evidence/release-2-2-5-application/apply/verify-{n}.json')
 runtime.append({'number':n,'proof':'CARRIED operator runtime read','runtime':d['runtime']})
runtime.append({'number':42,'proof':'CARRIED operator runtime read','runtime':doc(RECEIPT,PREFIX+'evidence/release-2-2-5-canonical-erasure-application/d066-after-sweep.json')})
env={**os.environ,'SSH_AUTH_SOCK':'/home/iamnaym0ri/.ssh/rora-agent.sock'}
refs=subprocess.check_output(['git','ls-remote','origin','refs/heads/main','refs/heads/prod-pin','refs/heads/server/platform-sweep-22-r','refs/heads/server/platform-sweep-225-del-r'],env=env).decode().splitlines()
remote={line.split()[1]:line.split()[0] for line in refs}
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'releaseSource':R,'apiSource':API,'workerWebSource':WEB,'suppliedArtifacts':artifacts,'legal':legal,'migrations':migrations,'prior05Through30SourceFiles':prior,'components':components,'ancestry':ancestry,'receiptManifest':receipts,'runtimeD066':runtime,'remoteRefs':remote}
out['pass']=all(x['pass'] for group in [artifacts,bindings,migrations,prior,components,ancestry] for x in group) and len(migrations)==24 and len(bindings)==357 and not release['activationAllowed'] and legal['nonBindingMetadataUnchanged'] and legal['catalogUnchanged'] and remote['refs/heads/prod-pin']==API and remote['refs/heads/main']=='b4642c052118e47f296f9373b494e0deb673d1ae'
(OUT/'source.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({'pass':out['pass'],'artifacts':len(artifacts),'bindings':len(bindings),'migrations':len(migrations),'priorFiles':len(prior),'changedBindings':changed,'runtimeD066':[x['number'] for x in runtime]}))
raise SystemExit(0 if out['pass'] else 1)
