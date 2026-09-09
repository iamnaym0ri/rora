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
new += ['backend-logic/mediaArch/cdnPurge.js','backend-logic/mediaArch/mediaInvalidation.js']
new += [str(p.relative_to(ROOT)) for p in (ROOT/'backend-logic/scripts/sql').glob('2026-09-08_*media*.sql')]
new += ['backend-logic/tests/'+name for name in ['combinedMediaAuthority.pgproof.mjs','mediaCacheInvalidation.test.mjs','mediaGatewayCachePolicy.test.mjs','moderationRemovalPurge.test.mjs','mediaDeliveryRevocation.test.mjs','mediaRemovalCompletion.test.mjs','mediaInvalidationRestart.pgproof.mjs','helpers/mediaInvalidationRestartWorker.mjs']]
paths={str(p.relative_to(base)) for p in base.rglob('*') if p.is_file()}
paths.update(new)
# Generated maps and publication source live in the original package; retain its
# immutable recon/baseline while capturing the authorized refinement outputs.
paths.update(str(p.relative_to(ROOT)) for p in (ROOT/'docs/archive/2026-09-09-consolidation/reports/legal-update-2026-09-06').glob('*.json'))
paths.update(str(p.relative_to(ROOT)) for p in (ROOT/'docs/archive/2026-09-09-consolidation/reports/legal-update-2026-09-06/drafts').glob('*'))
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
('LR-03','Integrated authority/cache repair proved locally; live delivery pending','P6/P8 and T3/T4 preserve actual Verse and conversation audiences. Exact trusted legacy references, actual Grunge/predefined context and sender/recipient DM authority repaired; 307 unsupported independent objects denied. No E2EE or universal metadata-stripping claim.','Combined-media PostgreSQL 11, HTTP/unit 15, gateway contracts 57, four-process retry proof and actual production authority outcomes; see execution evidence.','Effective edge configuration and real action/variant/known-copy denial require controlled cutover and both raw-origin closures. Two shared profile/persona images remain denied by orphan/unavailable contexts. Local proofs do not establish live edge behavior.'),
('LR-04','Retention categories refined; selected cleanup locally proved','P10 supplies account/DOB, temporary signup, content/conversation, inference, log, support and backup criteria; rights are actionable and distinct from recovery.','Actual expiry deletion in PostgreSQL; case deadlines/closure evidence; 13 original retention rules preserved.','Production maintenance and category-specific providers/backups/holds remain unverified. No global expiry invented.'),
('LR-05','Blocked on indispensable publication fact','Confirmed Joshua Nyamori, individual Texas operator publicly naym0ri; actual contact receives mail.','Owner instructions and exact P1/T1/Contact copy.','Name is settled. Resolve only actual territorial/representative/contact scope and specific appointments in publication-facts.md; no universal home-address or incorporation gate.'),
('LR-06','Local process/drill complete; real operation unverified','Public routes, references, deadline handling, controlled evidence, response templates, reviewed underage restrictions and closure are concrete.','Synthetic case log/captured mail; reviewed report -> actual SQL restriction/closure; public/gated browser access.','Actual inbox receipt/reply/spam monitoring, removal/copy capability and real absence cover remain release conditions.'),
('LR-07','Exact candidate refined; selection pending','T6/T10/T11/T16/T17 narrow purpose/audience/duration, preserve contributors, and distinguish handover, closure and reconsideration.','legal-text.patch; archive/purge/other-author SQL; Contact links and public reader checks.','Publish the coordinated wording only after the supporting operational gates pass; archive is not indefinite personal retention.'),
('LR-08','Verified complete: exact r5 wording approved','Owner-approved r5 T19 contains the stated US-resident ordinary contract/negligence cap and express exceptions, with separate non-US treatment. T20/T21 avoid mandatory arbitration/county and blanket continued-use changes.','Exact old/new legal-text.patch; owner-decisions.md clause comparison; built canonical reader.','Exact approval and T19 file hash recorded September 8; no repeat approval. Actual notice/effectiveness remains separate.'),
('AGE','Implemented and locally verified; deployment pending','16 remains fixed. Neutral calendar screen, eligible self-declaration, pre-credential decision, DB insert guard, missing/stored-invalid birthday handling, session retry resistance and operator-reviewed underage closure.','58 backend tests, 72 OAuth/auth assertions, 6 eligibility SQL proofs and integrated case/closure proofs.','Deploy new SQL before auth code. Session-based rejection is not fingerprinting/identity verification. Apply local child obligations and distinct known-under-13 handling.'),
('ASSENT-RELEASE','Exact activation/rollback and built canonical preview prepared; not activated','Immutable bytes/IDs, preserved history, non-upgrading legacy stamps, shown-pair records, stale/replay/failure gates and separate effective date.','Activation guard/stale/rollback PostgreSQL proof; 6 built canonical checks; legal acceptance/UUID browser cases.','Keep current pair until actual notice, scoped facts and operations are ready; T19 wording approval is settled. Current wording gaps are not closed by an unselected candidate.'),
]
items=[{'id':i,'status':s,'change':c,'verification':v,'releaseConsequence':r,'productionVerified':False} for i,s,c,v,r in rows]
items += [{'id':f['id'],'status':f['completionDisposition'],'change':f['implementedChange'],'verification':', '.join(f['verification']) or 'source review; operational limitation retained','releaseConsequence':f['remainingAction'],'productionVerified':False} for f in old]
# Preserve original finding IDs; add current execution dispositions in this same table.
execution=ROOT/'docs/reports/legal-release-execution-2026-09-07'
readiness=json.loads((ROOT/'docs/reports/legal-final-repair-2026-09-07/readiness.json').read_text())
for item in items:
    item['statusBeforeClosure']=item['status']
    if item['id']=='LR-08': disposition='verified complete'
    elif item['id'] in ['LR-02','F-18','F-20','L-01']: disposition='effectively contained'
    elif item['id'] in ['LR-03','LR-04','LR-05','LR-06','F-01','F-04','F-11','F-13','F-14','F-17']: disposition='unresolved before activation'
    else: disposition='performed at cutover'
    item['disposition']=disposition
    item['scope']='Exact wording approval' if item['id']=='LR-08' else 'Replacement source/local proofs; production implementation pending'
    item['closureEvidence']=['docs/reports/legal-release-execution-2026-09-07/document-behavior-closure.md','docs/reports/legal-release-execution-2026-09-07/report.md']
    item['status']=disposition+': '+item['status']
