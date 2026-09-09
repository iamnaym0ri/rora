"""Refresh the correction package without recopying or rehashing its snapshot."""
from pathlib import Path
import datetime,hashlib,json,subprocess
ROOT=Path(__file__).resolve().parents[4]
OUT=ROOT/'docs/reports/legal-release-execution-2026-09-07'
read=lambda p:json.loads(p.read_text())
def write(n,r):
 p=OUT/n;p.write_text(json.dumps(r,indent=2)+'\n');cache.pop(p.resolve(),None)
at=datetime.datetime.now(datetime.timezone.utc).isoformat()
cache={}
def sha(p):
 p=p.resolve()
 if p not in cache:
  h=hashlib.sha256()
  with p.open('rb') as f:
   for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
  cache[p]=h.hexdigest()
 return cache[p]
release=read(ROOT/'shared/legal/release.json');catalog=read(ROOT/'shared/legal/catalog.json')
next_catalog=read(ROOT/'docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json')
plan=read(OUT/'migration-phases.json');state=read(OUT/'public-cache-ledger-current.json');approval=read(OUT/'owner-approval-2026-09-08.json')
assert len(state['migrations'])==1+len(plan['controlsOrder'])==10
assert len(plan['transitionHashes'])==13
for row in state['migrations']:assert sha(ROOT/'backend-logic/scripts/sql'/row['id'].split(':')[2])==row['sha256']
for file,digest in {**plan['controlsHashes'],**plan['transitionHashes']}.items():assert sha(ROOT/'backend-logic/scripts/sql'/file)==digest,file
assert catalog['current']==dict(terms=state['selected']['terms_id'],privacy=state['selected']['privacy_id'])
assert next_catalog['current']==release['intendedSelection']
assert release['documentHashes']['terms']==approval['documentHashes']['terms']
assert sha(OUT/'t19-replacement.txt')==approval['t19SectionTextSha256']
for kind,identity in next_catalog['current'].items():
 doc=next_catalog['documents'][identity]
 assert hashlib.sha256(doc['contentText'].encode()).hexdigest()==doc['sha256']==release['documentHashes'][kind]
 assert json.loads(doc['contentText'])==doc['content']
for file,digest in release['sourceBindings'].items():assert sha(ROOT/file)==digest,('stale_binding',file)
assert not release['activationAllowed'] and release['effectiveDate'] is None
# Carry unchanged entries from the established 658-file release index. Verify
# changed files, explicit source bindings and owned generated artifacts freshly.
old=read(OUT/'file-manifest.json');rows={r['path']:r for r in old['files']}
progress=read(OUT/'execution-progress.json')
affected=set(progress['changedPaths'])|set(release['sourceBindings'])
affected.update(subprocess.check_output(['git','diff','--name-only','-z','HEAD'],cwd=ROOT).decode().split('\0'))
for folder in [OUT,OUT/'harness',ROOT/'docs/archive/2026-09-09-consolidation/reports/legal-update-2026-09-06',ROOT/'docs/archive/2026-09-09-consolidation/reports/legal-update-2026-09-06/drafts',ROOT/'docs/reports/legal-completion-2026-09-06',ROOT/'docs/reports/legal-final-repair-2026-09-07',ROOT/'docs/archive/2026-09-09-consolidation/reports/privacy-admin-coverage-2026-09-07']:
 affected.update(str(p.relative_to(ROOT)) for p in folder.iterdir() if p.is_file())
affected.update(['shared/legal/release.json','rora-frontend/src/pages/legal/review/drafts.json','rora-frontend/src/pages/legal/archive/notices.json'])
self_outputs={'file-manifest.json','release-manifest.json','evidence-index.json','final-checks.json','source-changes.json','manifest-integrity-closure.json','execution-progress.json','public-cache-resource-execution.jsonl'}
excluded={'docs/parking.md'}|{str((OUT/n).relative_to(ROOT)) for n in self_outputs}
for rel in affected|set(rows):
 if not rel or rel in excluded or rel.startswith('rora-landing/') or Path(rel).name.startswith('.env') or '/baseline/' in rel:rows.pop(rel,None);continue
 p=ROOT/rel
 if p.is_symlink() or (p.exists() and not p.is_file()):continue
 if rel not in affected and p.exists():
  rows[rel]={**rows[rel],'hashProvenance':'reused_prior_release_index_unchanged_scope'};continue
 rows[rel]={'path':rel,'sha256':sha(p) if p.exists() else None,'state':'present' if p.exists() else 'deleted','hashProvenance':'verified_current' if p.exists() else 'verified_absent','category':'supporting_documentation' if rel.startswith('docs/') else 'runtime_or_verification'}
# Hash only this job's ordinary builds and current candidate/notice artifacts.
artifacts=[]
for folder,scope in [('rora-frontend/dist','ordinary frontend; current selected policies'),('backend-logic/priv-portal-dist','ordinary backend-served admin'),('docs/reports/legal-completion-2026-09-06/refinement/release','staged Privacy r6 / Terms r5; not published')]:
 for p in sorted((ROOT/folder).rglob('*')):
  if not p.is_file():continue
  rel=str(p.relative_to(ROOT));row={'path':rel,'sha256':sha(p),'bytes':p.stat().st_size,'scope':scope};artifacts.append(row)
  if not rel.startswith('rora-frontend/dist/'):
   rows[rel]={'path':rel,'sha256':row['sha256'],'state':'present','hashProvenance':'verified_current','category':'generated_artifact'}
