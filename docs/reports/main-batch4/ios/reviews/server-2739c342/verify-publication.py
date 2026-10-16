"""Independent offline audit of the exact partial publication and test receipt.
Does not run the production collector, install dependencies, or modify a schema.
"""
from pathlib import Path
import datetime, hashlib, json, subprocess

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='2739c3428e54a94cfb33c2b6cf9633c10a312d5f'
PRIOR='99b30458b3574cf52412f2976a231bba22259b4c'
R12='8de78a8b100e91055ed02401c9864bdb53af21c2'
WORKER='ae7211531cbbd0205b60b13a9c6245eec07c8f5f'
PREFIX='docs/reports/main-batch4/'
PINS={
 'contracts.md':'41637d4258154b17e9b690e5bacaada67797bf04ed7235748b550e7328c9a65e',
 'server/attachment-limits.md':'c7ef56e6933811003a142e08df1ae4344fc48bc115dc38c546e3dc6e04795cf9',
 'server/attachment-contract.json':'c94f8b251063d93354fcb18d119108289d5924f4765d168d84cda17ec90fc394',
 'server/evidence/attachment-limits-verification.json':'516fb79b6056dd4c6549887d926ffe687f79c51cf11c797bfe267b689965ebd1',
 'server/evidence/attachment-limits-live.json':'35f77b945d4f794c2d6f566a45664618a37b3e79d47ca3a1bcfc26d9bb11406c',
 'server/evidence/attachment-limits-tests.txt':'9920ce01b436d377fa0332b14413d8b2f1531388ef9c89d62eef1524eaf561f6',
 'server/evidence/attachment-limits-legal.json':'a972851f4fd57501cf346b6dc0510af3ee2e8768843a88dbdb75385ad6fc8a1b',
}
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def blob(p,c=SOURCE):return git('show',c+':'+p)
def sha(b):return hashlib.sha256(b).hexdigest()
def doc(p):return json.loads(blob(PREFIX+p))
for p,h in PINS.items():assert sha(blob(PREFIX+p))==h,p
for c in [R12,PRIOR]:subprocess.run(['git','merge-base','--is-ancestor',c,SOURCE],cwd=ROOT,check=True)
paths=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
runtime=[p for p in paths if not p.startswith(PREFIX)]
assert runtime==['backend-logic/middlewares/multer.js']
subprocess.run(['git','diff','--check',PRIOR,SOURCE],cwd=ROOT,check=True)
trees={p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','rora-frontend','rora-frontend/ios','shared','infra','scripts','embed-worker']}
assert trees['backend-logic']=='712fc6fe00b52a9da43b64e9a01651e84bb6fda6'
for p in trees:
 if p!='backend-logic':assert trees[p]==git('rev-parse',PRIOR+':'+p).decode().strip()
audit=doc('server/evidence/attachment-limits-verification.json')
assert len(audit['sourceHashes'])==32
for p,h in audit['sourceHashes'].items():assert sha(blob(p))==h,p
for p,h in audit['inputArtifacts'].items():assert sha(blob(p,PRIOR))==h
for p,h in audit['receiptHashes'].items():assert sha(blob(PREFIX+'server/evidence/'+p))==h,p
assert audit['implementation']=='b833dbdb462cc622fdb4cca3a68bc159527d3942'
for p,h in audit['trees'].items():assert trees[p]==h

contract=doc('server/attachment-contract.json');assert contract['deployed50MbSupport'] is False
assert contract['targetPerFileBytes']==50000000 and contract['inclusive'] is True
assert contract['status']=='target-decided-implementation-and-release-pending'
for surface,count,current,aggregate in [('mainAndLookIntoDm',3,12582912,150000000),('lookIntoChannelHub',1,10485760,50000000)]:
 s=contract['surfaces'][surface];assert (s['maxFiles'],s['currentPerFileBytes'],s['targetSelectedFileAggregateBytes'])==(count,current,aggregate)
 assert aggregate==count*contract['targetPerFileBytes']
t=contract['targetTransport'];assert t['filesPerRequest']==t['concurrentUploadsPerComposer']==1
assert t['maxMultipartBodyBytes']==contract['targetPerFileBytes']+t['multipartAndFieldAllowanceBytes']==51048576
assert t['fileUploadTimeoutMs']==240000 and t['sendAfterAllStagesVerified'] and t['commitCreatesOneMessage']
assert t['status']=='design-boundary-only-no-new-route-published'
assert contract['providerGif']['serverFetchMaxBytes']==12582912

lock=json.loads(blob('backend-logic/package-lock.json'))['packages']
acquired=json.loads((HERE/'parser-source-receipt.json').read_text())
assert acquired['source']==SOURCE and acquired['installed'] is False and acquired['lifecycleScriptsRun'] is False
assert len(acquired['packages'])==16
for p in acquired['packages']:
 d=lock[p['path']]
 assert p['version']==d['version'] and p['integrity']==d['integrity'] and p['url']==d['resolved']
multer=next(p for p in acquired['packages'] if p['path']=='node_modules/multer')
assert multer['version']=='2.3.0'
assert lock['node_modules/busboy']['version']=='1.6.0'
assert multer['sourceHashes']['node_modules/multer/lib/make-middleware.js']==audit['installedMulterMiddlewareSha256']
run=json.loads((HERE/'parser-checks.json').read_text());assert run['source']==SOURCE and run['prior']==PRIOR and run['pass'] and run['checks']==23
assert len(run['results'])==23 and run['parserMiddlewareSha256']==audit['installedMulterMiddlewareSha256']
for r in run['results']:
 if r['name'].startswith('prior accepts N+1'):assert r['status']==200 and r['sizes']==[12582913]
 if r['name'].startswith('candidate 12582913'):assert r['status']==400 and r['code']=='file_too_large'
 if r['name'].startswith('candidate 12582912'):assert r['status']==200 and r['sizes']==[12582912]
for p,route in [('backend-logic/roraArch/mainController.js','/messages/send'),('backend-logic/roraArch/mainController.js','/messages/look-into/send'),('backend-logic/verseArch/verseController.js','/dm/message'),('backend-logic/verseArch/verseController.js','/chat/send')]:
 assert blob(p)==blob(p,PRIOR)
 line=next(l for l in blob(p).decode().splitlines() if 'router.post("'+route+'"' in l)
 assert 'requireAuth' in line and 'uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files)' in line

live=doc('server/evidence/attachment-limits-live.json')
assert live['readOnly'] and live['applicationSessionsCreated']==live['socialWrites']==live['uploads']==0
assert live['transaction']=={'read_only':'on','role':'service_role'}
assert len(live['buckets'])==2 and all(not b['public'] and int(b['file_size_limit'])==52428800 for b in live['buckets'])
assert len(live['tables'])==3 and all(t['runtime_select'] and t['relrowsecurity'] and t['runtimeReadPassed'] for t in live['tables'])
assert len([c for c in live['constraints'] if c['table_name'].startswith('channel_hub') and 'size_bytes <= 10485760' in c['definition']])==2
allocator=next(f for f in live['functions'] if f['name']=='allocate_channel_hub_attachment_stage')
assert any('NOT BETWEEN 1 AND 10485760' in line for line in allocator['byteChecks'])
assert live['health']['status']==200 and live['health']['deployedSha']=='79b56524cfd64e52d574a683a9f42fef4a7175e9'
for p,h in live['workerSourceHashes'].items():assert sha(blob(p,WORKER))==sha(blob(p))==h
for k in ['RORA_SCAN_MAX_INLINE_BYTES','RORA_VIDEO_INLINE_MAX_BYTES']:assert live['configuredValues']['worker'][k]=={'present':False,'value':None}
collector=blob(PREFIX+'server/evidence/attachment-limits-audit.mjs').decode()
for text in ['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','SET LOCAL ROLE service_role','ROLLBACK','SELECT 1 FROM public.'] :assert text in collector

manifest=json.loads(blob('shared/legal/release.json'));assert blob('shared/legal/release.json')==blob('shared/legal/release.json',PRIOR)
bindings=manifest['sourceBindings'];assert len(bindings)==306 and manifest['activationAllowed'] is False and runtime[0] not in bindings
out=subprocess.check_output(['git','cat-file','--batch'],input=''.join(SOURCE+':'+p+'\n' for p in bindings).encode(),cwd=ROOT)
offset=0
for p,h in bindings.items():
 end=out.index(b'\n',offset);head=out[offset:end].split();assert head[1]==b'blob';size=int(head[2]);assert sha(out[end+1:end+1+size])==h,p;offset=end+size+2
assert offset==len(out)
legal=doc('server/evidence/attachment-limits-legal.json');assert legal['passed'] and legal['bindingCount']==306 and legal['activationAllowed'] is False
assert legal['pathIsBound'] is False and legal['manifestSha256']==sha(blob('shared/legal/release.json'))
for p,needle in [('attachment-limits-tests.txt',b'# pass 37'),('attachment-chat-existing-before.txt',b'# fail 1'),('attachment-limits-initial-assumption.txt',b'# fail 1'),('attachment-byte-tests.txt',b'5 passed (5)'),('attachment-client-contract-tests.txt',b'# pass 9')]:assert needle in blob(PREFIX+'server/evidence/'+p),p

result={'atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'reviewedCommit':SOURCE,'priorReviewedCommit':PRIOR,'verdict':'scoped PASS',
 'inputArtifacts':PINS,'runtimeDelta':runtime,'changedPaths':paths,'trees':trees,'auditedRuntimeHashes':audit['sourceHashes'],
 'independentParser':{'checks':23,'loopbackOnly':True,'dependencyArchives':16,'multer':'2.3.0','busboy':'1.6.0','middlewareMatchesServerHash':True,'receiptSha256':sha((HERE/'parser-checks.json').read_bytes()),'sourceReceiptSha256':sha((HERE/'parser-source-receipt.json').read_bytes())},
 'legal':{'bindingCount':306,'allRawCandidateGitHashesMatch':True,'manifestUnchanged':True,'activationAllowed':False,'changedPathBound':False},
 'attributedEvidence':{'serverFocusedTests':51,'serverTestSuiteRerun':False,'liveCaptureRerun':False,'currentBuckets':52428800,'hubConstraintsAndAllocator':10485760,'runtimeReads':3,'apiSource':live['health']['deployedSha'],'workerSource':WORKER},
 'limits':['No valid large-media acceptance, complete 50 MB implementation, deployment or phone observation.','Full Express authentication/session/rate-limit, database, staging, storage and worker paths were not executed in independent parser harness.','Provider/Storage-global/proxy/settings and native preview memory remain release dependencies.','Multer package source was fetched as integrity-verified text for a virtual loader; no npm install, lifecycle scripts or application node_modules changes.','An exploratory dependency walk initially failed to climb the top-level node_modules path; corrected before source acquisition/testing. No product failure inferred.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':7,'runtimeFiles':1,'runtimeSourceHashes':32,'independentHttpCases':23,'legalBindings':306,'changedLegalBindings':0,'activationAllowed':False}))
