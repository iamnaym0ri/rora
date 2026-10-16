"""Exact-source, lineage, contract, legal and attributed-evidence verification.
No live service or device access. Run after review-runtime.mjs.
"""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='59f9d63cee96d30a45591f7d521707f9b9cb038f'
PRIOR='e321625bf7ec415829898bb4fd8d0d19c03be805'
BASE='8de78a8b100e91055ed02401c9864bdb53af21c2'
NODE=Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
SERVICE='backend-logic/roraArch/services/feedShareRecipientsService.js'
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def show(path,ref=SOURCE): return git('show',ref+':'+path)
def sha(data): return hashlib.sha256(data).hexdigest()
expected={
 'contracts.md':'d89334cf2d503fc0ff9092207e9fcb799401ab4a4cc790d2e1f235deda9fb292',
 'server/share-avatars.md':'4c437c864d95452488ef6364aab2d5523d2a4e2d78c401e3f614606c31dac238',
 'server/evidence/share-avatar-media.json':'c4203409dc6a97ad7fcbdea5325ef6474414ad84f2852920d7a94e0be5b0edc6',
 'server/evidence/share-avatars-tests.txt':'1a1514e05fd6a7dadffeb963a0538c3a187fb99793979671743c2a21245c6bbd',
 'server/evidence/share-avatars-revocation.txt':'af560d018ac4bdd8b7ae50926332ce491ead31dbd491e4e9131cafd36fb70255',
 'server/evidence/share-avatars-legal.json':'2860e9edf187b3dee1633b9d4fda290b5e0d2629aae2e6acf407e2d76f700b3d',
}
for p,h in expected.items(): assert sha(show('docs/reports/main-batch4/'+p))==h
for c in [BASE,PRIOR]: subprocess.run(['git','merge-base','--is-ancestor',c,SOURCE],cwd=ROOT,check=True)
changed=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
runtime=[p for p in changed if p.startswith('backend-logic/') and not p.startswith('backend-logic/tests/')]
assert runtime==[SERVICE]
assert all(p==SERVICE or p.startswith(('backend-logic/tests/','docs/reports/main-batch4/')) for p in changed)
assert not any('migration' in p.lower() or '/sql/' in p for p in changed)
subprocess.run(['git','diff','--check',PRIOR,SOURCE],cwd=ROOT,check=True)
trees={}
for p in ['rora-frontend','rora-frontend/ios','shared','scripts']:
 values=[git('rev-parse',c+':'+p).decode().strip() for c in [BASE,SOURCE,'HEAD']]
 assert len(set(values))==1;trees[p]=values[0]
backend=git('rev-parse',SOURCE+':backend-logic').decode().strip()
assert backend=='163db0235fe21e42252b81be4becff2e84f13ab5'
receipt=json.loads(show('docs/reports/main-batch4/server/evidence/share-avatars-legal.json'))
assert receipt['runtimeFiles']==[{'path':SERVICE,'sha256':sha(show(SERVICE))}]
run=json.loads((HERE/'runtime-checks.json').read_text())
assert run['source']==SOURCE and run['prior']==PRIOR and run['passed'] and run['checkCount']==19
assert run['privacyCombinations']==54 and run['paginationPages']==76
for p,h in run['sourceHashes'].items():
 assert sha(show(p))==h
 if p!=SERVICE: assert show(p)==show(p,PRIOR)

# The real eligibility SQL and route remain unchanged. This is source evidence,
# not a fresh runtime-role query or a recreated production schema.
sql_path='docs/reports/feed-batch3-server/proposed-share-contract.sql'
sql=show(sql_path);assert sql==show(sql_path,PRIOR)
for fragment in [b'f.friend_id<>p_user',b'back.user_id=f.friend_id AND back.friend_id=p_user',
 b'account_content_hidden_v1',b'public.user_blocks',b'directMessagePolicy',b'service_role']:
 assert fragment in sql
controller='backend-logic/roraArch/mainController.js'
assert show(controller)==show(controller,PRIOR)
assert b'router.get("/feed/share/recipients", requireAuth, getFeedShareRecipients)' in show(controller)
for p in ['backend-logic/mediaArch/mediaRouter.js','backend-logic/mediaArch/storageObjectStream.js','backend-logic/mediaArch/ownedMedia.js','backend-logic/mediaArch/mediaRestrictions.js']:
 # Gateway/streaming behavior is carried evidence; never represented as re-run.
 assert show(p)==show(p,PRIOR)
