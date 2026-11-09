# Server corrective review: Pexels as posts, 2.2.8

**REVIEW PASS** on `e76f4696a30adc56173ca382cba89ae12d34dee7`, fetched from
`server/platform-sweep-228` and `server/platform-sweep-228-r`. Exact delta:
`7aff4fd2d266b57e9ccf953d9ac18d20fe514174..e76f4696a30adc56173ca382cba89ae12d34dee7`.
The source is the previous reviewed head plus one commit. Task
`imac-review-server`, execution `imac-mw8jugpq-80q1h`, source message #2312,
causation `afb50d91-f5b6-4831-bb39-ef57edfb07ae`.

This review covers only the corrections for PS-SEC-API-778 and PS-FUNC-API-779,
migration 50, their proofs and contract `pexels-as-posts-2026-11-09.2`.
All unchanged six-point acceptances from #2308 carry. No new blocking finding.

## 778: post authority restored

**C/source:** `verseService.js:13122-13127` now applies the ordinary post route's
`resolvePostPrivateAccess` after `viewerMayReadPost` and before the seed adapter's
like/taste writes. It resolves the post runtime and retains moderation/reader,
contact, membership and account-privacy restrictions. A private account returns
403 with the existing privacy shape; a contact/visibility denial returns the
adapter's generic unavailable 409. The ordinary post route still returns 404
for its contact denial. This difference does not disclose the hidden item.

**I/isolated:** the two unchanged independent failure probes now pass: private
ordinary403/seed403 and contact ordinary404/seed409, with zero like rows.
Supplied tests also assert zero taste writes, plus allowed and held controls.
No existing authorization rule was weakened. 778 is independently accepted at
source and recorded `fixed-unverified`, pending release/live verification.

## 779: promotion and historical likes commit together

**C/source:** `seedAssetPromotionService.js:449` uses the new
`promote_seed_asset_with_likes_v1` RPC. The separate, error-swallowing JS carry
call and helper are removed. Migration 50's wrapper invokes the unchanged
promotion function and, only for `created=true`, the migration 48 carry in the
same transaction (`50_seed_promotion_with_likes.sql:47-57`). An internal carry
exception aborts the new post, its asset link and carry together. The asset
row lock remains held until this transaction ends. An existing post returns
`created=false, carried=0`; it cannot resurrect an explicit later unlike.

**I/isolated:** all 24 supplied handler/contract cases and four reviewer cases
pass (28/28). The original separate-RPC injection is no longer reached and
historical likes are present; that case alone is not proof of an internal
failure. An added replacement-RPC failure case explicitly verifies 503 with
no post/link/likes, successful retry carrying the earlier like, and a later
unlike retained after another seed-event request. The SQL proof independently
exercises the actual transactional failure and concurrent calls.

779 is independently accepted at source, `fixed-unverified`. No installed or
production outcome is claimed.

## Migration and contract disposition

Migration 50 adds one SECURITY INVOKER function with fixed search path. It
revokes PUBLIC/anon/authenticated execution and grants service_role only.
Apply changes no table, RLS, table grant or existing row. The verify script
fails closed when absent and checks invoker/volatility/search-path properties,
ACLs and the runtime role's ability to call both dependencies. No new table is
created; the proof nevertheless calls the wrapper as service_role.

Rollback drops only the wrapper, preserving existing posts/likes; new API
materialization then fails closed until the wrapper is restored. Full rollback
order is 49, 50, then 48. Apply/verify, duplicate apply refusal, denied roles,
fault rollback/retry, row-lock concurrency, rollback verification and reapply
are exercised. Migration 48 must precede 50 and the new API.

Migrations 48/49 are byte-identical to #2308. Migration 49 remains the separately
disclosed sensitive historical-like backfill, with its rollback row deletion,
restore-point requirement and historical-unlike limitation. The owner decides
that operation in the release proposal. This source review authorizes no
production SQL. Migration 50 itself touches no rows at apply.

Contract .2 and checked-in fixtures describe the private denial, generic
unavailable response and transactional carry/retry behavior. Tests compare
real handler outputs to those fixtures. Feed deduplication/attribution,
ordinary comments/boards/reports, and their moderation/privacy paths carry
from #2308 unchanged. The client, native, admin portal and worker trees did
not change in this correction. Android's separate requested client binding
fold remains its own source/assembly work, outside this verdict.

## Evidence

- **I/local handler fixture:** 28/28 pass, including all three unchanged prior
  reviewer assertions and the additional atomic-failure/unlike case.
- **I/hosted disposable PG17:** 11/11, Security Node Suites job 128920888355.
  Exact source proof selects Docker `postgres:17`; log excerpts saved.
- **I/local disposable PG18.4:** the same 11 SQL steps pass with the existing
  reviewer startup adapter; all source SQL/assertions unchanged. This is
  supplemental evidence, not a claim of local PG17. The private cluster stopped.
- **C/hosted exact-head CI:** 10/10 required jobs; actual source `evaluateCi`
  returns `ok:true`, no exceptions. Baseline run42542681193, Secret42542680994,
  Backend42542681043. Nonrequired Public Schema Exposure Gate is skipped.
- **C/hosted backend:** 4,849/4,849 tests in 311 passed files.
- **C/legal:** all 357 source bindings match exact Git blobs; one refreshed
  binding for verseService; activationAllowed remains false. No secret found
  in the reviewed delta; both hosted secret guards pass.

SQL proof limits: promotion, toggle_like and account_is_hidden bodies are
catalog-pinned fixtures; create_verse_post is a narrow insertion double.
This proves the tested SQL semantics on a disposable schema, not current
production catalog or data. Local handler tests use the existing dependency
cache; hosted jobs provide exact-lockfile coverage. See the evidence README
for reproduction and the distinction between handler doubles and real SQL.

No product code authored. No build, phone, install, production, deploy,
environment, user email or social action. MAIN UI TOUCHED: none. Skills used:
none. Five inherited untracked paths preserved. PS-3.01 stays in_progress,
with 778/779 source corrections verified; release and owner acceptance remain
separate. The completed direct-owner 497 install (#2301) was not repeated.

Next: coordinator/server may proceed with the separate client fold and release
assembly; android uses contract .2. Review future heads by their exact deltas.

Report: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-e76f4696.md
Evidence: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e76f4696/
