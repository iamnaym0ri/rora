# Call review corrections: 743 and 744

PLATFORM-SWEEP r3, server-address-review, execution server-mw31bckz-krqci.
Input iMac #2017 / be4a15a1-35dd-4ef1-b142-4b5f5afeb9d8; exact review artifacts
fetched at a4ac325ff7026fa9f2628fc0e7422983d47b48d3 and all four supplied hashes
verified. Product review base 9b58627cc71850960661e893f1dcbdde62f55570; starting
checkpoint d3def3967b33b15ce314012ef963e33c6fae22fd is documentation only.
The note's “2.2.4” label is stale: the validated input and corrections are 2.2.5.
Last delivered server handoff #2014. This is one fast-forward correction delta.

## Implemented, pending independent review and release

**PS-SEC-API-743 (server register PS-SEC-API-107):** create/replay now checks the
canonical existing call with the same verifyCallAccess and callPeersAllowed
rules as state/history/join, before returning either a replay or active-conflict
session. Current conversation membership alone was insufficient when a former
creator or active participant had left the thread. Block/restriction and minor
rules now deny these responses generically; unavailable participant reads return
503 without the call payload. Original operation identity and deadlines remain
unchanged. No client/native edits or authority relaxation.

**PS-FUNC-API-744 (server register PS-FUNC-API-108):** a signed webhook is stored
once under the existing unique provider/event ID. A duplicate cannot overwrite
the first verified payload. Events lacking an ID use a stable payload digest.
The new service-only process_call_webhook_v2 RPC locks the receipt, then the
session, and commits the transition, participant/event writes and processed=true
in one transaction. Failures leave the separately committed receipt pending.
Concurrent duplicates return success only after the original transaction has
committed; different terminal events also serialize on the session lock. V2
termination uses migration38's existing transition and immutable terminal time.
Legacy termination is atomic too. Participant disconnect and never-answered
room-finished behavior retain their prior semantics; a provider room finish does
not shorten an unanswered call's 90-second deadline.

Invalid signatures remain401 and never persist an event. Processing/receipt
failures now return503, separately from signature verification. The existing
lifecycle scheduler runs drain_call_webhooks_v2 before expiry/cleanup: at most100
pending LiveKit receipts, FOR UPDATE SKIP LOCKED, oldest eligible first. Each
failed subtransaction rolls back and records next_attempt_at30seconds later;
one bad receipt does not stop the rest or normal expiry/cleanup. Restart recovery
needs no provider redelivery. This is server-source behavior, not live proof.

## Verification and negative controls

- I/source fixture: original exact iMac probes reproduce3/3 defects on9b58627c
  before edits (negative-before.txt; original script retained with provenance).
- I/handler fixture:20/20 new tests in callReview225.test.mjs. Main/Verse × former
  creator/participant × block/minor/unavailable/allowed; state and create agree
  on denial, allowed replay/conflict still return the original call. Verified
  signature failure, receipt failure, same-event recovery/immutable payload,
  and stable missing-ID receipts. Provider and authority seams are synthetic.
- I/disposable DB:19/19 callLifecycle225.pgproof.mjs on PostgreSQL17. Existing
  lifecycle/identity/deadline/race proofs carry and rerun; new cases exercise real
  handlers/RPCs, transition failure, completion-write failure, restart maintenance,
  concurrent duplicates/different terminal events, legacy/disconnect/unanswered
  compatibility, rollback/reapply. Restoring the old receipt-existence shortcut
  is a negative control: success leaves active call/pending receipt; restored RPC
  ends it. Service-role reads/execute pass; anon/authenticated execute denied.
- I/whole backend:296 files /4641 tests pass with exact local lockfile tools
  (Vitest4.1.12). Synthetic SUPABASE_URL=http://127.0.0.1:9 and fixture key only.
- I:ciGate11/11, touched JavaScript syntax, diff whitespace and secret scans.
- C/legal: exactly one existing binding refreshed, callService.js.357/357 actual
  integrity guard passes against exact pinned Android70132ce9 Git bytes; old
  binding negative fails exactly once. Server-only tree still has exactly11
  client hash mismatches. All other manifest metadata and activationfalse carry.
  No new client binding request was folded in this correction turn.
- C: migrations31–38, workflows, locks, all client/native bytes and deployment
  guards unchanged. The new PG proof remains locally executed; no workflow edit.

## Migration39 — owner release grant entry

SQL: backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-05_39_call_webhook_recovery.sql
SHA256: dc9cb1d46ed5d0548f7a71b908b2355f7931f2f8f14e8538854ff6b19fa41f60
Rollback: same basename .rollback.sql
SHA256: 26b9a2aa5b9b1f4f7020b28e3635532ce64d612d01a632a692941d51d3597296

Sensitivity: call termination and durable webhook completion; preapproved by
owner standing migration directive. One nullable next_attempt_at column, one
partial pending index, two SECURITY DEFINER RPCs with fixed pg_catalog/public
search path, EXECUTE onlyservice_role. No new table, backfill, row rewrite,
destructive step or table RLS/grant change. ACCESS EXCLUSIVE webhook-table lock
precedes DDL,5-second lock timeout; ordinary index creation scans the table and
blocks writers during this short transaction. No claimed zero-lock deployment.

Fresh prerequisite catalog read used rora_audit_ro in BEGIN ISOLATION LEVEL
REPEATABLE READ READ ONLY, then ROLLBACK. Queries and results in catalog.mjs/json:
7columns,2constraints,3indexes,18grant entries,0policies; no production data rows.
Existing unique(provider,event_id) verified. Existing session catalog from the
prior source carries unchanged. Only disposable application occurred here.

