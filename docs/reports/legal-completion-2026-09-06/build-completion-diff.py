"""Compare only this completion pass to its fresh dirty-tree baseline."""
from pathlib import Path
import json,hashlib,difflib,subprocess,shutil
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
start=json.loads((OUT/'task-start.json').read_text());snap=Path(start['snapshot_root'])
before={f['path']:f for f in start['files']}
roots=['backend-logic','rora-frontend','rora-landing','shared','embed-worker','aestheticBuilder','docs/reports/legal-update-2026-09-06']
exclude={'node_modules','.git','dist','test-results','playwright-report','__pycache__','baseline'}
suffixes={'.js','.jsx','.mjs','.cjs','.ts','.tsx','.json','.py','.sql','.md','.css','.html','.csv'}
paths={rel for rel in before if any(rel.startswith(root+'/') for root in roots) and not set(Path(rel).parts)&exclude and Path(rel).suffix in suffixes}
paths.update([
'aestheticBuilder/discoverEmergentSeeds.js','embed-worker/rora_embed_worker.py',
'backend-logic/intelligenceArch/contract/legalInputBoundary.mjs','backend-logic/mediaArch/ownedMedia.js',
'backend-logic/roraArch/contracts/legalCatalog.js','backend-logic/roraArch/models/lifecycleVisibility.js',
'backend-logic/roraArch/services/accountCleanupService.js','backend-logic/roraArch/services/accountLifecycleScheduler.js',
'backend-logic/shared/logPrivacy.js','backend-logic/tests/legalCompletion.test.mjs','backend-logic/tests/legalCompletionPgProof.mjs',
'backend-logic/tests/legalWorkerPrivacy.test.py','backend-logic/tests/legalAuthBoundary.test.mjs','backend-logic/tests/legalLifecyclePgProof.mjs','backend-logic/tests/logPrivacy.test.mjs',
'rora-frontend/src/components/DeletionRecovery.jsx','rora-frontend/src/pages/legal/CurrentPolicy.jsx','rora-frontend/src/pages/legal/currentLegal.js',
'rora-frontend/tests/visual/legal-completion.spec.ts','shared/legal/catalog.json',
'docs/reports/legal-update-2026-09-06/completion-overrides.py',
])
paths.update(str(p.relative_to(ROOT)) for p in (ROOT/'backend-logic/scripts/sql').glob('2026-09-06_legal_*.sql'))
# Include the later authorized refinement so this cumulative patch does not
# omit a new dependency imported by a changed original file.
refinement_manifest=OUT/'refinement/source-changes.json'
if refinement_manifest.exists():
 paths.update(x['path'] for x in json.loads(refinement_manifest.read_text()) if x['path'].startswith(('backend-logic/','rora-frontend/','shared/')))
final_manifest=ROOT/'docs/reports/legal-final-repair-2026-09-07/source-changes.json'
if final_manifest.exists():
 paths.update(x['path'] for x in json.loads(final_manifest.read_text()) if x['path'].startswith(('backend-logic/','rora-frontend/','shared/','scripts/')))
admin_manifest=ROOT/'docs/reports/privacy-admin-coverage-2026-09-07/source-changes.json'
if admin_manifest.exists():
 paths.update(x['path'] for x in json.loads(admin_manifest.read_text()) if x['path'].startswith(('backend-logic/','rora-frontend/','shared/','scripts/')))
changes=[];patch=[]
for rel in sorted(paths):
 actual=ROOT/rel
 if rel in before:
  src=snap/rel
  assert src.is_file(),rel
  old=src.read_bytes();assert hashlib.sha256(old).hexdigest()==before[rel]['sha256'],rel
  provenance='Fresh task-start working-tree snapshot'
 elif rel.startswith(('embed-worker/','aestheticBuilder/')):
  # These two roots were omitted from the copy set. Only use HEAD where the
  # task-start porcelain record proves the path was clean then.
  status=(OUT/'task-start-status.txt').read_text()
  assert rel not in status,('Missing pre-edit baseline for dirty path',rel)
  result=subprocess.run(['git','show',f"{start['head']}:{rel}"],cwd=ROOT,capture_output=True)
  old=result.stdout if result.returncode==0 else b''
  provenance='HEAD verified clean in captured task-start status; root absent from initial copy set'
 else:
  old=b'';provenance='Absent from complete captured root at task start'
 new=actual.read_bytes() if actual.exists() else b''
 if old==new:continue
 try: a=old.decode();b=new.decode()
 except UnicodeDecodeError:continue
 dest=OUT/'baseline'/rel
 if old:
  dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(old)
 changes.append({'path':rel,'beforeSha256':hashlib.sha256(old).hexdigest() if old else None,'afterSha256':hashlib.sha256(new).hexdigest() if new else None,'provenance':provenance})
 patch.extend(difflib.unified_diff(a.splitlines(True),b.splitlines(True),fromfile=f'a/{rel}' if old else '/dev/null',tofile=f'b/{rel}' if new else '/dev/null'))
(OUT/'completion-implementation.patch').write_text(''.join(patch))
(OUT/'source-changes.json').write_text(json.dumps(changes,indent=2)+'\n')
# Original first-pass evidence is immutable in this pass.
prior='docs/reports/legal-update-2026-09-06/implementation.patch'
checkpoint=json.loads((OUT/'original-patch-checkpoint.json').read_text())
assert hashlib.sha256((ROOT/prior).read_bytes()).hexdigest()==checkpoint['sha256']
print('Completion diff:',len(changes),'source/generated-document files;',sum(len(x) for x in patch),'text characters. Original patch preserved.')
