"""Structural/evidence and production-boundary checks; no network or database."""
from pathlib import Path
import hashlib, json, re, difflib

OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
FRONT=ROOT/'rora-frontend'
def read(name): return json.loads((OUT/name).read_text())
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()

coverage=read('coverage-verification.json')
assert coverage['flows']==32 and coverage['findings']==21 and coverage['oldClaims']==127
assert coverage['browserFamilies']==22 and coverage['retentionRules']==13 and coverage['recipients']==25
mapping=read('sentence-evidence-map.json')
sentences=mapping['sentences'];ev=mapping['evidenceCatalog']
assert len({s['sentenceId'] for s in sentences})==len(sentences)==coverage['sentences']
for s in sentences:
    assert s['evidenceIds'] and all(e in ev for e in s['evidenceIds'])
    assert all((ROOT/ev[e]['path']).is_file() for e in s['evidenceIds'])
    assert s['state'] in ['Verified current behavior','Verified after a named implementation change','Confirmed operating practice or owner decision','Unresolved; cannot yet support the proposed claim','Future proposal; excluded from present-tense disclosure']
assert {f['id'] for f in read('finding-coverage.json')}=={f'F-{i:02}' for i in range(1,21)}|{'L-01'}
assert all(f['draftParagraphIds'] for f in read('finding-coverage.json'))
assert len(read('unresolved-fields.json'))==38

assets=json.loads((FRONT/'src/pages/legal/review/drafts.json').read_text())
for key,count in [('privacy',14),('terms',21)]:
    doc=read(f'drafts/{key}.json')
    assert doc==assets[key] and len(doc['sections'])==count
    assert doc['effectiveDate'] is None and doc['version'] is None
    assert len({s['id'] for s in doc['sections']})==count
    assert all(s['blocks'] for s in doc['sections'])
    assert all(f'<a id="{s["id"]}"></a>' in (OUT/f'drafts/{key}.md').read_text() for s in doc['sections'])

archives=json.loads((FRONT/'src/pages/legal/archive/notices.json').read_text())
assert len(archives)==4 and '{{' not in json.dumps(archives)
for capture in read('baseline/archive-manifest.json'):
    assert digest((OUT/capture['source']).resolve())==capture['sha256']

unchanged=['rora-frontend/src/pages/TermsOfService.jsx','rora-frontend/src/pages/PrivacyPolicy.jsx','backend-logic/roraArch/contracts/legalPolicy.js']
assert all((OUT/'baseline'/p).read_bytes()==(ROOT/p).read_bytes() for p in unchanged)
bundle=FRONT/'dist'
assert (bundle/'index.html').is_file()
assert not (bundle/'legal-review.html').exists()
patterns=['{{'+f['field']+'}}' for f in read('unresolved-fields.json')]
patterns+=['Review draft — not in force','Internal fields need the decisions recorded']
scanned=0
for path in bundle.rglob('*'):
    if path.is_file() and path.suffix in ['.js','.json','.html','.css','.map']:
        value=path.read_text();scanned+=1
        assert not any(pattern in value for pattern in patterns), f'Draft content found in production bundle: {path}'

changed=[];patch=[]
for baseline in sorted((OUT/'baseline').rglob('*')):
    rel=baseline.relative_to(OUT/'baseline')
    if not baseline.is_file() or str(rel).split('/')[0] not in ['backend-logic','rora-frontend']: continue
    actual=ROOT/rel
    if baseline.read_bytes()!=actual.read_bytes():
        changed.append(dict(path=str(rel),beforeSha256=digest(baseline),afterSha256=digest(actual),kind='modified from task-start snapshot'))
        patch.extend(difflib.unified_diff(baseline.read_text().splitlines(True),actual.read_text().splitlines(True),fromfile=f'a/{rel}',tofile=f'b/{rel}'))
new=['rora-frontend/legal-review.html','rora-frontend/src/pages/legal/LegalHistory.jsx','rora-frontend/src/pages/legal/archive/notices.json','rora-frontend/src/pages/legal/review/Review.jsx','rora-frontend/src/pages/legal/review/entry.jsx','rora-frontend/src/pages/legal/review/drafts.json','rora-frontend/tests/visual/legal-update.spec.ts']
for rel in new:
    path=ROOT/rel
    changed.append(dict(path=rel,beforeSha256=None,afterSha256=digest(path),kind='added by this task'))
    patch.extend(difflib.unified_diff([],path.read_text().splitlines(True),fromfile='/dev/null',tofile=f'b/{rel}'))
(OUT/'implementation.patch').write_text(''.join(patch))
(OUT/'verification/source-changes.json').write_text(json.dumps(changed,indent=2)+'\n')
result=dict(coverage=coverage,sourceFilesChanged=len(changed),canonicalBodiesAndBackendVersionsUnchanged=True,
    archiveProvenanceHashesVerified=4,productionTextAssetsChecked=scanned,internalDraftsExcludedFromProductionBundle=True,
    evidenceReferencesResolved=True,previewMatchesDrafts=True,sourcePatch='implementation.patch',
    limitation='Checks establish local structural coverage and bundle separation, not legal sufficiency, deployed behavior, vendor settings or acceptance history.')
(OUT/'verification/package-checks.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
