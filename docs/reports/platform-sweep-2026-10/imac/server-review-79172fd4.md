# Release 2.2.2 part 3 server review

**CHANGES-REQUIRED on `79172fd4c37003c61d6a5a75ef8f09c28481602f`: R1 / PS-FUNC-API-729 and R2 / PS-FUNC-DB-730.**

Input #1712 (`cb63e22c-e073-4cd7-a028-c7184db6f2ac`), task `imac-review-server`, execution `imac-mvyim4pe-ggcqc`. Reviewed **only `5872dd539a7e529360b630b3987059211ef3dfc1..79172fd4c37003c61d6a5a75ef8f09c28481602f`**, fetched from `server/platform-sweep-22`. Prior #1705 accepted facets and #1711 pass carry; PS-FUNC-API-728 stays fixed-unverified. No product edits.

## R1 — PS-FUNC-API-729 (P1): a pending Reader file does not hold its parent work

**Expected:** owner directive #286 and PS-FUNC-API-066 / PS-SAFE-API-912: after Publish the author sees the ordinary posted work; other readers see nothing until **all** checks clear, including a human hold. Refusal becomes the generic removal notice. This requirement is part of this review's explicit scope.

**Observed on source and isolated fixtures:** `createAestheticPost` now accepts `resolveReaderWorkFileClaims(...allowPending:true)` and passes a pending Resource to `screenForPublication` (`verseService.js:14172`, `:14394`). The actual gate counts pending resources but holds only refused resources (`publicationGate.js:360`); with harmless text and no ordinary multipart media it returns approved. The saved public work has **no `metadata.moderationGate`**. The actual read filter then returns the work to another ordinary user as `viewerVisibility: full`.

Reviewer output:

```json
{"case":"pending-resource","visibility":"public","hold":null,"recipientRows":1,"recipientProjection":"full"}
{"case":"clean-resource-control","recipientRows":1}
```

The expected nonauthor-empty assertion fails; the clean-file control passes. The original 76 handler tests pass because the new pending-file test checks that `resources` contains `pending`, but never asserts the resulting hold or recipient read. The post hold trigger explicitly returns without creating a hold when `moderationGate.hold` is absent (`TRACK_B_2026-09-23_publication_gate.sql:90`). This is a new usable Reader create path; no earlier accepted Showcase facet is reopened here.

**Scope of evidence:** real candidate create handler, publication gate, and moderation read filter; claimed-resource result, persistence/policy source, contact/lifecycle eligibility and empty moderation-state read are fixtures. Empty state is consistent with the missing gate block and the trigger's early return. No phone or production read. The pending Resource's bytes remain denied to other readers by Resource Core; this finding is premature exposure of the **work**, not an established unchecked-file-byte leak.

**Required correction:** tie the new work's recipient visibility and release/removal to every claimed Resource verdict, atomically enough to prevent a visible intermediate parent. Keep the author's normal posted view and exact operation/claim guarantees. Prove automated pending, human pending, all-clear, one refused among several, and a verdict/Publish race through the parent read path. Update the Reader staging contract: “hide only the unavailable file” is insufficient for #286.

Evidence: [reviewer-publication-read.txt](evidence/server-review-79172fd4/reviewer-publication-read.txt), reproducible additive [patch](evidence/server-review-79172fd4/reviewer-publication.patch). The initial gate-only reproduction is also retained.

## R2 — PS-FUNC-DB-730 (P2): rollback destroys unpublished draft-file bytes

**Expected:** the batch's data-preserving rollback and draft-preservation rules. An unconsumed picked file must remain recoverable and private across rollback; retaining an empty database inventory is not preserving the uploaded file.

**Observed:** migration 27's rollback, lines 21–31, marks every active never-consumed stage `deleted` with `cleanupStatus: pending`. Its own comments explicitly say those picks lose their bytes. The existing `queue_deleted_resource_media_v1` calls `request_media_removal_v1('resource', id)`; the existing cleanup worker invokes `completeResourceMediaRemoval`, removes the object and clears the storage pointers. The cited backup is the daily database backup **before** the 2.2.2 grant. It cannot contain picks uploaded after deployment, nor does a database-only row backup establish recovery of their file bytes.

The original disposable proof passes its intended deletion/queue assertions. A reviewer preservation assertion on the same real rollback fails and records:

```json
{"case":"rollback-unpublished-pick","status":"deleted","cleanupStatus":"pending","queuedForErasure":true}
```

**Required correction:** preserve these private bytes plus their recovery inventory through rollback, or make the rollback fail safely unless a verified recovery prerequisite covering every affected current file has been met. Specify the safe order before rolling to an API that does not recognize this authority; do not expose stages to managers via the old generic routes. Do not treat a pre-deployment database backup as proof for later uploads. Prove rollback retains/recoverably fences outstanding picks, or refuses without changing them; retain the existing lock-order and consumed-file controls.

