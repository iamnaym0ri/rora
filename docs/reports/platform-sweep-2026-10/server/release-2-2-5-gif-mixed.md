# Release 2.2.5: W-10 provider GIFs with ordinary media

Base: `7b7ffd6c384a27fac384fd246d4a84fc632cc174` (#1886).
Task: `server-fix-continue`, execution `server-mw1d24dr-2wfbx`, attempt1.
Criterion: owner PLATFORM-SWEEP 2.2.5 W-10 directive305, pinned 3 November 2026;
ASVS 5.0.0 Level 2. PS-FUNC-API-073 remains **open, partially implemented**.

## Result and reproduced gap

The input worker sent every object in a mixed Main/Look Into message through
classification. `before.txt` executes that exact input's actual screen function
with synthetic objects and mocked I/O: both the provider GIF and ordinary image
were fetched/classified. The new worker fetches/classifies only the ordinary
object. Same digest on a different object does not grant an exception.

The database now returns canonical provider objects for an exact checking DM
admission/revision. Eligibility requires migration31's current owner/stage/L1
proof, exact object ID, bucket/key, digest, MIME and length, live ownership and no
part/parent substitution. Explicit holds, human decisions, other subject types
and origins do not receive an exception. A proof lookup failure retries before
fetching or classifying; it never becomes a pass. Existing bounded worker job
failure handling remains responsible for exhausting unsuccessful attempts.

Provider records retain identity and an internal `providerGifL1:true` marker,
with empty capabilities and no fabricated classifier result. Only ordinary
objects determine the aggregate assessment. Ordinary video, animated image,
PDF/audio parts, refusal, review, pending and failure paths retain their existing
assessment behavior. Every object still appears in the result. The internal
marker changes no client response contract, endpoint or capability gate.

Migration33 independently checks every claimed exception against the canonical
admission and current durable proof. It requires one-to-one object coverage,
including object ID/digest and parent/part identity. Ordinary decoder class and
failed-fetch byte details are not used as proof identity; marked provider entries
must additionally match the canonical MIME/length and image class. Global image
requirements are removed only when every canonical image belongs to a valid
exception. In particular, GIF plus video retains video requirements; another
ordinary image or image part retains image requirements. Reported class labels
cannot remove canonical requirements.

The actual automated decision writer and release predicate both revalidate.
Expiry/deletion/match before apply yields stale, with no release. A confirmed
edge found during implementation is handled transactionally: proof can expire
between assessment storage and release. If release finds that loss of proof, the
writer raises and rolls back assessment/job completion, allowing the existing
worker finalizer to retry. It cannot mark that job done while leaving the
message checking. Human precedence still runs before the exception validation.

Migration32's provider-only immediate release stays assessment-free. This chunk
makes no claim that a message containing ordinary media can bypass those media's
checks. Existing receipt-first sends, current authorized response reads and
release outbox remain unchanged.

## Verification and limits

I / isolated, disposable PostgreSQL17: **15/15** checks in
`backend-logic/tests/providerGifMixed.pgproof.mjs`. The harness carries the
previous schema bootstrap, actual captured admission/record/release functions,
migrations31/32 and fresh captured automated decision/release predicate. It adds
migration33 and proves:

- apply/reapply and exact guarded function identities; pure-provider release;
- actual service_role and rora_media_worker proof reads; anon/authenticated denied;
- Main and Look Into mixed release, one outbox on replay, GIF plus video;
- ordinary image requirements survive reported class changes;
- ordinary refuse/review/pending/unavailable outcomes;
- forged flags, duplicate/missing objects, changed MIME/bytes and part markers;
- another owner's same digest, deleted ownership, newly matched or expired proof;
- expiry inside the apply transaction rolls back assessment/job completion, then
  a successful retry releases;
- human precedence, hold_all and ordinary-media control;
- lock-first rollback blocks behind a concurrent UPDATE, preserves populated
  messages/results/outbox/proof, restores both exact definitions, and reapplies.
  The rollback negative control restores the old GIF+video image requirement.

Schema doubles remain explicit: only required table columns/keys are recreated;
external account/contact predicates and the stage publication trigger are
fixtures. No provider, production credential, real media or live write is used.
This is not an entire production-schema rehearsal. Existing31/32 proof carries
for unaffected catalog/receipt/storage boundaries.

I / actual worker functions with mocked database/storage/classifier edges:
**10/10** new `provider_gif_contract.py` checks, automatically included in the
existing CI worker job. Both worker modes and both DM types are exercised.
Same-bytes isolation, video, ordinary negative outcomes, PDF parts, forged flags,
malformed/unavailable proof reads and result-marker validation pass. The existing
**7/7 worker CI proof files** pass (includes these10); the released/per-URL/legacy
worker controls also pass **5/5**. No classifier output is claimed as live vendor
proof. Main/Look Into API send handlers did not change, so #1886's204 Vitest and37
node service checks carry without rerunning them.

Initial harness failures were corrected: the bootstrap lacked an existing20
helper; the human-state fixture needed the existing decision writer flag; the
rollback observer originally shared the waiting connection; ordinary worker
mocks needed the real assessor's field filtering and transient-error shape.
They are not reported as product regressions. Final evidence is `postgres.txt`,
`worker-ci.txt`, `worker-released.txt` and `before.txt`.

C / input/control: exact base fetched;6/6 input artifact hashes match; SSH push
dry-run passes. Inbox read once through1887; #1884 android5ad07210 changes W-21
client behavior and requests no binding fold. One own worker binding refreshed;
357 integrity-valid, activationAllowed=false. All three deployment guards false.
Syntax/whitespace and explicit changed-file secret scan are in `checks.txt`.
No build, install, dependency change or check_go action was needed.

## Migration33: grant entry and rollback

Sensitivity: **moderation decision authority**, preapproved under the owner sweep
rule. New helper functions and two catalog-bound function patches; no new table,
row rewrite, backfill, deletion, type change or existing table grant/RLS change.
Five helpers have fixed search paths and PUBLIC/anon/authenticated execute revoked.
Only the proof reader/result validator/required-capability helper are executable
by service_role/rora_media_worker; object helpers remain private.

Prerequisites:31 then32. Both patched functions must equal the fresh captured
catalog definitions or their exact33 versions; unexpected drift aborts. Before
patching, a five-second lock timeout and ACCESS EXCLUSIVE locks on admissions,
media jobs, upload stages and provider clearances fence competing activity.
Runtime proof reads are demonstrated under both service_role and rora_media_worker.
D-066 new-table read is not applicable:33 creates no table;31's D-066 proof carries.

Fresh production **read only**: `catalog.mjs` used rora_audit_ro and the existing
read-only transaction helper; `catalog.json` records every query, transaction
identity/read-only setting, three existing definitions and their ACL/config/hash.
No personal rows or values were selected. A separate helper-catalog.json query
confirms all five new helper names absent (count0), also under rora_audit_ro.
SQL33 applied/reapplied/rolled back **only on disposable PostgreSQL**, never live.

Owner combined grant order: apply31/32/33 from reviewed source, then update the
worker. No variable change is required. Starting this worker without33 causes
retryable proof reads; do not reverse that order. Verify live function hashes,
fixed search paths and role ACLs, worker-role proof read, pure-provider and mixed
ordinary-media outcomes, and release outbox/receipt behavior in the granted smoke.
These live checks remain unverified here.

Rollback: first stop/drain the updated worker and restore the prior reviewed
worker; then execute33 rollback. It locks before restoring both exact old
functions and makes the proof reader return no exceptions. Unused helper
signatures/ACLs and all stored records remain, preserving history and dependencies.
Rollback rewrites/deletes no data and needs no destructive backup step. Existing
released messages stay released; ordinary screening applies to subsequent work.
Reapply is proven. If rolling back31/32 too, use their separate reviewed sequence.

Exact migration and rollback SHA-256 are in `migration-hashes.txt` beside this
report's evidence; the final handoff binds both files to the source commit.

## Remaining work and handoff

W-10 remaining: Hub provider staging/send and five comment GIF routes; the exact
owner failed-GIF request is still not live-correlated. Provider-exception public
wording needs alignment before shipping; the existing client Hub gate stays
false on old R. Then W-04/05/06/09/22/24/26, C-PRIV/P3s, call server needs and
inert encryption groundwork last. No release/assembly readiness claim.

D/O: live/installed R2.2.4 receipts carry. No deploy, environment change, user
email, production mutation, social action or device operation. MAIN UI TOUCHED:
none. SWEEP-SOCIAL ledger delta:0. Skills used:none.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-gif-mixed.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-mixed/
