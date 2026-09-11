"""Preserve the original inventory; add one closure table and this pass's diff."""
from pathlib import Path
import json,hashlib,difflib
OUT=Path(__file__).resolve().parent;ROOT=OUT.parents[3]
sha=lambda b:hashlib.sha256(b).hexdigest()
base=OUT/'baseline'
new=[
'shared/auth/birthdayPolicy.js',
'backend-logic/roraArch/services/signupEligibilityService.js',
'backend-logic/roraArch/models/signupEligibilityModel.js',
'backend-logic/scripts/sql/2026-09-07_legal_eligibility.sql',
'backend-logic/shared/legalCaseWorkflow.js',
'backend-logic/tests/signupEligibility.test.mjs',
'backend-logic/tests/signupEligibilityModel.test.mjs',
'backend-logic/tests/signupEligibilityPgProof.mjs',
'backend-logic/tests/legalCaseWorkflow.test.mjs',
'backend-logic/tests/noExternalServices.mjs',
'rora-frontend/src/pages/auth/screenBirthday.js',
'rora-frontend/scripts/verifyLegalReleasePreview.mjs',
'docs/reports/legal-completion-2026-09-06/refinement/prepare-release.py',
'docs/reports/legal-completion-2026-09-06/refinement/build-report.py',
'docs/reports/legal-completion-2026-09-06/refinement/owner-operations.md',
'docs/reports/legal-completion-2026-09-06/refinement/child-access-review.md',
'docs/reports/legal-completion-2026-09-06/refinement/release-runbook.md',
'docs/reports/legal-completion-2026-09-06/refinement/report.md',
'docs/reports/legal-completion-2026-09-06/refinement/verification.md',
]
paths={str(p.relative_to(base)) for p in base.rglob('*') if p.is_file()}
paths.update(new)
# Generated maps and publication source live in the original package; retain its
# immutable recon/baseline while capturing the authorized refinement outputs.
paths.update(str(p.relative_to(ROOT)) for p in (ROOT/'docs/reports/legal-update-2026-09-06').glob('*.json'))
paths.update(str(p.relative_to(ROOT)) for p in (ROOT/'docs/reports/legal-update-2026-09-06/drafts').glob('*'))
changes=[];patch=[]
for rel in sorted(paths):
 p=ROOT/rel;old=base/rel
 if not p.is_file():continue
 if not old.is_file() and rel not in new: continue  # Existing generated artifact without a captured baseline: do not call it a new file.
 before=old.read_bytes() if old.is_file() else b'';after=p.read_bytes()
 if before==after:continue
 if p.suffix not in ['.js','.jsx','.mjs','.ts','.json','.sql','.py','.md','.css','.csv']:continue
 changes.append({'path':rel,'beforeSha256':sha(before) if old.is_file() else None,'afterSha256':sha(after),'baseline':'dirty checkout at task start' if old.is_file() else 'new refinement artifact'})
 patch.extend(difflib.unified_diff(before.decode().splitlines(True),after.decode().splitlines(True),fromfile='a/'+rel if old.is_file() else '/dev/null',tofile='b/'+rel))