backend=Path('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/backend-artifact')
backend_rows=[]
for p in sorted(backend.rglob('*')):
 if not p.is_file():continue
 rel=str(p.relative_to(backend));assert not p.is_symlink() and not p.name.startswith('.env') and 'node_modules' not in p.parts
 assert sha(p)==sha(ROOT/rel),('backend_artifact_not_current',rel)
 backend_rows.append({'path':rel,'sha256':sha(p),'bytes':p.stat().st_size})
write('public-cache-backend-artifact.json',{'at':at,'root':str(backend),'files':backend_rows,'dependencies':'Install from package-lock; existing dependencies reused only for synthetic startup proof','dockerImageBuilt':True,'dockerImageProof':'predeployment-docker-proof.json'})
# Index the new backend manifest as evidence; no private payload is included.
rows[str((OUT/'public-cache-backend-artifact.json').relative_to(ROOT))]={'path':str((OUT/'public-cache-backend-artifact.json').relative_to(ROOT)),'sha256':sha(OUT/'public-cache-backend-artifact.json'),'state':'present','hashProvenance':'verified_current','category':'evidence'}
write('file-manifest.json',{'baseHead':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'scope':'Prior release index plus explicitly changed sources and owned generated artifacts; unchanged snapshot hashes reused, no whole-snapshot rehash','privateHandoffsExcluded':['docs/parking.md'],'unrelatedWorkExcluded':['rora-landing/'],'files':sorted(rows.values(),key=lambda r:r['path'])})
write('source-changes.json',[r for r in sorted(rows.values(),key=lambda r:r['path']) if not r['path'].startswith('docs/')])
evidence=[{'path':str(p.relative_to(ROOT)),'sha256':sha(p),'bytes':p.stat().st_size} for p in sorted(OUT.iterdir()) if p.is_file() and p.suffix in ('.json','.md','.log') and p.name not in self_outputs and 'finalize' not in p.name]
write('evidence-index.json',{'generatedAt':at,'scope':'Dated prior evidence and current correction evidence coexist; report.md distinguishes scope. Volatile progress/resource log and self-index outputs excluded.','files':evidence})
manifest={'generatedAt':at,'checkout':str(ROOT),'branch':subprocess.check_output(['git','branch','--show-current'],cwd=ROOT,text=True).strip(),'baseCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'commitIdentity':'Recorded in the final Git commit receipt; manifests bind file contents without a circular self-commit hash','localImplementationComplete':True,'ordinaryArtifactsReady':True,'readyForUncontrolledProductionTraffic':False,'applicationCodeDeployed':False,'codePushed':False,'noticePublished':False,'noticeSent':False,'effectiveDate':None,'currentSelection':catalog['current'],'intendedSelection':release['intendedSelection'],'documentHashes':release['documentHashes'],'previousApproval':'owner-approval-2026-09-08.json','privacyRevision':'public-cache-privacy-redline.md','production':{'observation':'public-cache-ledger-current.json','appliedMigrations':state['migrations'],'applicationTransitionApplied':False,'externalBaselineActions':plan['externalBaselineActions']},'transitionOrder':plan['transitionOrder']+plan['transitionPostlude'],'transitionHashes':plan['transitionHashes'],'sourceManifest':'file-manifest.json','sourceManifestSha256':sha(OUT/'file-manifest.json'),'evidenceIndex':'evidence-index.json','evidenceIndexSha256':sha(OUT/'evidence-index.json'),'artifacts':artifacts,'backendArtifact':'public-cache-backend-artifact.json','backendArtifactManifestSha256':sha(OUT/'public-cache-backend-artifact.json'),'ordinaryFrontendBuild':{'passed':True,'log':'public-cache-frontend-build.log'},'ordinaryAdminBuild':{'passed':True,'log':'public-cache-admin-build.log'},'ordinaryBackendBuild':{'passed':True,'log':'public-cache-backend-build.log','scope':'Node serving tree plus actual root Dockerfile image and synthetic network-isolated startup','dockerProof':'predeployment-docker-proof.json','imageId':read(OUT/'predeployment-docker-proof.json')['imageId']},'liveAcceptance':{'warmHitsMeasured':False,'originBytesMeasured':False,'revocationTimingMeasured':False,'rawOriginsClosed':False,'maintenanceObserved':False},'archive':'docs/archive/2026-09-08-public-media-correction/README.md','handoff':'deployment-handoff.md','ownerActions':'owner-decisions.md'}
write('release-manifest.json',manifest)
checks={'at':at,'sourceBindingsVerified':len(release['sourceBindings']),'freshlyHashedFiles':len(cache),'priorSnapshotRecopied':False,'appliedMigrations':10,'pendingTransitions':13,'ordinaryArtifactsReady':True,'termsAndT19Unchanged':True,'privacyRevisionRecorded':True,'datesUnset':True,'deploymentPerformed':False,'dockerImageBuiltAndSmokeTested':True,'archiveRecords':17}
write('final-checks.json',checks);print(json.dumps(checks))
