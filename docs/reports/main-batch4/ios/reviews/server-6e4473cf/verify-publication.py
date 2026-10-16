"""Independent exact-Git publication audit; no application/device/database access."""
from pathlib import Path
import hashlib,json,subprocess
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
SOURCE='6e4473cf7479849635d1fb70916191b49c46709a'
PRIOR='01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e'
PREFIX='docs/reports/main-batch4/'
PINS={
'contracts.md':'4545fc2ceaf11ec8bff320b1c9eb42b8f6cb9616f382256b83c8e9fb7ac2de0d',
'server/main-message-attachments.md':'72e0df21aa90373c8af403f02b333b9d4ab38caa47930e52a630b53ff5200954',
'server/attachment-contract.json':'8290ebfbe57ee919da0da9785ec818fff6ac5a37b470ad6a40601b537c7744c2',
'server/evidence/main-message-attachments-verification.json':'b972737255fc69ce4c7bd79600ff9addd9b1031c47642855ccabd12da2e87cc7',
'server/evidence/main-message-attachments-tests.txt':'4223fc29a7589310d8ea18f1c29f1c0beac90a9da18983431d9f788ec899689b',
'server/evidence/main-message-attachments-before.json':'19f812f3e36adf4bacdd4031d33712a2e5512b52502790c7505511d9aa060afc',
'index.md':'ab20b85bb556302bf8a602f9e41c12d74b0bf4750dea2635f13c4a74198ebe4a'}
def git(*a):return subprocess.check_output(['git',*a],cwd=ROOT)
def blob(p,c=SOURCE):return git('show',c+':'+p)
def sha(b):return hashlib.sha256(b).hexdigest()
for p,h in PINS.items():assert sha(blob(PREFIX+p))==h,p
git('merge-base','--is-ancestor',PRIOR,SOURCE)
r=json.loads(blob(PREFIX+'server/evidence/main-message-attachments-verification.json'))
for p,h in r['inputPins'].items():assert sha(blob(PREFIX+p,PRIOR))==h,p
for field in ['runtimeHashes','artifacts']:
 for p,h in r[field].items():assert sha(blob(p))==h,p
for p in r['preservedPaths']+['backend-logic/package-lock.json','backend-logic/package.json','backend-logic/middlewares/requireAuth.js','backend-logic/middlewares/validate.js']:
 assert git('rev-parse',SOURCE+':'+p)==git('rev-parse',PRIOR+':'+p),p
runtime=git('diff','--name-only',PRIOR,SOURCE,'--','backend-logic',':!backend-logic/tests').decode().splitlines()
assert set(runtime)==set(r['runtimeHashes']) and len(runtime)==6,runtime
assert git('diff','--name-only',PRIOR,SOURCE,'--','shared').decode().splitlines()==['shared/legal/release.json']
assert r['focusedTests']['total']==93 and sum(r['focusedTests'][k] for k in ['stageHttpAndIdentity','sendAdmissionConsumers','stagingConsumers'])==93
log=blob(PREFIX+'server/evidence/main-message-attachments-tests.txt').decode();assert '93 passed' in log
# Exactly three additive registrations. Unrelated controller paths are identical.
p='backend-logic/roraArch/mainController.js';old=blob(p,PRIOR).decode();new=blob(p).decode()
lines=new.splitlines(keepends=True)
added=[s for s in lines if s.startswith("router.post('/messages/threads/:threadId/uploads/") or s.startswith("router.post('/messages/send-staged'")]
assert len(added)==3 and all('requireAuth, rateLimit(' in s for s in added)
assert 'authorizeMainMessageUpload, messageUploadTransport.stage(\'chat\'), messageUploadTransport.run(stageMainMessageAttachment)' in added[0]
new=''.join(s for s in lines if s not in added)
new=new.replace("import { authorizeMainMessageUpload, stageMainMessageAttachment, getMainMessageAttachmentStatus } from './services/mainMessageAttachments.js';\n",'').replace('sendMessageSchema, sendStagedMessageSchema','sendMessageSchema')
assert new==old
# The legacy schema is literally preserved, apart from the new dependency import.
p='backend-logic/roraArch/schemas/sendMessageSchema.js'
assert blob(p).decode().split('// A separate URL')[0].replace("import { messageStagedAttachmentsSchema } from './messageAttachmentSchema.js';\n",'').strip()==blob(p,PRIOR).decode().strip()
contract=json.loads(blob(PREFIX+'server/attachment-contract.json'))
assert contract['targetPerFileBytes']==50000000 and not contract['deployed50MbSupport']
c=contract['mainStagedCommit'];assert c['commit']['path']=='/messages/send-staged' and c['commit']['maxFiles']==3 and c['commit']['maxSelectedBytes']==150000000
assert c['stage']['maxBodyBytes']==51048576 and c['statusRead']['mutates'] is False and c['schemaChange'] is False
assert [x['perFileBytes'] for x in contract['transportFoundation']['currentRoutes']]==[12582912,12582912,10485760]
old=json.loads(blob('shared/legal/release.json',PRIOR));new=json.loads(blob('shared/legal/release.json'));ob=old.pop('sourceBindings');nb=new.pop('sourceBindings')
assert old==new and not new['activationAllowed'] and len(ob)==308 and len(nb)==311
changed={p for p,h in nb.items() if ob.get(p)!=h};assert changed==set(runtime)
assert len(set(nb)-set(ob))==3 and len([p for p in ob if ob[p]==nb[p]])==305 and not set(ob)-set(nb)
raw=subprocess.check_output(['git','cat-file','--batch'],input=''.join(SOURCE+':'+p+'\n' for p in nb).encode(),cwd=ROOT);pos=0
for p,h in nb.items():
 end=raw.index(b'\n',pos);header=raw[pos:end].split();assert header[1]==b'blob';size=int(header[2]);assert sha(raw[end+1:end+1+size])==h,p;pos=end+1+size+1
