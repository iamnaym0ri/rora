from pathlib import Path
import json,hashlib,re,subprocess
root=Path('/Users/josh/Projects/rora-main-b4');p=root/'.b5-builds/release-55a42b25-evidence';public=root/'.b5-builds/release-55a42b25/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app/public'
texts={str(f.relative_to(public)):f.read_text() for f in public.rglob('*') if f.is_file() and f.suffix in ['.js','.css','.html','.json']}
markers=['MAIN-B5-R4-DEV-ONLY','/__fixture__/service-notice','Development notice fixtures','Fixture uncertain','service-notice-controls']
for path,text in texts.items():
 for marker in markers+['rora-service-resume','rora-service-warning']:assert marker not in text,(path,marker)
css='\n'.join(t for f,t in texts.items() if f.endswith('.css'));rules=[{'selector':s,'body':b} for s,b in re.findall(r'([^{}]+)\{([^{}]*)\}',css) if '.rora-service-' in s and '.rora-service-access' not in s]
rule=lambda selector:';'.join(r['body'] for r in rules if r['selector']==selector)
assert 'background:#000' in rule('.rora-service-dialog')
assert 'border:1px solid #ffffff' in rule('.rora-service-dialog').lower()
assert 'color:#d83a7b' in rule('.rora-service-icon').lower()
assert 'outline:2px solid #d83a7b' in rule('.rora-service-actions button:focus-visible').lower()
for body in (r['body'] for r in rules):
 for color in ['#19191f','#393943','#302b39','#46414f','#bcb8c9','#d0cbd8','#cab4ff','#c7c4cf']:assert color not in body.lower(),(color,body)
prior=json.loads((root/'docs/reports/main-batch5/ios/review-client-a422d174/evidence/mobile-fixture-absence.json').read_text())
old={f['file']:f['sha256'] for f in prior['files']};cssFiles={f:hashlib.sha256(t.encode()).hexdigest() for f,t in texts.items() if f.endswith('.css')}
assert all(old[f]==h for f,h in cssFiles.items())
res={'source':'55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3','textAssetsScanned':len(texts),'fixtureMarkersAbsent':markers,'resumeAndWarningAbsent':True,'modalRules':rules,'cssHashes':cssFiles,'cssEqualToReviewedNormalMobileBuild':True}
(p/'modal-bundle.json').write_text(json.dumps(res,indent=2)+'\n');print(json.dumps(res,indent=2))
