# Release 2.2.2 server correction review

**REVIEW-PASS on exact `5872dd539a7e529360b630b3987059211ef3dfc1`.**

Reviewed exact `5872dd539a7e529360b630b3987059211ef3dfc1` on
`server/platform-sweep-22`, **only the delta from `069bd8995123d3222a6ed0e84b91f75031d4a4d7`**.
Input #1707, execution `imac-mvyh0q3w-7tn12`, task `imac-review-server`.
The accepted facets of #1705 and earlier passes carry unchanged.
All five supplied artifact hashes match fetched Git objects, including the
server context at `45d6f9332c9b75315ad5ec14f8dae55dbf5be5eb`.

## R1 / PS-FUNC-API-728

**Source, fixtures and disposable database accepted; proposed fixed-unverified.**
Migration 26 gives each composer stage one consuming parent in the same
transaction as the post/message insert. The stage primary key serializes
competing inserts. After the winner commits, the loser gets
`P0001 / media_upload_already_used` and its entire insert rolls back. If the
first transaction rolls back, the waiting transaction can consume the stage.

The rule covers the three composer intents and both parent tables. It preserves
same-parent edits, ordinary multipart stages and server-copy forwards. The
shared finalizer is unchanged. The guard uses the same reference extractor and
representation-only exception as the existing reference boundary; it does not
replace admission, expiry, ownership, authorization or publication checks.

The handlers map the refused insert to `409 media_upload_key_conflict`, reason
`media_upload_already_used`. Keyed Main, Reader and room operations first check
their own receipt. They use the existing fingerprint and authority/replay
helpers; receipt failure remains uncertain, never proof that a resend is safe.
The existing receipt triggers commit with their parent, so a transaction that
waited for a consuming parent to commit can then read its committed receipt.
The room handler fixture proves both same-key replay and a definite refusal
when no receipt exists. Unkeyed Aesthetic and room refusals are exercised too.

## Database and migration review

- `composer_stage_consumers`: stage UUID primary key, foreign-key cascade from
  the stage, parent table/name constraints, timestamp default; RLS enabled;
  PUBLIC, anon, authenticated and service_role have no table privileges.
- `composer_stage_single_parent_v1`: SECURITY DEFINER, pinned
  `search_path=pg_catalog, public`, qualified application objects, API/PUBLIC
  EXECUTE revoked. It is reached through the two AFTER INSERT OR UPDATE row
  triggers, not an exposed API function.
- D-066 boundary: fixture parent writes use **service_role** and record
  consumption through the definer. Direct reads by all three API roles fail
  with 42501 as intended. This table is an internal guard, not an API-readable
  store. Production runtime verification remains part of the release receipt.
- Forward apply locks the two parent tables with a bounded lock timeout.
  Sensitive trigger work is covered by the owner's grant policy. There is no
  backfill or row rewrite. Apply before deploying composer-stage consumers.
- Rollback locks parents first and the guard table next, waits for an insert
  in flight, removes triggers/function, and retains a populated guard table.
  Only an empty table is dropped. The proof covers rollback, reapply and
  refusal of a second apply. Roll the API back to R2.2.1 first.

Migration SHA256:
`5a23d17e4a6c366ebccbcda77a5809a0affc49405a4be19f1dc3631785168d58`.
Rollback SHA256:
`688677d8114a8747d699f8160172cc51f61c67c1220d1ab0eaaf3a40850fa088`.
No production migration was applied by this review. The new SQL was applied
and rolled back only in fresh disposable databases.

## Independent evidence

| Evidence | Result |
|---|---|
| I: focused candidate Vitest | **121/121** across composer stages, room send and publication gate edits |
| D: exact candidate `composerStageConsumers.pgproof.mjs`, startup adapter only | **14/14**, local disposable PostgreSQL 18.4 |
| I/D: earlier independent resolver/finalizer reproducer with exact migration 26 | **one** committed post reference; second insert refused; one recorded holder |
| I/D: same reproducer without 26 on `069bd899` | **two** committed references, reproducing R1 |
| I/D controls in both reproducer runs | fresh resolution after publication refused; fresh expired stage refused by resolver and finalizer; no extra parent |
| C: bindings | exactly two changed source bindings, both match candidate bytes; `activationAllowed=false` |

The database suite includes simultaneous transactions, unkeyed and cross-table
second consumers, first-transaction rollback, failed-insert cleanup, same-parent
edits, room replacement, multipart/forward controls, expiry, role privileges,
cascade and an in-flight rollback. The local adapter changes only cluster
startup; the candidate SQL and proof assertions are unchanged. Reference
extraction and storage tables are narrow fixtures; this is not the full
PostgREST/production schema.

The independent probe's first run established the single-parent result, then
failed its inherited expiry assertion: it made an **already consumed** stage
expired, so the new earlier guard refused it as already used. That is a fixture
priority assumption, not an expiry bypass. The corrected control uses a fresh
expired stage; both candidate and baseline controls pass. The initial output is
retained as `stage-consumption-initial-expiry-assertion.txt`.

Local Vitest uses the existing dependency cache (Vitest 4.1.11/zod 4.3.6/Vite
8.3.0), not the candidate lock's 4.1.12/4.6.7/8.3.5. No dependencies were
installed and no build ran. Exact-lock CI is separate evidence below.
All local sessions exited and disposable clusters were stopped/removed.

## CI and release boundary

Exact-head Backend Suites **41362967757** has whole backend Vitest **3861/3861**, Security
Node Suites (including migration26) and Embed Worker Proofs green. Baseline
**41362968034** has backend syntax, admin control plane and protected data codec
green. Secret Scan **41362968151** has history and tracked-source scans green.
Public Schema Exposure Gate is configured/skipped, not counted as a pass.
CI verdict is recorded in `evidence/server-review-5872dd53/ci-summary.json`.
The two explicitly approved server-only exceptions are exactly:

- Legal Artifact Integrity: `source_mismatch:rora-frontend/src/verseNav.jsx`.
- Frontend Lint And Build: the freeze's one `POST_CREATED` body hash,
  9812/9813. Subsequent lint/Vite steps did not run and are not claimed as passes.

The final combined assembly must pass every required job. No guard was weakened.
The new migration proof is included in Backend Suites. No dependency, worker,
shared-client or native product change is in this delta. No secret was found
in the reviewed diff; the exact-source history/tracked-source scans are separate
CI evidence.

Release proposal must include migration 26 and its catalog/runtime receipt.
The source report's new §7 and contract `.migration` supersede their older
“no migration” prose; consolidate that wording when assembling the proposal.
This does not change the wire contract or block this correction's acceptance.

## Scope, state and next step

PS-FUNC-API-728 moves open → fixed-unverified. The server portions of 065 and
066 are accepted on source/fixtures; final client, combined release and phone
proof remain. PS-3.11 and PS-3.26 stay in_progress. Invisibility for every held
post, Look Into pick-time staging/reuse and the retained room retry boundaries
remain mandatory at the scheduled client/release verification. No new live or
phone claim, deployment authorization or owner acceptance is implied.

Skills used: none; GitHub connector used read-only for CI.
MAIN UI TOUCHED: none. No product edit, build/install, phone interaction,
production access, deploy, environment change, legal activation, social action
or user email. Five inherited untracked entries preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-5872dd53.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-5872dd53/