for gate in readiness['gates']:
    disposition='verified complete' if gate['status']=='verified' else 'unresolved before activation'
    items.append({'id':'GATE-'+gate['id'],'status':disposition,'disposition':disposition,'change':gate['action'],'verification':'; '.join(gate['evidenceRefs']),'releaseConsequence':gate['releaseConsequence'],'productionVerified':False,'scope':'Recorded prerequisite only; see evidence, not future deployed behavior'})
items.append({'id':'DB-PREPARATION','status':'verified complete','disposition':'verified complete','change':'Nine compatible immutable production migrations verified: original six plus three reviewed media amendments. External inventory action recorded separately without replay or ledger invention.','verification':'docs/reports/legal-release-execution-2026-09-07/production-media-after.json','releaseConsequence':'Preserve all applied identities; twelve dependent files remain (original ten plus two reviewed media postludes).','productionVerified':True,'scope':'Production ledger and stated authority RPC outcomes only, not application deployment or live edge behavior'})
for identity,action,proof in [
 ('CUTOVER-TRANSITION','Joshua runs the original ten immutable transitions plus the invalidation and final media-authority postludes, in the existing runner order under backup/writer/traffic controls.','migration-phases.json'),
 ('CUTOVER-ORIGINS','Close retired managed and live public bypass; verify original and identical-copy byte denial before reopening.','cache-repair-consumption.md'),
 ('DEPLOYED-IDENTITY','Verify actual frontend/backend/admin aliases/commits and exact selected policy hashes.','deployment-handoff.md'),
 ('DEPLOYED-CONTROLS','Verify newly serving age/assent, corrected-report, audiences, media, optional-purpose denial and lifecycle execution.','deployment-handoff.md')]:
    disposition='performed at cutover' if identity.startswith('CUTOVER') else 'verified after deployment'
    items.append({'id':identity,'status':disposition+' (pending)','disposition':disposition,'completed':False,'change':action,'verification':str((execution/proof).relative_to(ROOT)),'releaseConsequence':'Keep affected traffic held until actual results pass.','productionVerified':False})