helper='backend-logic/tests/helpers/mediaAuthorityFixture.mjs'
assert show(helper,PRIOR).replace(b'eq: () => query,',b'eq: () => query, order: () => query,')==show(helper)

legal_code="""
import assert from 'node:assert/strict';
import {assertLegalArtifactIntegrity} from './shared/legal/releaseGuard.mjs';
const r=assertLegalArtifactIntegrity({verifySources:true});
assert.equal(r.activationAllowed,false);assert.equal(Object.keys(r.sourceBindings).length,306);
process.stdout.write(JSON.stringify({bindings:Object.keys(r.sourceBindings),activationAllowed:false}));
"""
legal=json.loads(subprocess.run([str(NODE),'--input-type=module'],input=legal_code,cwd=ROOT,capture_output=True,text=True,check=True).stdout)
assert not set(changed).intersection(legal['bindings'])
assert not set(git('diff','--name-only','HEAD',SOURCE).decode().splitlines()).intersection(legal['bindings'])
assert b'77 passed (77)' in show('docs/reports/main-batch4/server/evidence/share-avatars-tests.txt')
assert b'4 passed (4)' in show('docs/reports/main-batch4/server/evidence/share-avatars-revocation.txt')
assert b'3 failed | 35 skipped (38)' in show('docs/reports/main-batch4/server/evidence/share-avatars-before.txt')
assert b'9 failed | 68 passed (77)' in show('docs/reports/main-batch4/server/evidence/share-avatars-fixture-before.txt')

media=json.loads(show('docs/reports/main-batch4/server/evidence/share-avatar-media.json'))
assert media['readOnly'] and media['appSessionsReadOrCreated']==media['socialWrites']==0
assert media['runtimeRole']=='service_role' and media['runtimeProfileRead']['succeeded']
profiles={p['userId']:p for p in media['profiles']}
for uid,bytes_,width,height in [(28,60474,736,736),(30,25315,514,483),(54,7837,625,313)]:
 p=profiles[uid];b=p['bytesCheck'];assert p['projection']['sameIdentity'] and p['projection']['approvedOrigin']
 assert b['status']==200 and b['bytes']==bytes_ and b['decoded']=={'width':width,'height':height,'channels':3}
 assert p['references'][0]['source_table']=='user_profiles' and p['references'][0]['source_id']==str(uid) and p['references'][0]['active']
private=profiles[31];assert {p['viewerId']:p['allowed'] for p in private['permissions']}=={None:False,28:True,30:False}
assert 'skipped' in private['bytesCheck']
assert profiles[72]['configured'] is False and profiles[74]['configured'] is False

result={'recordedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'reviewedCommit':SOURCE,'priorIndependentReview':PRIOR,
 'artifactHashes':expected,'changedPaths':changed,'runtimeFiles':receipt['runtimeFiles'],'backendTree':backend,'unchangedTrees':trees,
 'legal':{'bindings':306,'activationAllowed':False,'allReviewedBindingsEqualCheckedHEAD':True,'changedRuntimeBindings':[]},
 'independentRuntime':{'checks':19,'privacyCombinations':54,'simulatedPaginationPages':76,'resultSha256':sha((HERE/'runtime-checks.json').read_bytes())},
 'unchangedAuthoritySource':{'eligibilitySqlSha256':sha(sql),'mainControllerSha256':sha(show(controller))},
 'attributedServerEvidence':{'vitest':77,'revocationVitest':4,'independentlyRerun':False,'publicProfileDecodeIds':[28,30,54],'private31ByteDecode':False},
 'harnessCorrection':'Initial review script had a missing object-closing brace; verifier initially named a nonexistent mediaStreaming.js instead of storageObjectStream.js. Both review-tooling mistakes corrected and rerun; no product change.',
 'productionPhoneDependencyInstallBuildDeployAccess':False}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':6,'runtimeFiles':1,'checks':19,'privacyCombinations':54,'paginationPages':76,'legalBindings':306,'activationAllowed':False}))
