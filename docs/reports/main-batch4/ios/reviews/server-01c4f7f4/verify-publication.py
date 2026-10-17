"""Exact-source iMac audit; no service/phone/network, build or install."""
from pathlib import Path
import hashlib,json,subprocess
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
SOURCE='01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e'
PRIOR='cd5a0dc38237317cdf479250c024aa4e3f9cdf96'
R12='8de78a8b100e91055ed02401c9864bdb53af21c2'
PREFIX='docs/reports/main-batch4/'
PINS={
 'contracts.md':'999344cb34357759f98a1ebdad889e8b124da7c46d265b0ce210ecd8fbd9e569',
 'server/upload-transport.md':'6d30a16b1b5c057d15cedda74f24cbf5e1f8ff469bba333909ce64567d7941ab',
 'server/attachment-contract.json':'9b26ebf2d4ac7a3a823cfe4547a2abc92a511981dd7b95dbd2f776d2a4565ade',
 'server/evidence/upload-transport-verification.json':'77bdee01a0c153f620ae16010aab47cbe5513922d1f3af5c7485ac39d51c0dca',
 'server/evidence/upload-transport-tests.txt':'7ce305c75baf901593b938e33b3efb9ad306d0fbbc4236b18523581863a7e0f4',
 'server/evidence/upload-transport-resume.json':'bb0972aad9ae0c4bcc7703ccfdde1e56ae3501a82a0bfe2724baf6a40809dddb',
 'index.md':'14ad3ac3de8afea3fa33125285a6c2fb14620337b38b559ade8293cd2b85fb1b',
}
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def blob(p,c=SOURCE):return git('show',c+':'+p)
def sha(b):return hashlib.sha256(b).hexdigest()
for p,h in PINS.items():assert sha(blob(PREFIX+p))==h,p
git('merge-base','--is-ancestor',PRIOR,SOURCE)
git('merge-base','--is-ancestor',R12,SOURCE)
paths=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
runtime=[p for p in paths if not p.startswith(PREFIX) and not p.startswith('backend-logic/tests/')]
expected=['backend-logic/middlewares/messageUploadTransport.js','backend-logic/roraArch/mainController.js','backend-logic/verseArch/channelHub/attachments/attachmentRoutes.js','shared/legal/release.json']
assert runtime==expected,runtime
transport=blob(expected[0]).decode()
assert 'export const MESSAGE_UPLOAD_TIMEOUT_MS = 240_000;' in transport and 'requestTimeoutMs = MESSAGE_UPLOAD_TIMEOUT_MS' in transport
unchanged=['rora-frontend','rora-frontend/ios','infra','embed-worker','scripts','backend-logic/shared','backend-logic/package-lock.json','backend-logic/package.json','backend-logic/middlewares/requireAuth.js','backend-logic/middlewares/validate.js','backend-logic/middlewares/multer.js','backend-logic/roraArch/services','backend-logic/roraArch/schemas','backend-logic/verseArch/channelHub/attachments/attachmentHandler.js','backend-logic/verseArch/channelHub/attachments/attachmentService.js','backend-logic/verseArch/shared/verseRuntimeContext.js']
for p in unchanged:assert git('rev-parse',SOURCE+':'+p)==git('rev-parse',PRIOR+':'+p),p
# Whole controller/route diff must be exactly the imports, parser and handler wrappers.
p='backend-logic/roraArch/mainController.js';old=blob(p,PRIOR).decode()
old=old.replace('import { upload, uploadChat, uploadProfileImages, uploadGroupAvatar, CHAT_ATTACHMENT_LIMITS } from "../middlewares/multer.js";', 'import { upload, uploadProfileImages, uploadGroupAvatar } from "../middlewares/multer.js";\nimport { messageUploadTransport } from "../middlewares/messageUploadTransport.js";')
old=old.replace('uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files), validate(sendMessageSchema), messaging.sendMessage','messageUploadTransport.chat, validate(sendMessageSchema), messageUploadTransport.run(messaging.sendMessage)')
old=old.replace('uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files), validate(sendLookIntoMessageSchema), lookInto.sendLookIntoMessage','messageUploadTransport.chat, validate(sendLookIntoMessageSchema), messageUploadTransport.run(lookInto.sendLookIntoMessage)')
assert old==blob(p).decode()
p='backend-logic/verseArch/channelHub/attachments/attachmentRoutes.js';old=blob(p,PRIOR).decode()
old=old.replace('import { uploadReliableAttachment } from "../../../middlewares/multer.js";', 'import { messageUploadTransport } from "../../../middlewares/messageUploadTransport.js";')
old=old.replace('uploadReliableAttachment.single("attachment"),','messageUploadTransport.channelHub,').replace('  attachVerseRuntimeContext,\n  stageChannelHubAttachment,','  attachVerseRuntimeContext,\n  messageUploadTransport.run(stageChannelHubAttachment),')
assert old==blob(p).decode()
callers=git('grep','-l','messageUploadTransport',SOURCE,'--','backend-logic',':!backend-logic/tests/*').decode().splitlines()
assert sorted(x.split(':',1)[1] for x in callers)==expected[:3]
assert '.stage(' not in blob(expected[1]).decode() and '.stage(' not in blob(expected[2]).decode()
receipt=json.loads(blob(PREFIX+'server/evidence/upload-transport-verification.json'))
for p,h in receipt['inputArtifactPins'].items():assert sha(blob(p,PRIOR))==h
for p,h in receipt['fileSha256'].items():assert sha(blob(p))==h,p
assert receipt['focusedTests']=={'transport':17,'chatConsumers':31,'hubLifecycle':13,'total':61}
for file,n in [('upload-transport-tests.txt',17),('upload-transport-consumers.txt',31),('upload-transport-hub-consumers.txt',13)]:
 s=blob(PREFIX+'server/evidence/'+file).decode();assert (f'pass {n}' in s or f'{n}/{n}' in s or f'{n} assertions' in s or f'{n} passed, 0 failed' in s),(file,s)
