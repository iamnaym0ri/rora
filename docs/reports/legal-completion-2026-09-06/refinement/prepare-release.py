"""Prepare reproducible catalog/SQL changes; no database or deployment access."""
import argparse, copy, difflib, hashlib, json
from datetime import date
from pathlib import Path
from notice_package import write_notice_package
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[3]
p=argparse.ArgumentParser()
p.add_argument('--version',default='2026-09-09.r6')
p.add_argument('--effective-date')
p.add_argument('--publication-facts-confirmed',action='store_true')
p.add_argument('--operations-confirmed',action='store_true')
p.add_argument('--liability-approved',action='store_true')
a=p.parse_args()
if a.effective_date: date.fromisoformat(a.effective_date)
ready=False
release=OUT/'release';release.mkdir(exist_ok=True)
current=json.loads((ROOT/'shared/legal/catalog.json').read_text())
candidate=json.loads((OUT.parent/'canonical-candidate.json').read_text())
readiness=json.loads((ROOT/'docs/reports/legal-final-repair-2026-09-07/readiness.json').read_text())
hashes={kind:d['sha256'] for kind,d in candidate['documents'].items()}
requirements={g['id']:g['status']=='verified' and bool(g['evidenceRefs']) and all((ROOT/ref).is_file() for ref in g['evidenceRefs']) for g in readiness['gates']}
requirements['reviewedFinalDocuments']=readiness.get('reviewedDocumentHashes')==hashes
# Old boolean flags alone cannot manufacture readiness. Each concrete gate
# needs responsible-person evidence tied to the final, reviewed document pair.
ready=bool(a.effective_date and all(requirements.values()))
next_catalog=copy.deepcopy(current)
# Keep the approved r5 history and reuse its Terms identity when only Privacy
# changes. A new Privacy draft does not inherit approval of its predecessor.
previous=json.loads((release/'catalog.next.json').read_text()) if (release/'catalog.next.json').exists() else current
next_catalog['documents'].update(copy.deepcopy(previous['documents']))
approval=json.loads((ROOT/'docs/reports/legal-release-execution-2026-09-07/owner-approval-2026-09-08.json').read_text())
for kind,d in candidate['documents'].items():
 assert json.loads(d['contentText'])==d['content']
 assert hashlib.sha256(d['contentText'].encode()).hexdigest()==d['sha256']
 doc={k:d[k] for k in ['kind','sha256','contentText','content']}
 approved_id=approval['documents'][kind]
 version=approved_id.split(':')[1] if d['sha256']==approval['documentHashes'][kind] else a.version
 doc.update(version=version,id=f'{kind}:{version}:{d["sha256"][:16]}',effectiveDate=a.effective_date)
 if doc['id'] in next_catalog['documents']: assert next_catalog['documents'][doc['id']]==doc,'Immutable version collision'
 next_catalog['documents'][doc['id']]=doc;next_catalog['current'][kind]=doc['id']
notice_path=ROOT/'docs/reports/legal-release-execution-2026-09-07/changes-notice.json'
notice=json.loads(notice_path.read_text())
notice.update(documents=next_catalog['current'],documentHashes=hashes,documentVersion=a.version,
 wordingStatus={kind:'owner_approved_unchanged' if hashes[kind]==approval['documentHashes'][kind] else 'updated_draft_not_covered_by_r5_approval' for kind in hashes})
notice_path.write_text(json.dumps(notice,ensure_ascii=False,indent=2)+'\n')
write=lambda f,d:(release/f).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
write('catalog.next.json',next_catalog)
# Rollback keeps new historical documents readable and does not erase any assent.
rollback=copy.deepcopy(next_catalog);rollback['current']=current['current'];write('catalog.rollback.json',rollback)
q=lambda s:"'"+s.replace("'","''")+"'"
def sql_pair(c):return ','.join(q(c[k]) for k in ['terms','privacy'])
def transition(before,after):
 return ["DO $release$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_current_documents WHERE singleton AND (terms_id,privacy_id)=("+sql_pair(before)+")) THEN RAISE EXCEPTION 'unexpected_legal_selection'; END IF; END $release$;",
 "UPDATE public.legal_current_documents SET (terms_id,privacy_id)=("+sql_pair(after)+") WHERE singleton;"]
lines=['-- Generated proposed activation. No statement here records user agreement.','BEGIN;']
if not ready:lines += ["DO $blocked$ BEGIN RAISE EXCEPTION 'release_prerequisites_unresolved_regenerate_after_review'; END $blocked$;"]
lines += ['LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;']
for kind,id in next_catalog['current'].items():
 d=next_catalog['documents'][id]
 lines += ['INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES('+','.join(q(d[k]) for k in ['id','kind','version','sha256','contentText'])+') ON CONFLICT DO NOTHING;',
 "DO $verify$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_documents WHERE id="+q(id)+" AND sha256="+q(d['sha256'])+" AND content_text="+q(d['contentText'])+") THEN RAISE EXCEPTION 'immutable_document_mismatch'; END IF; END $verify$;"]
