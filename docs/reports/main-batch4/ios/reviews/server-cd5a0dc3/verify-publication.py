"""Independent exact-source audit. No services, phone, dependencies or migration."""
from pathlib import Path
import hashlib,json,subprocess
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
SOURCE='cd5a0dc38237317cdf479250c024aa4e3f9cdf96'
PRIOR='2739c3428e54a94cfb33c2b6cf9633c10a312d5f'
R12='8de78a8b100e91055ed02401c9864bdb53af21c2'
PREFIX='docs/reports/main-batch4/'
PINS={
 'contracts.md':'5bbf5c400f3ba542f6f23f08da1674323f090428806b456e9d4d0132c6a20336',
 'server/message-attachment-bytes.md':'bbfe0f74e85f5bf6d16553ce972b602607bfbfeca7a55b83562e40bba3e1461b',
 'server/attachment-contract.json':'2729d8397e08b3c16d7755a5cd1f0482701fda243b889ebce61810aaca21d97f',
 'server/evidence/message-attachment-verification.json':'173d4eb4a8ceaaa8380315b0a19f00091876f16bf6638f5834f8ed2db4a2fec4',
 'server/evidence/message-attachment-image-proof.json':'6a7008a9af8bb19ef75af49b5f2f71b1da1e3338f10557b2247fa935590e455e',
 'server/evidence/message-attachment-resumed-tests.txt':'9dd6cdd54589debeafd0e2be00a52180be9492de4fead89e1ec01d7f6ace95a5',
 'index.md':'12ffef4b50f257bdbb5aacbf0a1589b335ad12ee9f3cf882d219a7c5eda48d7e',
}
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def blob(p,c=SOURCE):return git('show',c+':'+p)
def sha(b):return hashlib.sha256(b).hexdigest()
def doc(p):return json.loads(blob(PREFIX+p))
for p,h in PINS.items():assert sha(blob(PREFIX+p))==h,p
git('merge-base','--is-ancestor',PRIOR,SOURCE)
git('merge-base','--is-ancestor',R12,SOURCE)
paths=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
runtime=[p for p in paths if not p.startswith(PREFIX) and not p.startswith('backend-logic/tests/')]
expected=['backend-logic/shared/'+p for p in ['imageUploadWorker.mjs','stagedMediaUpload.js','uploadByteLimits.js','uploadBytes.js']]+['shared/legal/release.json']
assert runtime==expected,runtime
for p in ['rora-frontend','rora-frontend/ios','infra','embed-worker','scripts','backend-logic/package-lock.json','backend-logic/package.json']:
 assert git('rev-parse',SOURCE+':'+p)==git('rev-parse',PRIOR+':'+p),p
# The wrapper changes preparation selection; recovery/cleanup logic is unchanged.
for p in ['backend-logic/shared/stagedMediaUpload.js']:
 marker=b'  const mime = normalizeMime(file.mimetype);'
 assert blob(p).split(marker,1)[1]==blob(p,PRIOR).split(marker,1)[1]
