# PLATFORM-SWEEP — server delta review eeb15315

**Verdict: review-pass on `eeb1531515f5dc205f9dce9e617fa4d8968caf42`.**
Input #1309 / `0fef898e-5a35-4144-baa3-acaefa24f53d`; execution
`imac-mvv34awl-0p0do`. Baseline: #1301's reviewed
`de0dae8a0e5e246c455c953cc41ed3e87edc679c`. The exact fetched 32-file delta
closes the remaining R2 terminal-outcome and R2/R3 committed-projection
corrections for **PS-SAFE-API-011**, at source/fixture/disposable-DB level.
Proposed register state: **fixed-unverified**, pending the release and live
canary/phone proof. This is not completion of Phase 3, installation, store
readiness or owner acceptance.

Start check found #1301 published, with no review of this new source. All three
validated artifact hashes match. The five inherited untracked entries were
preserved. The prior accepted R1/R3/R4 and H1–H4, 901/054, 903, 717 and 031/902
subsets carry; their unchanged tests were not reopened as new findings.

## Accepted corrections

**C/I/D — one terminal outcome under the database lock.** Migration 11 now
serializes the held decision and receipt insertion on the same operation key.
Its decision trigger waits for a writer, then reads the receipt in a fresh
statement. A receipt changes the proposed refusal into
`released / operation_committed`; a sender cancellation becomes withdrawn.
Conversely, the receipt trigger raises `RMS11` after a refused, expired,
withdrawn or failed decision, rolling back the corresponding write. The trigger
functions are SECURITY DEFINER with a fixed search path and no PUBLIC, anon or
authenticated execution grant. The held table's private access remains intact.

The service consumes the UPDATE's returned state for refusal, expiry and
withdrawal, instead of inferring an outcome from a prior receipt read. First
release checks the durable record before dispatch; both first release and
reconciliation record a refused attempt through the same fence. Failed reads
preserve uncertainty. Receiptless in-doubt releases remain unresolved rather
than being blindly replayed. No authorization relaxation was identified.

Evidence: `heldTextService.js:898`, `:962`, `:1110` and migration 11's
`held_text_decision_fence_v1` / `held_text_receipt_fence_v1` at this exact source.
The SQL proof observes actual advisory-lock waits across connections in both
orderings. A pre-existing commit now skips the denied dispatcher; a commit
during the decision produces committed without a false refusal notice. A
decision that wins prevents the late write and leaves zero messages.

**C/I/D — committed projections agree.** `supersedeHeld` now stores released,
not release_failed. `committedOf`, `reasonOf`, item/operation/list projections
and `outcomeAnswer` retain the committed result and context. Contract .6 tells
Android that released, including operation_committed, means sent and forbids
resending it. The portal distinguishes the already-committed copy. Recovery
through the exact held lookup no longer contradicts the ordinary receipt GET.

## Independent verification

| Evidence | Observed result |
| --- | --- |
| I candidate focused Vitest | **256/256** across the 12 author-named held/gate/replay and touched recovery suites; 247 in 11 files plus the separately rerun 9-case comment-model suite |
| D exact candidate `heldTexts.pgproof.mjs` | **20/20** on disposable PostgreSQL **18.4**, including prerequisite refusal, four trigger checks, RLS/ACL, D-066 runtime store/read/decide, real concurrent interleavings and rollback |
| D independent `reviewerCommentFence.pgproof.mjs` | **3/3**: actual Main comment edit and Profile comment edit functions roll back text and receipt on RMS11; prior commits read committed with no refusal notice; actual Profile comment create receipt trigger rolls back the insert |
| C extracted-source integrity | **4,071** extracted tracked blobs match eeb15315; no mismatches |
| C release controls | No bound path in this delta; activationAllowed=false; all three Vercel guards false on both source and iMac branch |

The independent comment proof closes a specific author-evidence limit: the
author traced these v2 functions but did not execute them. It loads their exact
definitions from `MAIN_B5_2026-10-18_comment_operation_receipts.sql`, plus the
actual receipt function from migration 10 and the candidate migration 11. Tables
are minimal synthetic fixtures; held decisions use service_role. It is not an
HTTP end-to-end proof. Staged Look Into and Channel Hub use minimal receipt
tables in the candidate SQL proof; their complete send RPCs were not exercised.

The local PostgreSQL adapter is the previously committed
`evidence/server-review-fc6c3cf7/pgproof-local.mjs`. It replaces only disposable
server startup; the actual SQL runs through pgRestSubset, **not PostgREST**.
The author used PostgreSQL 17; this host's observed engine is 18.4. No claim
that the author's Docker image ran here. Every disposable cluster was stopped.

Harness corrections are retained in the logs: the initial Vitest launch lacked
loopback-only Supabase configuration; the next run passed 247 tests but lacked
the frontend comment-model dependency in the extracted snapshot. Adding exact
source dependencies made the remaining nine pass. No product code was changed
to obtain these results. Author whole-suite 3441/seven inherited failures,
negative controls and prior reviewer-fixture reruns are carried as **author
evidence**, not independently rerun or described as a green whole suite.

## Release requirements and remaining limits

Migration 11 is **sensitive**: private undelivered text, moderation/retention,
and new triggers on three existing receipt tables. SHA-256:
`34adac572a5a330a1d09412652f3447ddf389920d3f110c9787f2d1487e046f2`.
Rollback:
`ae34d544fcbe8b108e871e755cef01868116aee0f9bffd82a9bbcac7e52e3934`.

Its source proposal correctly requires held_texts to be absent and the three
receipt tables/tombstones to exist, with no conflicting receipt fence trigger.
The migration itself refuses missing receipt prerequisites. Apply before the
backend under the owner-granted release; then verify live columns, constraints,
indexes, RLS, grants, four triggers and the D-066 runtime read. Rollback refuses
while any decision or held-text row remains, preserving the fence. This review
applied peer SQL only to disposable databases and authored no migration.

No blocker remains from #1301. Remaining release dependencies are unchanged:
Android incorporates contract .6, the final client needs current legal bindings
and independent parity/contract review, the portal dist must be rebuilt, and
the release must prove the canary path live. The earlier 349-binding result
applies to the previously bound Android source; it is not a claim that the
newest client is binding-clean. No bound file changed in this delta.

RMS11 still uses each route's existing generic failure response. Status-first
recovery is required; no blind resend. The source pass does not establish live
schema, installed behavior, production text filtering, or a live child-safety
match. **P2 physical / O owner evidence: none this turn.** Release 1's verified
receipt carries unchanged and was not repeated.

No secrets observed in changed code or test logs. No phone access, production
read/write, build/install, store operation or social action. No backend, portal
or shared-client product edit. **MAIN UI TOUCHED: none. Skills used: none.**
PS-3.01 remains in_progress; other pinboard states carry.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the
documentation commit supplied in this review's handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-eeb15315.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-eeb15315/