lines += transition(current['current'],next_catalog['current'])+["SELECT clock_timestamp() AS database_activated_at; -- capture receipt; this is not the frontend publication time",'COMMIT;']
(release/'activate.sql').write_text('\n'.join(lines)+'\n')
(release/'rollback.sql').write_text('\n'.join(['-- Restore selection only; retain immutable documents and acceptance events.','BEGIN;','LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;']+transition(next_catalog['current'],current['current'])+['COMMIT;'])+'\n')
before=json.dumps(current,ensure_ascii=False,indent=2)+'\n';after=json.dumps(next_catalog,ensure_ascii=False,indent=2)+'\n'
(release/'catalog-activation.patch').write_text(''.join(difflib.unified_diff(before.splitlines(True),after.splitlines(True),fromfile='a/shared/legal/catalog.json',tofile='b/shared/legal/catalog.json')))
bindings=[
 'shared/legal/releaseGuard.mjs','backend-logic/server.js','backend-logic/middlewares/legalReleaseBoundary.js',
 'backend-logic/middlewares/requireAuth.js','backend-logic/shared/legalCaseWorkflow.js',
 'backend-logic/roraArch/models/lifecycleVisibility.js','backend-logic/roraArch/models/signupEligibilityModel.js',
 'backend-logic/roraArch/services/signupEligibilityService.js','backend-logic/roraArch/services/authOnboardingService.js',
 'backend-logic/roraArch/services/accountLifecycleScheduler.js','backend-logic/roraArch/services/accountDeletionService.js',
 'backend-logic/scripts/sql/2026-09-07_legal_eligibility.sql','shared/auth/birthdayPolicy.js',
 'backend-logic/intelligenceArch/contract/legalInputBoundary.mjs','backend-logic/intelligenceArch/invoke.mjs','backend-logic/intelligenceArch/execute.mjs',
 'rora-frontend/src/pages/Contact.jsx','rora-frontend/src/pages/auth/BirthdayFields.jsx','rora-frontend/src/pages/auth/screenBirthday.js',
 'rora-frontend/src/pages/auth/BirthdayCompletion.jsx','rora-frontend/src/pages/auth/signup-layout.css','rora-frontend/src/pages/VerseGenerateFlow.jsx',
 'rora-frontend/src/components/DeletionRecovery.jsx','rora-frontend/vite.config.js',
 'backend-logic/roraArch/services/audienceMetricsService.js','backend-logic/roraArch/models/audienceDailyModel.js',
 'backend-logic/roraArch/contracts/audienceMetrics.js','backend-logic/scripts/computeAudienceDaily.mjs',
 'backend-logic/moderationArch/privilege/privilegeRouter.js','backend-logic/moderationArch/privilege/privilegePolicyGate.js',
 'backend-logic/moderationArch/privilege/privilegeAuditService.js','backend-logic/roraArch/contracts/accountDeletion.js',
 'backend-logic/scripts/sql/2026-09-06_legal_purge_authority.sql','backend-logic/scripts/sql/2026-09-06_legal_retention.sql',
]
# Bind every changed runtime source in the isolated release, including jobs.
# Catalog and manifest validate themselves; including either here would make
# installing the selected catalog invalidate the source manifest.
import subprocess
# Reuse the already established source set. The continuation checkpoint adds
# specific edits, avoiding another walk through thousands of snapshot entries.
prior_release=json.loads((ROOT/'shared/legal/release.json').read_text())
bindings+=list(prior_release.get('sourceBindings',{}))
changed=subprocess.check_output(['git','diff','--name-only','-z','HEAD'],cwd=ROOT,text=True).split('\0')
progress=ROOT/'docs/reports/legal-release-execution-2026-09-07/execution-progress.json'
if progress.exists():changed+=json.loads(progress.read_text())['changedPaths']
for file in changed:
 if (ROOT/file).is_file() and '/priv-portal-dist/' not in file and file.startswith(('backend-logic/','rora-frontend/src/','rora-admin-portal/src/','embed-worker/','aestheticBuilder/','scripts/','shared/auth/')) and Path(file).suffix in ('.js','.jsx','.mjs','.py','.sql','.json') and '/tests/' not in file and '/proofs/' not in file and '/node_modules/' not in file:
  bindings.append(file)
bindings += [str(f.relative_to(ROOT)) for f in (ROOT/'infra/legal-release').iterdir() if f.is_file()]
bindings += [str(f.relative_to(ROOT)) for f in (ROOT/'infra/cloudflare').iterdir() if f.is_file() and f.name in ('cache-rules.json','purge-runbook.md','README.md')]
bindings += ['docs/reports/legal-final-repair-2026-09-07/readiness.json','docs/reports/legal-release-execution-2026-09-07/changes-notice.json']
for gate in readiness['gates']:
 if gate['status']=='verified': bindings += gate['evidenceRefs']
bindings=sorted(set(bindings))
runtime={'intendedSelection':next_catalog['current'],'documentHashes':hashes,'effectiveDate':a.effective_date,
 'activationAllowed':ready,'requirements':requirements,'featureProfile':'rora-mvp-16-final-repair',
 'sourceBindings':{f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in bindings}}
write('release.next.json',runtime)
(ROOT/'shared/legal/release.json').write_text(json.dumps(runtime,ensure_ascii=False,indent=2)+'\n')
manifest={'state':'ready for separately controlled release' if ready else 'prepared, blocked from activation', 'selectedNow':current['current'],'intendedSelection':next_catalog['current'],'documentVersion':a.version,'effectiveDate':a.effective_date,'publicationDate':None,'requirements':requirements,'activationAllowed':ready,'files':{f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in release.iterdir() if f.is_file() and f.name!='manifest.json'}}
write('manifest.json',manifest)
approval_record=ROOT/'docs/reports/legal-release-execution-2026-09-07/owner-approval-2026-09-08.json'
if approval_record.exists():
 write_notice_package(ROOT,release,next_catalog,a.effective_date)
print(json.dumps({k:manifest[k] for k in ['state','intendedSelection','effectiveDate','activationAllowed']},indent=2))