assert receipt['baselineFailures']==3 and not receipt['actual50MbDecodeClaimedHere']
contract=json.loads(blob(PREFIX+'server/attachment-contract.json'));t=contract['transportFoundation']
assert not contract['deployed50MbSupport'] and not t['new50MbHttpRouteAvailable']
assert t['perProcessActiveMultipartRequests']==2 and t['perActorActiveMultipartRequests']==1 and t['queueLength']==0 and t['requestBodyTimeoutMs']==240000
assert [(x['maxFiles'],x['perFileBytes'],x['maxBodyBytes']) for x in t['currentRoutes']]==[(3,12582912,38797312),(3,12582912,38797312),(1,10485760,11534336)]
assert t['internalStageParser']['perFileBytes']==50000000 and t['internalStageParser']['maxBodyBytes']==51048576
old=json.loads(blob('shared/legal/release.json',PRIOR));new=json.loads(blob('shared/legal/release.json'))
ob=old.pop('sourceBindings');nb=new.pop('sourceBindings')
assert old==new and not new['activationAllowed'] and len(ob)==307 and len(nb)==308
assert {p for p,h in nb.items() if ob.get(p)!=h}==set(expected[:2])
assert set(ob)-set(nb)==set() and len([p for p in ob if ob[p]==nb[p]])==306
allbytes=subprocess.check_output(['git','cat-file','--batch'],input=''.join(SOURCE+':'+p+'\n' for p in nb).encode(),cwd=ROOT);pos=0
for p,h in nb.items():
 end=allbytes.index(b'\n',pos);head=allbytes[pos:end].split();assert head[1]==b'blob';size=int(head[2]);assert sha(allbytes[end+1:end+1+size])==h,p;pos=end+1+size+1
assert pos==len(allbytes)
run=json.loads((HERE/'runtime-checks.json').read_text());assert run['source']==SOURCE and run['passed'] and run['count']==len(run['tests'])==16 and all(t['pass'] for t in run['tests'])
for p,h in run['sourceHashes'].items():assert sha(blob(p))==h
parser_receipt=HERE.parent/'server-2739c342/parser-source-receipt.json';assert sha(parser_receipt.read_bytes())==run['parserReceiptSha256']
lock=json.loads(blob('backend-logic/package-lock.json'))['packages']
for p in json.loads(parser_receipt.read_text())['packages']:assert lock[p['path']]['integrity']==p['integrity'] and lock[p['path']]['version']==p['version']
node=str(Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node')
for p in expected[:-1]:subprocess.run([node,'--input-type=module','--check'],input=blob(p),check=True,capture_output=True)
result={'reviewedSource':SOURCE,'priorReviewedSource':PRIOR,'verdict':'scoped PASS','passed':True,'inputArtifactPins':PINS,'runtimeDelta':runtime,'runtimeSourceHashes':receipt['runtimeSha256'],'syntaxCheckedRuntimeModules':3,
 'trees':{p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','rora-frontend','rora-frontend/ios','shared','infra','embed-worker']},'unchangedSourcePaths':unchanged,'routeDeltaExactlyMatchesExpectedWrapperOnly':True,'publicRouteUsingNewStageParser':False,
 'independentRuntime':{'cases':16,'receiptSha256':sha((HERE/'runtime-checks.json').read_bytes()),'harnessSha256':sha((HERE/'review-transport.mjs').read_bytes()),'node':run['node'],'realLoopbackHttp':True,'realLockedMulterBusboy':True,'syntheticAuthAndHandler':True,'realAppServicesOrStorage':False},
 'legal':{'all308SourceHashesMatch':True,'refreshedBindings':1,'newBindings':1,'unchangedBindings':306,'otherManifestFieldsUnchanged':True,'activationAllowed':False},
 'verificationHistory':['First publication audit stopped because its log matcher omitted the Hub receipt format (13 passed, 0 failed). Matcher corrected; no runtime-test failure.'],
 'attributedServerEvidence':{'focusedCases':61,'suiteRerun':False,'negativeBaselineCases':3,'interruptedFixtureListenerRunRetained':True},
 'limits':['No actual media decode/preview, storage grant, production route, proxy/provider, cluster concurrency or whole-service RSS proof.','C-8.2 target-bound stage/commit/status, Hub schema/receipts and release dependencies remain pending.','No dependencies installed, runtime files edited, production/phone action, build/install/migration/deploy.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':7,'runtimeFiles':3,'independentCases':16,'legalBindings':308,'activationAllowed':False}))
