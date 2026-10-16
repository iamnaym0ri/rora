"""Read-only exact-source, lineage, legal, route and evidence verification."""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='e321625bf7ec415829898bb4fd8d0d19c03be805'
PRIOR='2fb0be782b152b83553d5304c053738dc10a3dad'
BASE='8de78a8b100e91055ed02401c9864bdb53af21c2'
NODE=Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def show(path,ref=SOURCE): return git('show',ref+':'+path)
def sha(data): return hashlib.sha256(data).hexdigest()
expected={
 'contracts.md':'79ccc23ed0f6a9ccec519dc56709539fde09afd8f1bdfd94816f6de9382215d4',
 'server/native-replies.md':'1ca263748ef3e9fa3073bf7da75a0c14d5b6823bf5ff9109b9474abd8d05c911',
 'server/evidence/native-replies-tests.txt':'1d7a6a63cc501b450a92af6f74e9a3b6ac263ddacf66bf7dca71140b3d463aa4',
 'server/evidence/native-replies-canonical-baseline.json':'604032ab7977ca4fb5a9e6d77a1dd23c7219391698c15c11ad69076179f1093d',
 'server/evidence/native-replies-legal.json':'9f4eb3c102c31a451bae21142608dc70439ee285a803e430da106f63121905a3',
}
for path,h in expected.items(): assert sha(show('docs/reports/main-batch4/'+path))==h
for c in [BASE,PRIOR]: subprocess.run(['git','merge-base','--is-ancestor',c,SOURCE],cwd=ROOT,check=True)
changed=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
runtime=[p for p in changed if p.startswith('backend-logic/') and not p.startswith('backend-logic/tests/')]
assert runtime==['backend-logic/verseArch/recipes/'+p for p in ['nativeDiscussionReplies.js','readerRoutes.js','readerRuntimeService.js','showcaseRoutes.js','showcaseRuntimeService.js']]
assert not any('migration' in p.lower() or '/sql/' in p for p in changed)
assert all(p.startswith(('backend-logic/verseArch/recipes/','backend-logic/tests/','docs/reports/main-batch4/')) for p in changed)
trees={}
for p in ['rora-frontend','shared','scripts']:
 values=[git('rev-parse',c+':'+p).decode().strip() for c in [BASE,SOURCE,'HEAD']]
 assert len(set(values))==1;trees[p]=values[0]
backend=git('rev-parse',SOURCE+':backend-logic').decode().strip()
assert backend=='8f50339d4b1f4f4c8e5f6dcf9ff1d32bbd4bab7c'
receipt=json.loads(show('docs/reports/main-batch4/server/evidence/native-replies-legal.json'))
for row in receipt['runtimeFiles']: assert sha(show(row['path']))==row['sha256']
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
# Source-route checks supplement, rather than impersonate, the server's Express tests.
for recipe,title in [('reader','Reader'),('showcase','Showcase')]:
 src=show(f'backend-logic/verseArch/recipes/{recipe}Routes.js').decode()
 marker=f'"/:id/{recipe}/works/:workId/discussion/:commentId/replies"'
 i=src.index(marker);route=src[i:src.index('router.post(',i)]
 assert 'requireAuth' in route and f'rateLimit("{recipe}-read", 60, 120)' in route
 assert f'list{title}DiscussionReplies' in route and 'parentId: req.params.commentId' in route
 assert 'limit: req.query.limit, cursor: req.query.cursor' in route
 assert f'sendFailure(res, err, "{recipe}.discussion.replies")' in route
 old=show(f'backend-logic/verseArch/recipes/{recipe}Routes.js',PRIOR).decode()
 # Existing auth/rate/error utilities unchanged; only new read route/import added.
 start=src.index('function rateLimit(');end=src.index('router.get(',start)
 old_start=old.index('function rateLimit(');old_end=old.index('router.get(',old_start)
 assert src[start:end]==old[old_start:old_end]
# Execute only the unchanged historical assertion against immutable Git blobs.
historical_code="""
import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
const refs=['8de78a8b100e91055ed02401c9864bdb53af21c2','2fb0be782b152b83553d5304c053738dc10a3dad','e321625bf7ec415829898bb4fd8d0d19c03be805'];
const test='backend-logic/tests/showcaseCanonicalRuntimeContract.mjs',service='backend-logic/verseArch/recipes/showcaseRuntimeService.js';
const blob=(ref,p)=>execFileSync('git',['show',ref+':'+p],{encoding:'utf8'});
const source=blob(refs[0],test),marker='await check("the read model performs no feed side effects", () => {\\n';
const start=source.indexOf(marker)+marker.length;assert(start>=marker.length);
const fn=new Function('assert','serviceSrc',source.slice(start,source.indexOf('\\n});',start)));
const observations=refs.map(ref=>{assert.equal(blob(ref,test),source);let error;try{fn(assert,blob(ref,service));}catch(e){error={actual:e.actual,expected:e.expected,message:e.message};}assert(error);return{ref,error};});
for(const o of observations)assert.deepEqual(o.error,observations[0].error);
process.stdout.write(JSON.stringify({sameFailure:true,observations}));
"""
historical=json.loads(subprocess.run([str(NODE),'--input-type=module'],input=historical_code,cwd=ROOT,capture_output=True,text=True,check=True).stdout)
recorded=json.loads(show('docs/reports/main-batch4/server/evidence/native-replies-canonical-baseline.json'))
assert [x['error'] for x in historical['observations']]==[x['failure'] for x in recorded['observations']]
assert b'115 passed (115)' in show('docs/reports/main-batch4/server/evidence/native-replies-tests.txt')
run=json.loads((HERE/'runtime-checks.json').read_text());assert run['source']==SOURCE and run['passed'] and run['checkCount']==39 and run['paginationTraversals']==378
result={'recordedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'reviewedCommit':SOURCE,'priorIndependentReview':PRIOR,
 'artifactHashes':expected,'changedPaths':changed,'runtimeFiles':receipt['runtimeFiles'],'backendTree':backend,'unchangedTrees':trees,
 'legal':{'bindings':306,'activationAllowed':False,'allReviewedBindingsEqualCheckedHEAD':True,'changedRuntimeBindings':[]},
 'routes':{'sourceBindingsVerified':2,'existingAuthRateFailureFunctionsUnchanged':True,'independentHTTPRun':False},
 'independentRuntime':{'checks':39,'paginationTraversals':378,'resultSha256':sha((HERE/'runtime-checks.json').read_bytes())},
 'historicalShowcaseAssertion':historical,'serverVitest115IndependentlyRerun':False,
 'harnessCorrection':'First VM check used deepStrictEqual across realm arrays; normalized assertion values and reran. This was a harness failure, not a product failure.',
 'productionPhoneDependencyInstallBuildDeployAccess':False}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':5,'runtimeFiles':5,'checks':39,'paginationTraversals':378,'legalBindings':306,'activationAllowed':False,'historicalAssertionSameFailure':True}))