assert pos==len(raw)
run=json.loads((HERE/'runtime-checks.json').read_text());assert run['source']==SOURCE and run['passed'] and run['count']==len(run['tests'])==16 and all(t['pass'] for t in run['tests'])
for p,h in run['sourceHashes'].items():assert sha(blob(p))==h,p
z=json.loads((HERE/'zod-source-receipt.json').read_text());assert sha((HERE/'zod-source-receipt.json').read_bytes())==run['zodReceiptSha256']
assert json.loads(blob('backend-logic/package-lock.json'))['packages']['node_modules/zod']==z['package']
node=str(Path.home()/'.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node')
for p in runtime:subprocess.run([node,'--input-type=module','--check'],input=blob(p),check=True,capture_output=True)
result={'reviewedSource':SOURCE,'priorReviewedSource':PRIOR,'verdict':'scoped PASS','passed':True,'inputArtifactPins':PINS,'runtimeSourceHashes':r['runtimeHashes'],'syntaxCheckedRuntimeModules':6,
 'trees':{p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','shared','rora-frontend','rora-frontend/ios','infra','embed-worker']},'unchangedPaths':r['preservedPaths'],'controllerOnlyThreeAdditiveRoutes':True,'legacySchemaUnchanged':True,
 'independentChecks':{'cases':16,'receiptSha256':sha((HERE/'runtime-checks.json').read_bytes()),'harnessSha256':sha((HERE/'review-runtime.mjs').read_bytes()),'zodVersion':z['package']['version'],'zodIntegrity':z['package']['integrity'],'dependencyInstalled':False,'actualStageResolveAndSendTogether':True,'realHttpOrDatabase':False},
 'legal':{'bindings':311,'allHashesMatch':True,'newBindings':3,'refreshedBindings':3,'unchangedBindings':305,'otherManifestFieldsUnchanged':True,'activationAllowed':False},
 'attributedServerTests':{'total':93,'rerun':False,'stagingAndHttp':39,'sendConsumers':46,'stagingConsumers':8,'initialFixtureFailureRetained':True},
 'history':['First independent run stopped during VM linkage because the exact existing attachmentInspection dependency was missing from the allowed loader list. Added exact source; initial receipt retained. No candidate runtime behavior was exercised by that failed attempt.'],
 'limits':['DB/storage/auth/projection/effects are isolated boundaries; no live permission, transaction, playback, media decode or provider/proxy evidence.','Main-only C-8.2a; ordinary Look Into and Hub, operator dependencies, candidate device acceptance and delivery remain open.','No runtime edit, package install, phone, production read/write, migration, build, install or deploy.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':7,'runtimeFiles':6,'independentCases':16,'legalBindings':311,'activationAllowed':False}))
