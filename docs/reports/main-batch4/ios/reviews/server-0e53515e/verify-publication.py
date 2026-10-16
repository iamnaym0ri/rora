"""Independent exact-Git source/publication audit. No application or live service access."""
from pathlib import Path
import hashlib,json,subprocess
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
SOURCE='0e53515ee64ddd0c0135335cfc2b47a028af419f'
PRIOR='6e4473cf7479849635d1fb70916191b49c46709a'
PREFIX='docs/reports/main-batch4/'
PINS={'contracts.md': 'b5172ddacf4395306fea72b05daccbe3e44a907f1ae099dac1424c44709defe0', 'server/look-into-staging.md': '47ecda4472c2278b14a35d8785e42b43944d542ade526b5fc26e2fd1c5aff369', 'server/attachment-contract.json': '4917dd8940bf1c921ef9657e07c3d484e34e72f37db86482524d157bf813638a', 'server/evidence/look-into-staging-verification.json': '61cf37d7ed414f632d834e7bbcf1b9031d68ec0b264445cd26e3572b9a72b1e8', 'server/evidence/look-into-staging-first.txt': '99100b11745841b1868c24d137afd9e9fff88caa3481bd670dfcb218b6ffb9d2', 'server/evidence/look-into-staging-before.txt': 'fa8eed91381010ae7de9e12ff5a4ac20d7570eedd57155f569a11ef156479105', 'index.md': '6746726ecda56ece830e43dbad67c533d1bb1f67238763ef0c8c8096d9f514fb'}
def git(*a):return subprocess.check_output(['git',*a],cwd=ROOT)
def blob(p,c=SOURCE):return git('show',c+':'+p)
def sha(b):return hashlib.sha256(b).hexdigest()
for p,h in PINS.items():assert sha(blob(PREFIX+p))==h,p
git('merge-base','--is-ancestor',PRIOR,SOURCE)
r=json.loads(blob(PREFIX+'server/evidence/look-into-staging-verification.json'))
for p,h in r['inputPins'].items():assert sha(blob(PREFIX+p,PRIOR))==h,p
for field in ['runtimeHashes','artifacts']:
 for p,h in r[field].items():assert sha(blob(p))==h,p
for p in r['preservedPaths']+['backend-logic/package-lock.json','backend-logic/package.json']:
 assert git('rev-parse',SOURCE+':'+p)==git('rev-parse',PRIOR+':'+p),p
runtime=git('diff','--name-only',PRIOR,SOURCE,'--','backend-logic',':!backend-logic/tests').decode().splitlines()
assert set(runtime)==set(r['runtimeHashes']) and len(runtime)==4,runtime
assert git('diff','--name-only',PRIOR,SOURCE,'--','shared').decode().splitlines()==['shared/legal/release.json']
# Exact two registrations and import are the only controller changes.
p='backend-logic/roraArch/mainController.js';old=blob(p,PRIOR).decode();new=blob(p).decode()
lines=new.splitlines(keepends=True)
added=[s for s in lines if s.startswith("router.post('/messages/look-into/:verseKey/threads/:threadId/uploads/")]
assert len(added)==2 and all('requireAuth, rateLimit(' in s for s in added)
assert "authorizeLookIntoMessageUpload, messageUploadTransport.stage('chat'), messageUploadTransport.run(stageLookIntoMessageAttachment)" in added[0]
assert 'getLookIntoMessageAttachmentStatus' in added[1] and 'messageUploadTransport' not in added[1]
new=''.join(s for s in lines if s not in added).replace("import { authorizeLookIntoMessageUpload, stageLookIntoMessageAttachment, getLookIntoMessageAttachmentStatus } from \"./services/lookIntoMessageAttachments.js\";\n",'')
assert new==old
# Resolver body moved byte-for-byte; the remainder changes only imports/block region.
p='backend-logic/roraArch/services/lookIntoService.js';old=blob(p,PRIOR).decode();new=blob(p).decode();access=blob('backend-logic/roraArch/services/lookIntoMessageAccess.js').decode()
start=old.index('function coerceVerseId(');end=old.index('// ─── Helpers',start);moved=old[start:end].strip()
actual=access[access.index('function coerceVerseId('):access.index('// Complete, bounded membership reads.')].strip().replace('export async function resolveLookIntoActor','async function resolveLookIntoActor')
assert actual==moved
old=old[:start]+old[end:]
for line in ['  looksLikeSelfVerseLookInto,\n','  fetchSubAccountUser,\n','  fetchVerseById,\n']:old=old.replace(line,'')
new=new.replace('import { resolveLookIntoActor, assertLookIntoDmSendAllowed } from "./lookIntoMessageAccess.js";\n','')
def without_block(s):
 a=s.index('    // Block check: look up other thread members');b=s.index('    // Media is admitted privately',a);return s[:a]+s[b:]