callers=git('grep','-l','-E','prepareMessageAttachmentBytes|stageMessageAttachmentUpload',SOURCE,'--','backend-logic',':!backend-logic/tests/*').decode().splitlines()
assert sorted(s.split(':',1)[1] for s in callers)==['backend-logic/shared/stagedMediaUpload.js','backend-logic/shared/uploadBytes.js']
receipt=doc('server/evidence/message-attachment-verification.json')
for p,h in receipt['inputArtifactPins'].items():assert sha(blob(p,PRIOR))==h
for p,h in receipt['fileSha256'].items():assert sha(blob(p))==h,p
proof=doc('server/evidence/message-attachment-image-proof.json')
assert proof['passed'] and proof['inputBytes']==50000000 and proof['normalizedBytes']==18910244
assert proof['stagedBytes']==proof['normalizedBytes'] and proof['stagedSha256']==proof['normalizedSha256']
assert proof['decoded']['sha256']==proof['decoded']['expectedSha256'] and proof['decoded']['pixels']==3072*2048
assert proof['networkCalls']==proof['productionWrites']==0
for p,h in receipt['runtimeSha256'].items():assert h==proof['runtimeSha256'][Path(p).name]==sha(blob(p))
assert receipt['focusedTests']=={'vitest':29,'nodeConsumers':36,'total':65}
logs=blob(PREFIX+'server/evidence/message-attachment-resumed-tests.txt')
for marker in [b'29 passed (29)','ℹ pass 35'.encode(),'ℹ pass 1\n'.encode()]:assert marker in logs
contract=doc('server/attachment-contract.json');f=contract['processingFoundation']
assert contract['targetPerFileBytes']==f['perFileBytes']==50000000
assert contract['deployed50MbSupport'] is False and f['httpRouteAvailable'] is False
assert f['imageInputBudgetBytes']==5*12582912==62914560 and f['activeImageDecoders']==1 and f['maxWaitingImageDecoders']==4
assert contract['surfaces']['mainAndLookIntoDm']['currentPerFileBytes']==12582912
assert contract['surfaces']['lookIntoChannelHub']['currentPerFileBytes']==10485760
assert contract['targetTransport']['status']=='design-boundary-only-no-new-route-published'
old=json.loads(blob('shared/legal/release.json',PRIOR));new=json.loads(blob('shared/legal/release.json'))
ob=old.pop('sourceBindings');nb=new.pop('sourceBindings')
assert old==new and not new['activationAllowed'] and len(ob)==306 and len(nb)==307
changed={p for p,h in nb.items() if ob.get(p)!=h};assert changed==set(expected[:-1])
assert set(ob)-set(nb)==set() and len([p for p in ob if ob[p]==nb[p]])==303
allbytes=subprocess.check_output(['git','cat-file','--batch'],input=''.join(SOURCE+':'+p+'\n' for p in nb).encode(),cwd=ROOT)
pos=0
for p,h in nb.items():
 end=allbytes.index(b'\n',pos);head=allbytes[pos:end].split();assert head[1]==b'blob';size=int(head[2]);assert sha(allbytes[end+1:end+1+size])==h,p;pos=end+1+size+1
assert pos==len(allbytes)
run=json.loads((HERE/'runtime-checks.json').read_text());assert run['source']==SOURCE and run['passed'] and run['count']==len(run['tests'])==16 and all(t['pass'] for t in run['tests'])
for p,h in run['sourceHashes'].items():assert sha(blob(p))==h
node=str(Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node')
for p in expected[:-1]:subprocess.run([node,'--input-type=module','--check'],input=blob(p),check=True,capture_output=True)
result={'reviewedSource':SOURCE,'priorReviewedSource':PRIOR,'verdict':'scoped PASS','passed':True,'inputArtifactPins':PINS,'runtimeDelta':runtime,
 'trees':{p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','rora-frontend','rora-frontend/ios','shared','infra','embed-worker']},
 'newRuntimeCallers':callers,'runtimeSourceHashes':receipt['runtimeSha256'],'syntaxCheckedRuntimeModules':4,
 'independentRuntime':{'cases':16,'receiptSha256':sha((HERE/'runtime-checks.json').read_bytes()),'harnessSha256':sha((HERE/'review-runtime.mjs').read_bytes()),'node':'22.23.3','controlledChildProcesses':True,'injectedStorage':True,'realImageDecoder':False},
 'legal':{'all307SourceHashesMatch':True,'refreshedBindings':3,'newBindings':1,'unchangedBindings':303,'otherManifestFieldsUnchanged':True,'activationAllowed':False},
 'attributedServerEvidence':{'focusedCases':65,'suiteRerun':False,'validPngProofRerun':False,'inputBytes':proof['inputBytes'],'normalizedBytes':proof['normalizedBytes'],'pixelHash':proof['decoded']['sha256'],'node':proof['versions']['node'],'sharp':proof['versions']['sharp']},
 'limits':['C-8.2 routes/full request accounting, Hub schema/receipts and configuration dependencies remain unimplemented here.','No independent native image decode/large video playback, HTTP admission, production storage, provider, whole-service memory or phone proof.','Source/test receipts verified; server real-image test and65-case suite were not rerun on iMac.','No dependencies installed, runtime files edited, production/phone action, build/install/migration/deploy.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':7,'runtimeFiles':4,'independentCases':16,'legalBindings':307,'activationAllowed':False}))