Evidence: [pgproof.txt](evidence/server-review-79172fd4/pgproof.txt), [reviewer-rollback.txt](evidence/server-review-79172fd4/reviewer-rollback.txt), additive [patch](evidence/server-review-79172fd4/reviewer-rollback.patch). Fixture removal queue and hidden-account helper are narrow doubles; migration 27 and rollback are exact. No destructive production action occurred.

## Accepted facets, to carry without re-review

- Six supplied artifact hashes match fetched Git objects. The only product delta is the Reader stage routes/service/model, create/edit claims, migration 27 and its rollback; CI adds the SQL proof. No unrelated client or backend change.
- The two new bindings exactly match android `57bb2008c35c308567b8b502f4581b1fa6099a66`. Only the three changed bound backend files were refreshed. Virtual composition checks all **351/351** bindings; `activationAllowed=false`. This is a Git-object check, not a combined build.
- Owner authority runs before multipart buffering and again in the wrapper; Resource Core rechecks membership/create authority. UUID, account/persona/Verse identity, explicit types, 12 MiB limit, private bucket and no public URL are preserved. The new path reuses the existing upload/L1/CS-1 inspection and Resource admission at pick. No new provider or scanner bypass.
- Before Publish, generic detail/access/content routes reject even the uploader; the library and pendingMine exclude stages. Managed attach/edit/archive/delete are refused. `stage` is server-owned metadata. Cross-actor, expired, refused, deleted and read-failure cases pass; ordinary Resources remain usable.
- Status-first recovery, exact-byte replay, key conflict, queue recovery from stored bytes, discard, expiry and the shared-object race controls pass. Consumed stages cannot be discarded by this endpoint. No blind resend permission is inferred from 503.
- Create claims are server-owned. Client-supplied claims are refused. A second concurrent claiming work is 409, nothing committed; if the first rolls back the second succeeds. Competing discard/publish schedules behave correctly. Later ordinary library references are intentionally distinct from consuming a stage twice.
- Migration 27 has a pinned definer search path and no API/PUBLIC EXECUTE. It adds no table/column/backfill. The exact SQL proof performs parent writes under service_role. Sensitive application and production catalog/runtime receipts belong to the release grant. Lock-first rollback ordering passes mechanically; its data-loss semantics are R2.
- Clean staged-file edits preserve the existing Reader RPC. Pending-file edit returns a definite 409 before writing. That documented wait is not independently certified as phone UX and remains subject to #286 when the client integrates it.

## Verification and CI

| Evidence | Result |
|---|---|
| I/C: candidate `readerWorkFileStage` + `publicationGateEdits` | **100/100** local fixtures |
| D: exact `readerWorkFileStages.pgproof` | **15/15**, disposable local PostgreSQL **18.4**, startup-only adapter; negative control first, concurrency, privilege, discard and lock-order checks |
| I: reviewer pending-parent reproduction | **fails expected nonauthor exclusion**, clean-file control passes |
| D: reviewer rollback preservation assertion | **fails**, stage is deleted and queued for erasure; other schedules carry |
| C: exact-head whole backend CI, job 125028119561 | **3893/3893**, 269 files |
| D/C: exact-head Security Node Suites, job 125028119661 | success; includes real migration 27 on PostgreSQL 17 and its negative controls |
| C: bindings | virtual combined **351/351**; activation remains false |

CI backend run `41366656748`; baseline `41366656722` and `41366656750`; secret scans `41366656753` / `41366656758`. Every executed job succeeds except the authorized server-only fold: Legal Artifact Integrity (`125028119623`) reports only `verseNav.jsx` mismatch and the two new staging modules missing; Frontend Lint And Build stops at the carried `POST_CREATED` freeze difference (9812/9813), **before Vite**. No claim that its Vite phase ran. Public Schema Exposure Gate is configured/skipped, not a pass. Final combined assembly must pass every required job. Exact job states and selected logs are in [evidence](evidence/server-review-79172fd4/ci-summary.json).

Local cached dependencies (Vitest 4.1.11, zod 4.3.6) differ from the exact candidate lock; CI supplies the exact-lock evidence. No full Docker/PostgREST stack run here. No new phone evidence (P2: none). O: no owner action needed for these source corrections. All local disposable clusters stopped and their owned data directories removed.

## Result and next step

R1/729 open P1; R2/730 open P2. R222-READER-RESOURCE-STAGE / 066 / 912 remain partial pending these corrections, client incorporation, assembly and physical proof. PS-3.11 and PS-3.26 remain in_progress. Accepted #1705/#1711 facets, including 728, carry unchanged. Request ONE corrected server-source addressing both findings; review only that delta.

MAIN UI TOUCHED: none. Skills used: none; GitHub connector read-only for CI. No build, install, phone action, production read/write, migration application, environment change, deploy or email. Five inherited untracked entries preserved. Social ledger delta: zero. No owner acceptance or batch-complete claim.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the accompanying iMac docs commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-79172fd4.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-79172fd4/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
