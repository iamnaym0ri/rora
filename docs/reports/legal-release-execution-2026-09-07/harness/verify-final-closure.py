"""Verify package references and critical current source; no snapshot-wide rehash."""
from pathlib import Path
import hashlib,json,datetime,re
ROOT=Path(__file__).resolve().parents[4];OUT=ROOT/'docs/reports/legal-release-execution-2026-09-07'
read=lambda p:json.loads(p.read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
m=read(OUT/'release-manifest.json')
for key in ['sourceManifest','evidenceIndex']:assert sha(OUT/m[key])==m[key+'Sha256']
assert sha(OUT/m['backendArtifact'])==m['backendArtifactManifestSha256']
release=read(ROOT/'shared/legal/release.json')
for file,digest in release['sourceBindings'].items():assert sha(ROOT/file)==digest,file
approval=read(OUT/'owner-approval-2026-09-08.json');proof=read(OUT/'public-cache-privacy-proof.json')
assert m['documentHashes']['terms']==approval['documentHashes']['terms']
assert m['documentHashes']['privacy']==proof['privacySha256'] and proof['allPreviousParagraphsPreserved']
assert sha(OUT/'t19-replacement.txt')==approval['t19SectionTextSha256']
assert not m['applicationCodeDeployed'] and not m['codePushed'] and not m['noticePublished'] and not m['noticeSent'] and m['effectiveDate'] is None
plan=read(OUT/'migration-phases.json');assert len(m['production']['appliedMigrations'])==1+len(plan['controlsOrder'])==10
assert len(m['transitionHashes'])==len(plan['transitionHashes'])==13
for r in m['production']['appliedMigrations']:assert sha(ROOT/'backend-logic/scripts/sql'/r['id'].split(':')[2])==r['sha256']
for n in ['frontend','admin','backend']:
 text=(OUT/f'public-cache-{n}-build.log').read_text()
 assert ('built in' in text if n!='backend' else 'PASS direct Node start' in text),n
assert len(read(OUT/'public-cache-notice-proof.json')['results'])==9
docker=read(OUT/'predeployment-docker-proof.json')
assert len(docker['checks'])==9 and all(c['passed'] for c in docker['checks'])
for row in docker['sourceFiles']:assert sha(ROOT/row['path'])==row['sha256'],row['path']
assert read(ROOT/'docs/archive/2026-09-08-public-media-correction/final-pass-verification.json')['totalRecords']==17
links=0
for name in ['report.md','deployment-handoff.md','owner-decisions.md','cache-repair-consumption.md','document-behavior-closure.md','public-cache-privacy-redline.md']:
 for target in re.findall(r'\]\(([^)]+)\)',(OUT/name).read_text()):
  if '://' in target or target.startswith('#'):continue
  assert (OUT/target.split('#')[0]).exists(),(name,target);links+=1
r={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'releaseManifestSha256':sha(OUT/'release-manifest.json'),'sourceBindingsVerified':len(release['sourceBindings']),'updatedLinksChecked':links,'productionAppliedMigrations':10,'pendingTransitionFiles':13,'ordinaryArtifactsReady':True,'termsAndT19Unchanged':True,'privacyRevisionConsistent':True,'publicationDatesUnset':True,'dockerImageId':docker['imageId'],'dockerSourceFilesVerified':len(docker['sourceFiles']),'archiveRecords':17,'scope':'Index integrity, critical current source and exact document/receipt identities. Build artifact bytes freshly hashed by finalizer; unchanged prior snapshot hashes reused. No live CDN or deployment claim.'}
(OUT/'manifest-integrity-closure.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
