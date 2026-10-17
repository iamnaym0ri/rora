"""Verify the exact publication and independent/attributed evidence offline.
No checkout switch, installed dependencies, production or device access.
"""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='99b30458b3574cf52412f2976a231bba22259b4c'
PRIOR='59f9d63cee96d30a45591f7d521707f9b9cb038f'
R12='8de78a8b100e91055ed02401c9864bdb53af21c2'
RUNTIME=['backend-logic/verseArch/verseModel.js','backend-logic/verseArch/verseService.js']
PINS={
 'contracts.md':'9dd1063fa4153b38ffc3b4c15729e1e4e93d7751f8e9a32ad7a49e7bf7c7a9d8',
 'server/preview-avatar.md':'af8b1241fab645d4fb84336fb1c7976a35a66b72965c0610865fda2b7230c4bc',
 'server/evidence/preview-avatar-media.json':'78f2fcd69f41420dfd6a6ca3c8e0538a80ba4913ea30483225e7248492baa8a1',
 'server/evidence/preview-avatar-tests.txt':'6373bbac2716c0e8cbee375abfc738aeb498f4b2c0513820fc31aba539d81db9',
 'server/evidence/preview-avatar-legal.json':'d8118326c78c8f96a33d9e70dde9a8d0fffb2ae7655233d9c821f7f6f0b20066',
}
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def show(p,ref=SOURCE): return git('show',ref+':'+p)
def sha(v): return hashlib.sha256(v).hexdigest()
for p,h in PINS.items(): assert sha(show('docs/reports/main-batch4/'+p))==h
for c in [PRIOR,R12]: subprocess.run(['git','merge-base','--is-ancestor',c,SOURCE],cwd=ROOT,check=True)
changed=git('diff','--name-only',PRIOR,SOURCE).decode().splitlines()
assert [p for p in changed if p.startswith('backend-logic/') and not p.startswith('backend-logic/tests/')]==RUNTIME
assert all(p in RUNTIME or p=='shared/legal/release.json' or p.startswith(('backend-logic/tests/','docs/reports/main-batch4/')) for p in changed)
assert [p for p in changed if p.startswith('backend-logic/tests/')]==['backend-logic/tests/mainBatch4PreviewAvatar.test.mjs']
subprocess.run(['git','diff','--check',PRIOR,SOURCE],cwd=ROOT,check=True)
trees={p:git('rev-parse',SOURCE+':'+p).decode().strip() for p in ['backend-logic','rora-frontend','rora-frontend/ios','shared','infra','scripts']}
assert trees['backend-logic']=='0a35cda367195c2df4b9fd131878f5b99168ceb0'
assert trees['shared']=='e60586eaf14175d12d0a8b3f01cfa9ce32d4cf1f'
for p in ['rora-frontend','rora-frontend/ios','infra','scripts']:
 assert trees[p]==git('rev-parse',PRIOR+':'+p).decode().strip()
assert trees['rora-frontend']=='21ff1fa264ff690d8ca5dbef0718e01e0a9a778f'

run=json.loads((HERE/'runtime-checks.json').read_text())
assert run['source']==SOURCE and run['prior']==PRIOR and run['passed'] and run['checkCount']==22 and run['matrixCases']==144
for p,h in run['sourceHashes'].items():
 assert sha(show(p))==h
 if p not in RUNTIME: assert show(p)==show(p,PRIOR)
assert show(RUNTIME[1],PRIOR).replace(b'fetchVerseAuthorProfile(verse?.owner_user_id).catch',b'fetchVerseAuthorProfile(verse?.owner_user_id, { viewerUserId: userId }).catch')==show(RUNTIME[1])
# Model call-site ownership and native identity routes do not migrate to Main.
assert git('grep','-l','fetchVerseAuthorProfile',SOURCE,'--','backend-logic',':!backend-logic/tests').decode().splitlines()==[SOURCE+':'+p for p in RUNTIME]
unchanged=['backend-logic/verseArch/contracts/versePreviewAccess.js','backend-logic/verseArch/verseController.js',
 'backend-logic/mediaArch/mediaRouter.js','backend-logic/mediaArch/ownedMedia.js',
 'backend-logic/mediaArch/storageObjectStream.js','backend-logic/mediaArch/mediaRestrictions.js',
 'backend-logic/roraArch/contracts/sessionGuard.js','rora-frontend/src/pages/VersePreviewPage.jsx']
for p in unchanged: assert show(p)==show(p,PRIOR)
assert b'/profile/${encodeURIComponent(previewAuthor.username)}' in show('rora-frontend/src/pages/VersePreviewPage.jsx')