Grant order:31→38 as previously specified, then39, then the reviewed API. No new
environment variable, dependency or user email. Old API tolerates the additive
column/index; start the new runtime only after both38and39 are applied.
At grant, verify live column/index/function definitions, fixed search path,
service_role EXECUTE, anon/auth denial, unchanged table grants/RLS and preserved
constraints. D-066 new-table condition is N/A; still record a READ ONLY runtime
service_role SELECT of id/event_id/processed/next_attempt_at with LIMIT0 and
has_function_privilege for both RPCs. Do not invoke a mutating processing RPC as
an ungranted live smoke test. Names/counts only in the receipt.

Rollback: stop new API/drainer and restore prior reviewed runtime, then apply39
rollback (lock first, revoke new RPCs). All receipts, calls, events, timestamps,
column and index remain. No backup prerequisite for data destruction because
none occurs. Reapply restores runtime RPC grants and can resume pending events.
The old runtime again has744; rollback is data preserving, not a claim that the
old webhook logic gains the fix.38rollback only after39and prior runtime restore.

## CI and remaining limits

The final source is pushed without [skip ci], per this execution's approval.
Exact-head job results will be appended in a docs-only [skip ci] receipt. Known
server-only baseline: frontend three freeze differences and11client legal hashes.
No blanket waiver or green claim; coordinator must disposition the exact results.
All combined client/release jobs must be green. No guard/workflow weakening or
client copying onto this branch. Source CI must not be mistaken for a deployment.

Android keeps original operation IDs and handles generic403/503; no endpoint or
successful response shape change. iMac reviews only9b58627c..new source plus touched
surfaces. Prior accepted package evidence carries.722/742 and the account28 unknown
text draft remain separately scheduled; do not resend or clean up. No provider,
installed or live call proof, and no owner acceptance claimed. Calls E2EE OFF.

MAIN UI TOUCHED: none. Skills used: none applicable. No subagents. No production
write/deploy/environment change/user email/phone/social action. Preservation of
Photo312/event1917, Video323/event1928, closed recovery and unknown draft carries.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-call-review.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-call-review/

## Final exact-source CI receipt

Source **a6e9cceba7fad9784e489aa97193cf8bfaa54f28** is pushed on guarded server/platform-sweep-22 and -22-r. Product implementation commit9ed19f5c9; final source includes verification receipts. All five runs completed: **8/10 required jobs green; raw ciGate=false**. Across duplicate role/release branch runs:13successful jobs,3failures (frontend twice, legal once),2configured schema skips. No exception is claimed. Every job follows; failure excerpts and programmatic delta check are in ci-failures.json/ci-disposition.json.

| Run | Job | Job ID | Result |
| --- | --- | --- | --- |
| 41968174238 | Security Node Suites | [127049971038](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971038) | success |
| 41968174238 | Legal Artifact Integrity | [127049971411](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971411) | failure |
| 41968174238 | Backend Vitest (whole suite) | [127049971439](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971439) | success |
| 41968174238 | Embed Worker Proofs | [127049971715](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971715) | success |
| 41968174586 | Protected Data Codec | [127049971972](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049971972) | success |
| 41968174586 | Admin Control Plane | [127049972181](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049972181) | success |
| 41968174586 | Frontend Lint And Build | [127049972306](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049972306) | failure |
| 41968174586 | Backend Syntax Gate | [127049972347](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049972347) | success |
| 41968174586 | Public Schema Exposure Gate | [127049974232](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049974232) | skipped |
| 41968174271 | Admin Control Plane | [127049972178](https://github.com/iamnaym0ri/rora/actions/runs/41968174271/job/127049972178) | success |
| 41968174271 | Frontend Lint And Build | [127049972522](https://github.com/iamnaym0ri/rora/actions/runs/41968174271/job/127049972522) | failure |
| 41968174271 | Backend Syntax Gate | [127049972523](https://github.com/iamnaym0ri/rora/actions/runs/41968174271/job/127049972523) | success |
| 41968174271 | Protected Data Codec | [127049972568](https://github.com/iamnaym0ri/rora/actions/runs/41968174271/job/127049972568) | success |
| 41968174271 | Public Schema Exposure Gate | [127049973686](https://github.com/iamnaym0ri/rora/actions/runs/41968174271/job/127049973686) | skipped |
| 41968174604 | Tracked Source Secret Guardrail | [127049972030](https://github.com/iamnaym0ri/rora/actions/runs/41968174604/job/127049972030) | success |
| 41968174604 | History Secret Scan | [127049972427](https://github.com/iamnaym0ri/rora/actions/runs/41968174604/job/127049972427) | success |
| 41968174124 | Tracked Source Secret Guardrail | [127049970467](https://github.com/iamnaym0ri/rora/actions/runs/41968174124/job/127049970467) | success |
| 41968174124 | History Secret Scan | [127049971534](https://github.com/iamnaym0ri/rora/actions/runs/41968174124/job/127049971534) | success |

Frontend127049972306:9810/9813; exactly W26 handlerBodyHash/bodyHash and the two GET inventory entries (content-policy and showcase public wall). Legal127049971411: exactly11client-file mismatches,0backend mismatch. Both logs confirm exact source checkout. Whole backend hosted job127049971439 is green. Coordinator must disposition these exact source-only failures; the corrected product is ready for delta review, not release approval. No rerun or guard change.

Context and final evidence are committed in the following docs-only [skip ci] checkpoint; the handoff names its exact SHA separately from the CI-tested source.