assert without_block(old)==without_block(new)
# Contracts distinguish file status from future message commit and keep route limits.
contract=json.loads(blob(PREFIX+'server/attachment-contract.json'))
assert contract['targetPerFileBytes']==50000000 and not contract['deployed50MbSupport']
c=contract['lookIntoFileStages'];assert c['contract']=='C-8.2b' and not c['clientAdoptionReady'] and c['commit'] is None and c['messageOperationStatus'] is None
assert not c['uploadIdIsOperationReceipt'] and not c['schemaChange'] and not c['statusRead']['mutates']
assert c['stage']['perFileBytes']==50000000 and c['stage']['maxBodyBytes']==51048576 and c['slots']==[0,1,2]
assert c['blockCheck']=={'maxOtherNativeMembers':1000,'exactCountRequired':True,'ownerBatchSize':100,'onIncomplete':'403 block_check_unavailable','restrictionIsBlock':False}
assert [x['perFileBytes'] for x in contract['transportFoundation']['currentRoutes']]==[12582912,12582912,10485760]
assert contract['mainStagedCommit']==json.loads(blob(PREFIX+'server/attachment-contract.json',PRIOR))['mainStagedCommit']
# Bind every release-manifest entry against its exact candidate blob.
old=json.loads(blob('shared/legal/release.json',PRIOR));new=json.loads(blob('shared/legal/release.json'));ob=old.pop('sourceBindings');nb=new.pop('sourceBindings')
assert old==new and not new['activationAllowed'] and len(ob)==311 and len(nb)==313
changed={p for p,h in nb.items() if ob.get(p)!=h};assert changed==set(runtime)
assert len(set(nb)-set(ob))==2 and len([p for p in ob if ob[p]==nb[p]])==309 and not set(ob)-set(nb)
raw=subprocess.check_output(['git','cat-file','--batch'],input=''.join(SOURCE+':'+p+'\n' for p in nb).encode(),cwd=ROOT);pos=0
for p,h in nb.items():
 end=raw.index(b'\n',pos);header=raw[pos:end].split();assert header[1]==b'blob';size=int(header[2]);assert sha(raw[end+1:end+1+size])==h,p;pos=end+1+size+1
assert pos==len(raw)
run=json.loads((HERE/'runtime-checks.json').read_text());assert run['source']==SOURCE and run['passed'] and run['count']==len(run['tests'])==16 and all(t['pass'] for t in run['tests'])
for p,h in run['sourceHashes'].items():assert sha(blob(p))==h,p
zpath=HERE/'../server-6e4473cf/zod-source-receipt.json';z=json.loads(zpath.read_text());assert sha(zpath.read_bytes())==run['zodReceiptSha256']
assert json.loads(blob('backend-logic/package-lock.json'))['packages']['node_modules/zod']==z['package']
node=str(Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node')
for p in runtime:subprocess.run([node,'--input-type=module','--check'],input=blob(p),check=True,capture_output=True)
assert r['tests']['vitest']==sum(r['tests'][k] for k in ['newStageHttpAuthority','sendAdmissionConsumers','mainStageConsumers'])==150
for name,count in [('first',63),('consumers',48),('main-consumers',39)]:
 assert str(count)+' passed' in blob(PREFIX+'server/evidence/look-into-staging-'+name+'.txt').decode()
assert '55' in blob(PREFIX+'server/evidence/look-into-staging-native-contract.txt').decode()
result={'reviewedSource':SOURCE,'priorReviewedSource':PRIOR,'verdict':'scoped PASS','passed':True,'inputArtifactPins':PINS,'runtimeSourceHashes':r['runtimeHashes'],'syntaxCheckedRuntimeModules':4,
 'trees':{p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','shared','rora-frontend','rora-frontend/ios','infra','embed-worker']},'unchangedPaths':r['preservedPaths'],
 'controllerOnlyTwoAdditiveRoutes':True,'actorResolverMovedUnchanged':True,'legacyServiceOtherPathsUnchanged':True,'mainStagedCommitContractUnchanged':True,
 'independentChecks':{'cases':16,'receiptSha256':sha((HERE/'runtime-checks.json').read_bytes()),'harnessSha256':sha((HERE/'review-runtime.mjs').read_bytes()),'zodVersion':z['package']['version'],'zodIntegrity':z['package']['integrity'],'dependencyInstalled':False,'realHttpOrDatabase':False,
 'legacyBlockRegions':{'method':'Exact block-check statement regions extracted from each revision; unchanged surrounding send pipeline not executed. Synthetic read errors.','beforeSourceHash':sha(blob('backend-logic/roraArch/services/lookIntoService.js',PRIOR)),'afterSourceHash':sha(blob('backend-logic/roraArch/services/lookIntoService.js')),'beforeStatuses':[200,200],'afterStatuses':[403,403]}},
 'legal':{'bindings':313,'allHashesMatch':True,'newBindings':2,'refreshedBindings':2,'unchangedBindings':309,'otherManifestFieldsUnchanged':True,'activationAllowed':False},
 'attributedServerTests':{'total':150,'rerun':False,'stageHttpAuthority':63,'sendAdmissionConsumers':48,'mainStageConsumers':39,'nativeIdentityAssertions':55,'prechangeFailures':2},
 'limits':['Canonical membership/lifecycle persistence and storage/auth boundaries are synthetic. No live permission, transaction, HTTP, media playback, provider or phone proof.','Legacy block checks were executed as extracted regions, not full send handlers. No message sent.','C-8.2b file-only; native commit/message recovery, Hub, matching release dependencies and candidate phone acceptance remain open.','No runtime edit, dependency install, phone, production read/write, migration, build, install or deploy.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':7,'runtimeFiles':4,'independentCases':16,'legalBindings':313,'activationAllowed':False}))