release=json.loads(show('shared/legal/release.json')); prior=json.loads(show('shared/legal/release.json',PRIOR))
bindings=release.pop('sourceBindings'); old=prior.pop('sourceBindings')
assert release==prior and release['activationAllowed'] is False and len(bindings)==306
assert sorted(p for p in bindings if bindings[p]!=old[p])==RUNTIME
# Hash the raw candidate Git blobs in one read-only batch, independent of HEAD.
requests=''.join(SOURCE+':'+p+'\n' for p in bindings).encode()
output=subprocess.check_output(['git','cat-file','--batch'],input=requests,cwd=ROOT)
offset=0
for p,h in bindings.items():
 end=output.index(b'\n',offset); header=output[offset:end].split(); assert header[1]==b'blob'
 size=int(header[2]); content=output[end+1:end+1+size];assert sha(content)==h,p;offset=end+size+2
assert offset==len(output)
legal=json.loads(show('docs/reports/main-batch4/server/evidence/preview-avatar-legal.json'))
assert legal['bindingCount']==306 and legal['passed'] and legal['activationAllowed'] is False
assert legal['changedRuntimeBindings']==[{'path':p,'before':old[p],'after':bindings[p]} for p in RUNTIME]
assert legal['runtimeFiles']==[{'path':p,'sha256':sha(show(p))} for p in RUNTIME]
assert legal['otherManifestFieldsUnchanged']
assert legal['releaseReadiness']['ready'] is False and not any('source' in i for i in legal['releaseReadiness']['issues'])
assert b'45 passed (45)' in show('docs/reports/main-batch4/server/evidence/preview-avatar-tests.txt')
assert b'25 failed | 12 passed (37)' in show('docs/reports/main-batch4/server/evidence/preview-avatar-before.txt')
assert b'Tests  no tests' in show('docs/reports/main-batch4/server/evidence/preview-avatar-fixture-before.txt')

media=json.loads(show('docs/reports/main-batch4/server/evidence/preview-avatar-media.json'))
assert media['readOnly'] and media['sessionsReadOrCreated']==media['socialWrites']==0
assert media['runtimeRole']=='service_role' and sorted(media['runtimeProfileRead']['returnedIds'])==[28,50]
byVerse={v['verseId']:v for v in media['previews']};assert set(byVerse)=={218,219,228,303}
assert byVerse[218]['httpStatus']==404 and not byVerse[218]['hasAuthor'] and not byVerse[218]['hasStats']
for vid,uid in [(303,28),(219,50),(228,50)]:
 v=byVerse[vid];assert v['httpStatus']==200 and v['creatorUserId']==uid and v['returnedVerseId']==vid and v['cacheControl']=='private, no-store'
creators={c['userId']:c for c in media['creators']};p=creators[28]
assert p['configured'] and p['anonymousPictureAllowed'] and p['projection']['approvedOrigin'] and p['projection']['sameIdentity']
assert p['owned'][0]['id']=='0f525528-38e1-43f4-964e-196c8173af16'
assert p['references'][0]['source_table']=='user_profiles' and p['references'][0]['source_id']=='28' and p['references'][0]['active']
assert p['bytesCheck']['httpStatus']==200 and p['bytesCheck']['bytes']==60474 and p['bytesCheck']['decoded']=={'width':736,'height':736,'channels':3}
assert creators[50]['configured'] is False and 'skipped' in creators[50]['bytesCheck']
assert media['health']['deployedSha']=='79b56524cfd64e52d574a683a9f42fef4a7175e9'
result={'recordedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'reviewedCommit':SOURCE,'priorIndependentReview':PRIOR,
 'verdict':'scoped PASS','artifactHashes':PINS,'changedPaths':changed,'trees':trees,
 'runtimeFiles':legal['runtimeFiles'],'unchangedAuthorityHashes':{p:sha(show(p)) for p in unchanged},
 'independentRuntime':{'checks':22,'privacyViewerCombinations':144,'resultSha256':sha((HERE/'runtime-checks.json').read_bytes()),
 'method':'Exact extracted model/preview/friendship functions plus full privacy/block/access/media/legal modules; isolated DB and metadata/containment boundaries.'},
 'legal':{'bindings':306,'allCandidateBlobsMatch':True,'activationAllowed':False,'onlyChangedBindings':RUNTIME,'otherManifestFieldsUnchanged':True},
 'attributedEvidence':{'serverVitest':45,'independentlyRerun':False,'readOnlyMediaCaptureReexecuted':False,'publicCreator28Bytes':60474,'creator28Decode':[736,736,3],'creator50Configured':False},
 'limits':['No installed backend dependencies; full server Vitest/gateway suites read but not rerun.',
 'No whole-model/service module startup or Express/session middleware execution in independent harness.',
 'DB constraints/PostgREST latency, live candidate deployment, native protected fetch/fallback/crop and actual preview author phone observations remain unverified.',
 'Existing Main creator fields/description retain their policy; no new catalog/identity disclosure rule is approved.',
 'No phone, production, build, install, deployment, migration or dependency-install action this turn.']}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'pass':True,'artifacts':5,'runtimeFiles':2,'checks':22,'privacyViewerCases':144,'legalBindings':306,'changedBindings':2,'activationAllowed':False}))