(OUT/'source-changes.json').write_text(json.dumps(changes,indent=2)+'\n')
(OUT/'source.patch').write_text(''.join(patch))
old=json.loads((OUT.parent/'finding-dispositions.json').read_text())
rows=[
('LR-01','Source/isolated controls verified; active release and operations pending','P10, T16, Contact and Settings agree on 720-hour voluntary recovery, immediate hiding, explicit restore, archive/transfer and retries.','Lifecycle 8 proofs; completion PostgreSQL proofs; settings/recovery browser checks.','Historical bytes/copy reviews and actual purge scheduling remain release gates.'),
('LR-02','Refined and locally contained; active publication pending','P3/P7/P8 distinguish observations/inferences, personalization, stopping learning, reset, AI and external recipients. Existing unsafe optional workloads remain paused.','Learning/reset/post-reset stale-writer SQL checks; input boundary tests; preserved 32-flow evidence.','Provider configuration/terms, historical retained signals and all runtime surfaces need deployment evidence; no uniform no-training promise.'),
('LR-03','Partially fixed; legacy delivery unresolved','P6/P8 and T3/T4 distinguish Verse administration, public/unlisted/invite-only participation, conversation membership, Main publications and operator access. No E2EE or universal metadata-stripping claim.','Owned-media/Resource Core/private attachment SQL; resource contracts 131 and 29 assertions.','Historical public origin/CDN, private visual/attachment adapters and cached copies require environment cutover. Do not call all audiences proven from UI tests.'),
('LR-04','Retention categories refined; selected cleanup locally proved','P10 supplies account/DOB, temporary signup, content/conversation, inference, log, support and backup criteria; rights are actionable and distinct from recovery.','Actual expiry deletion in PostgreSQL; case deadlines/closure evidence; 13 original retention rules preserved.','Production maintenance and category-specific providers/backups/holds remain unverified. No global expiry invented.'),
('LR-05','Blocked on indispensable publication fact','Confirmed Joshua / naym0ri, Texas and the contact inbox consistently identify the known operator facts.','Owner instructions and exact P1/T1/Contact copy.','Obtain a legally sufficient publishable name/address arrangement for the actual offering; do not invent a surname, entity or home address.'),
('LR-06','Local process/drill complete; real operation unverified','Public routes, references, deadline handling, controlled evidence, response templates, reviewed underage restrictions and closure are concrete.','Synthetic case log/captured mail; reviewed report -> actual SQL restriction/closure; public/gated browser access.','Actual inbox receipt/reply/spam monitoring, removal/copy capability and real absence cover remain release conditions.'),
('LR-07','Exact candidate refined; selection pending','T6/T10/T11/T16/T17 narrow purpose/audience/duration, preserve contributors, and distinguish handover, closure and reconsideration.','legal-text.patch; archive/purge/other-author SQL; Contact links and public reader checks.','Publish the coordinated wording only after the supporting operational gates pass; archive is not indefinite personal retention.'),
('LR-08','Concrete recommendation prepared; owner choice pending','T19 keeps mandatory liability protections and no fixed consumer cap, with a qualified business-only greater-of-$100/prior-12-month-payments cap. T20/T21 avoid mandatory arbitration/county and blanket continued-use changes.','Exact old/new legal-text.patch; owner-decisions.md clause comparison; built canonical reader.','Confirm this specific consumer-liability tradeoff or a focused revised clause, then publication timing. No enforceability guarantee.'),
('AGE','Implemented and locally verified; deployment pending','16 remains fixed. Neutral calendar screen, eligible self-declaration, pre-credential decision, DB insert guard, missing/stored-invalid birthday handling, session retry resistance and operator-reviewed underage closure.','58 backend tests, 72 OAuth/auth assertions, 6 eligibility SQL proofs and integrated case/closure proofs.','Deploy new SQL before auth code. Session-based rejection is not fingerprinting/identity verification. Apply local child obligations and distinct known-under-13 handling.'),
('ASSENT-RELEASE','Exact activation/rollback and built canonical preview prepared; not activated','Immutable bytes/IDs, preserved history, non-upgrading legacy stamps, shown-pair records, stale/replay/failure gates and separate effective date.','Activation guard/stale/rollback PostgreSQL proof; 6 built canonical checks; legal acceptance/UUID browser cases.','Keep current pair until publication facts/T19/operations are resolved. Current wording gaps are not closed by an unselected candidate.'),
]
items=[{'id':i,'status':s,'change':c,'verification':v,'releaseConsequence':r,'productionVerified':False} for i,s,c,v,r in rows]
items += [{'id':f['id'],'status':f['completionDisposition'],'change':f['implementedChange'],'verification':', '.join(f['verification']) or 'source review; operational limitation retained','releaseConsequence':f['remainingAction'],'productionVerified':False} for f in old]
(OUT/'closure-register.json').write_text(json.dumps(items,indent=2)+'\n')
lines=['# Unified closure table — refinement, 7 September 2026','','This supplements the historical recon and supersedes completion status only where stated. **No row is production-verified.** Source refinement and release preparation do not close an active deployment or external-operation gap. Original F/L identifiers and all 32 downstream flow mappings remain separate and preserved.','','| ID | Status and change | Verification | Release consequence |','|---|---|---|---|']
for x in items: lines.append('| '+x['id']+' | **'+x['status']+'**. '+x['change']+' | '+x['verification']+' | '+x['releaseConsequence']+' |')
(OUT/'closure-register.md').write_text('\n'.join(lines)+'\n')
supp=[
 {'id':'REF-signup-eligibility','flows':['FL-signup','FL-oauth','FL-age'],'store':'signup_eligibility_decisions','data':'SHA-256 session key, session-keyed HMAC of eligible DOB, decision, bound pending token, expiry; rejected decision has no DOB hash/email/provider record','purpose':'neutral eligibility and same-session retry resistance','retention':'eligible 30 minutes; rejected 24 hours; expiry respected on reads and pruning RPC deletes expired rows','access':'service role; no anonymous/authenticated direct access','proof':'signupEligibilityPgProof.mjs','deployment':'prepared only'},
 {'id':'REF-account-eligibility','flows':['FL-age','FL-moderation','FL-deletion'],'store':'rora eligibility_review_* columns and existing closure plan snapshot','data':'review flag/reason/time/reference; case pointer for confirmed closure; full DOB stays private on account','purpose':'restrict use, investigated corrections and underage enforcement','retention':'active review followed by corrected-account or distinct closure lifecycle; narrow case records separately reviewed','access':'server/operator; session only receives booleans, not date/reason/reference','proof':'signupEligibilityModel.test.mjs, legalAuthBoundary.test.mjs, legalCompletionPgProof.mjs','deployment':'prepared only'},
 {'id':'REF-owner-case-index','flows':['FL-support','FL-moderation','FL-age','FL-deletion'],'store':'owner-selected restricted directory outside repository','data':'reference/category/receipt/deadline/responder/verification/action/closure and evidence pointers','purpose':'requests, removal, corrections, review and outcome tracking','retention':'active case; on closure remove unnecessary evidence and assign purpose-specific future review; no universal case TTL','access':'owner-only 0700 directory / 0600 index; encryption and real access arrangement remain operational requirements','proof':'legalCaseWorkflow.test.mjs captured transport only','deployment':'synthetic drill, no real mailbox'},
]
(OUT/'supplemental-processing-records.json').write_text(json.dumps(supp,indent=2)+'\n')
print(f'{len(changes)} refinement source/artifact changes; {len(items)} distinct closure rows; original 32-flow inventory unchanged.')
