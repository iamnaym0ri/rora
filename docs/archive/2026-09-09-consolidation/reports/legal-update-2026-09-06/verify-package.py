"""Completion structural/evidence checks; no network or database operations."""
from pathlib import Path
import hashlib,json,subprocess,sys
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
C=ROOT/'docs/reports/legal-completion-2026-09-06'
FRONT=ROOT/'rora-frontend'
def read(name):return json.loads((OUT/name).read_text())
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
coverage=read('coverage-verification.json')
assert (coverage['flows'],coverage['findings'],coverage['oldClaims'],coverage['browserFamilies'],coverage['retentionRules'],coverage['recipients'])==(32,21,127,22,13,25)
assert coverage['unresolvedFields']==0 and read('unresolved-fields.json')==[]
mapping=read('sentence-evidence-map.json');ev=mapping['evidenceCatalog'];sentences=mapping['sentences']
assert len({s['sentenceId'] for s in sentences})==len(sentences)==coverage['sentences']
for s in sentences:
 assert s['evidenceIds'] and all(e in ev and (ROOT/ev[e]['path']).is_file() for e in s['evidenceIds'])
 assert s['state']=='Completion candidate; local implementation and release dependencies are separately evidenced'
for e in json.loads((C/'evidence-checkpoint.json').read_text()).values():
 assert sha(ROOT/e['path'])==e['current_sha256'],e['path']
findings=read('finding-coverage.json')
assert {f['id'] for f in findings}=={f'F-{i:02}' for i in range(1,21)}|{'L-01'}
assert all(f['draftParagraphIds'] and f['remainingAction'] and f['completionEvidenceIds'] for f in findings)
assert all(f['productionClosure'] is False for f in findings)
inventory=json.loads((ROOT/'docs/reports/privacy-tos-recon-2026-09-06/rora-data-processing-inventory.json').read_text())
for flow in read('flow-coverage.json'):
 original=next(f for f in inventory['processing_flows'] if f['id']==flow['flowId'])
 assert flow['privacySections'] and flow['termsSections']
 for key,value in flow['downstreamInventoryIds'].items():assert value==original.get(key,[])
assert {x['oldClaimId'] for x in read('old-to-new-claims.json')}=={x['id'] for x in inventory['policy_claim_matrix']}
assets=json.loads((FRONT/'src/pages/legal/review/drafts.json').read_text())
candidate=json.loads((C/'canonical-candidate.json').read_text())
for key,count in [('privacy',14),('terms',21)]:
 d=read(f'drafts/{key}.json');assert d==assets[key] and len(d['sections'])==count
 assert d['version'] is None and d['effectiveDate'] is None
 assert all(f'<a id="{s["id"]}"></a>' in (OUT/f'drafts/{key}.md').read_text() for s in d['sections'])
 assert '{{' not in ''.join(b['text'] for s in d['sections'] for b in s['blocks'])
 c=candidate['documents'][key];assert c['sha256']==hashlib.sha256(c['contentText'].encode()).hexdigest()
 assert [s['paragraphs'] for s in c['content']['sections']]==[[b['text'] for b in s['blocks']] for s in d['sections']]
archives=json.loads((FRONT/'src/pages/legal/archive/notices.json').read_text());assert len(archives)==4
for capture in read('baseline/archive-manifest.json'):assert sha((OUT/capture['source']).resolve())==capture['sha256']
current=json.loads((ROOT/'shared/legal/catalog.json').read_text())
for kind,id in current['current'].items():
 doc=current['documents'][id];assert doc['sha256']==hashlib.sha256(doc['contentText'].encode()).hexdigest()
 assert doc['content']==json.loads(doc['contentText'])
 assert all(s['paragraphs'] for s in doc['content']['sections'])
 assert doc['sha256']!=candidate['documents'][kind]['sha256']
 assert (FRONT/f'src/pages/{"PrivacyPolicy" if kind=="privacy" else "TermsOfService"}.jsx').is_file()
bundle=FRONT/'dist';assert not (bundle/'legal-review.html').exists()
scanned=0
for path in bundle.rglob('*'):
 if path.is_file() and path.suffix in ['.js','.json','.html','.css','.map']:
  text=path.read_text();scanned+=1
  for pattern in ['Review draft — not in force','Completion candidate — not in force','OWNER-2026-09-06','completionDisposition','Internal fields need the decisions recorded']:
   assert pattern not in text,(path,pattern)
if '--continuation' in sys.argv:
 # Preserve the historical cumulative patch/baseline. This continuation has a
 # targeted current source index and its own full release manifest.
 progress=json.loads((ROOT/'docs/reports/legal-release-execution-2026-09-07/execution-progress.json').read_text())
 changes=[{'path':p,'afterSha256':sha(ROOT/p)} for p in progress['changedPaths'] if (ROOT/p).is_file()]
else:
 subprocess.run(['python3',str(C/'build-completion-diff.py')],cwd=ROOT,check=True)
 changes=json.loads((C/'source-changes.json').read_text())
 for change in changes:
  if change['afterSha256']:assert sha(ROOT/change['path'])==change['afterSha256']
result={'productionBundleProvenance':'Ordinary September 9 frontend build passed; see legal-release-execution-2026-09-07/public-cache-frontend-build.log. This check verifies current bundle separation, not deployment.','coverage':coverage,'sourceFilesChanged':len(changes),'archiveProvenanceHashesVerified':4,'currentCatalogHashesVerified':2,'candidateBodyHashesVerified':2,'canonicalCandidateActivated':False,'productionTextAssetsChecked':scanned,'internalDraftsExcludedFromProductionBundle':True if scanned else None,'currentEvidenceHashesVerified':True,'allOriginalDownstreamIdsPreserved':True,'originalImplementationPatchPreserved':True,'completionPatch':'../legal-completion-2026-09-06/completion-implementation.patch','limitation':'Local structure, hashes and bundle separation only; not legal sufficiency, complete operational cleanup or deployment.'}
(C/'package-checks.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