(OUT/'closure-register.json').write_text(json.dumps(items,indent=2)+'\n')
lines=['# Unified closure table — combined September 8 release','','This supplements the historical recon and supersedes completion status only where stated. Nine compatible migration hashes are production-verified, preserving the original six; the external inventory action is not a legal-ledger migration. Exact unchanged r5 wording approval remains owner-verified. Twelve transitions and after-deployment rows remain pending. Effectively contained refers to the stated replacement scope, not an unclosed legacy origin. Source preparation never certifies future production behavior. Original F/L identifiers and all 32 downstream flow mappings remain separate and preserved.','','| ID | Status and change | Verification | Release consequence |','|---|---|---|---|']
for x in items: lines.append('| '+x['id']+' | **'+x['status']+'**. '+x['change']+' | '+x['verification']+' | '+x['releaseConsequence']+' |')
(OUT/'closure-register.md').write_text('\n'.join(lines)+'\n')
supp=[
 {'id':'REF-signup-eligibility','flows':['FL-signup','FL-oauth','FL-age'],'store':'signup_eligibility_decisions','data':'SHA-256 session key, session-keyed HMAC of eligible DOB, decision, bound pending token, expiry; rejected decision has no DOB hash/email/provider record','purpose':'neutral eligibility and same-session retry resistance','retention':'eligible 30 minutes; rejected 24 hours; expiry respected on reads and pruning RPC deletes expired rows','access':'service role; no anonymous/authenticated direct access','proof':'signupEligibilityPgProof.mjs','deployment':'prepared only'},
 {'id':'REF-account-eligibility','flows':['FL-age','FL-moderation','FL-deletion'],'store':'rora eligibility_review_* columns and existing closure plan snapshot','data':'review flag/reason/time/reference; case pointer for confirmed closure; full DOB stays private on account','purpose':'restrict use, investigated corrections and underage enforcement','retention':'active review followed by corrected-account or distinct closure lifecycle; narrow case records separately reviewed','access':'server/operator; session only receives booleans, not date/reason/reference','proof':'signupEligibilityModel.test.mjs, legalAuthBoundary.test.mjs, legalCompletionPgProof.mjs','deployment':'prepared only'},
 {'id':'REF-owner-case-index','flows':['FL-support','FL-moderation','FL-age','FL-deletion'],'store':'owner-selected restricted directory outside repository','data':'reference/category/receipt/deadline/responder/verification/action/closure and evidence pointers','purpose':'requests, removal, corrections, review and outcome tracking','retention':'active case; on closure remove unnecessary evidence and assign purpose-specific future review; no universal case TTL','access':'owner-only 0700 directory / 0600 index; encryption and real access arrangement remain operational requirements','proof':'closure-case-tests.log and closure-operations-proof.json; real private filesystem/service checks, synthetic contents','deployment':'private operator intake available before future Terms; original mail owner-confirmed received, reply pending'},
]
supp += [
 {'id':'REF-media-delivery-review','flows':['FL-media','FL-seed','FL-embedding','FL-publishing'],'store':'media_delivery_reviews, media_reference_origins, media_legacy_context_aliases','data':'object identity, rights basis, evidence reference, reviewer/time/expiry, public and stable-nonpersonal shared-cache approvals; trusted origin and exact legacy-context mapping','purpose':'restricted source/use and current delivery authorization, not permission for model training or unrelated processing','retention':'review expires for serving at review_until; underlying evidence retained only while necessary for applicable asset/rights/accountability purpose and assessed separately; no universal new rights-record clock','access':'service role; no anonymous/authenticated table access; no public reviewer/evidence details','proof':'combined-media-authority-proof.json and production-media-after.json','deployment':'compatible schema applied; zero independent asset approvals; full media application cutover pending'},
 {'id':'REF-media-removal-retry','flows':['FL-media','FL-mainmsg','FL-versemsg','FL-deletion','FL-personadelete','FL-moderation','FL-profile','FL-publishing'],'store':'media_cache_invalidation and media_removal_steps','data':'coalesced namespace generation, lease/token/times; account/thread/resource identity, step generation/status and bounded error codes; no sensitive URL list or provider response body','purpose':'complete controlled-media revocation, drain/refill invalidation and idempotent removal retry','retention':'completed removal steps pruned after 30 days; pending obligations retained for completion and review, never expired by completed-step clock; one namespace coordination row reused','access':'service role and claimed maintenance executor only','proof':'combined-media-authority-proof.json, combined-media-restart-proof.json and combined-media-final-tests.log','deployment':'SQL/runtime prepared and rehearsed; application transition and live executor not deployed'},
]
(OUT/'supplemental-processing-records.json').write_text(json.dumps(supp,indent=2)+'\n')
print(f'{len(changes)} refinement source/artifact changes; {len(items)} distinct closure rows; original 32-flow inventory unchanged.')
