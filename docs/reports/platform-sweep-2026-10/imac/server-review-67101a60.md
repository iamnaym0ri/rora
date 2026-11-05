# Release 2.2.4 server review — 67101a60

**Verdict: REVIEW-PASS**, bound only to `67101a60818a2d3e73b604315fafd83aa0ec030b` on `server/platform-sweep-22`. No blocking defect found in the requested delta. PS-FUNC-IOS-732 and PS-FUNC-API-070 are **fixed-unverified on source/disposable DB**, pending the release's production and phone checks.

Task `imac-review-server`, execution `imac-mvzl0eqg-8t7y3`, PLATFORM-SWEEP r3, 2 November 2026. Input #1822 (`59d2cdb9-9896-4a92-8c39-c5efd3ab252c`). Reviewed exactly `b40b21fc30386e5422b9401e5159f7da28f3b8df..67101a60818a2d3e73b604315fafd83aa0ec030b`: 22 files, including evidence. Earlier accepted facets carry; no unrelated audit was reopened.

## Provenance and limits

- Fetched the exact remote source and independently matched all four supplied artifact SHA-256 values. The snapshot contains the candidate backend, shared files, workflows and its release report/evidence. No backend or shared-client edit was authored or committed.
- **D:** Independently executed the exact room-only and resource-deletion proofs: **10/10 and 9/9**. Added reviewer cases, yielding **15/15 and 11/11**, respectively. The candidate proofs were unchanged for the first executions; derived private copies only append the retained reviewer extensions and adjust their result counters.
- Local runtime: Node 22.23.3, **PostgreSQL 18.4**, fresh loopback-only disposable databases, stopped and removed afterward. The adapter replaces only `startDisposablePostgres`; no production connection, environment file or credential is used. Cached `pg` 8.17.2 matches the candidate. This is not an exact-lock dependency-install claim: the cache has Vitest 4.1.11 and Zod 4.3.6 versus candidate 4.1.12 and 4.6.7. No local Vitest claim relies on those versions.
- **C:** Exact-head GitHub CI independently read through the GitHub connector supplies the candidate's lockfile/PG17 checks and full suites. Details below.
- **I/P2:** No phone observation, build or install this turn. The R2.2.3 device receipt and native-picker checkpoint remain unchanged. No production read/write, deploy, environment change, store action or email.
- Evidence: `evidence/server-review-67101a60/`. No skill was needed for this source/DB review; GitHub connector used read-only. **MAIN UI TOUCHED: none.**

## 732: room-only byte authority

Reviewed migration 30 and rollback, `roomOnlyMediaBinding.pgproof.mjs`, the actual `channelHubChatAuthority.js` read resolver, `verseService.js:getChatMessages`, the model's membership/room reads, and the six message writers.

The patch's room join uses the channel's room when a channel exists, otherwise the message's `room_id`. It binds that room to the sender persona's resolved Verse. A message naming a dangling, mismatched or inactive channel cannot fall back to room-only authority. Channel policies and grants are skipped only for an actual NULL message channel; active Verse membership and private-room membership still apply. The existing account, storage-fence, erasure, block, moderation, containment and copyright guards remain in place.

The exact proof establishes:

- Fixture plus migrations 19 and 28 equals captured live v4 MD5 `24efe4ded642666129bc61c2e184ef2d`. Migration 30 produces `0f1a1d8cc0bf1190472b7b4988d2e0ab`.
- A drifted pre-apply definition is refused. Reapplying the unchanged patch is a no-op. Rollback restores the original definition exactly; the room-only failure returns, and reapply restores the positive case.
- **294 channel/legacy object-viewer answers remain identical.** The two JS writers produce legacy, room-only or channel shapes; four SQL writers require a channel. All three legitimate shapes have staged and multipart positives. Channel-without-room and wrong/dangling-channel negatives are also covered by the extension.
- SECURITY DEFINER and EXECUTE access remain unchanged: service_role allowed, anon/authenticated denied. The proof performs the wrapper read as service_role, including a denied seat-only viewer, and attempts the denied anon call. This is **disposable D-066 evidence**, not the pending production runtime read.

The independent extension runs the candidate's **actual API authority resolver**, with SQL-backed model reads over the disposable fixtures, against the byte function. **350 comparisons: zero byte grants where the API resolver refused.** These cover every supplied viewer class, malformed room/channel combinations, a banned canonical owner, private-room membership loss, moderator/grant non-bypass, an invalid role, and both staged/multipart images in **predefined Verses 1, 2, 3, 4 and custom Verse 140**. Sender/member positives pass and outsider negatives remain denied. Additional room-only storage-fence, erasure, copyright and reverse-block negatives pass. Post-apply definition drift makes rollback refuse without modifying that drifted definition.

The comparison tests the actual room-read authority, not an HTTP request or full production gateway. `getChatMessages` invokes that resolver for explicit coordinates, restricts room-only queries to NULL channel, binds message sender personas and then applies its existing message filter. The byte proof independently covers held/removed subjects and blocks; it does not equate an unfiltered SQL row with a readable API message.

**Sibling audit:** reconciled the captured 13-function list and its call sites. The wrapper uses v4; v2/v3 have no application caller. Channel Hub send, attachment and access-request functions deliberately require a channel. Resource-link authority concerns channel placement. Verse creation, the runtime table inventory and the own-message mutation do not authorize this room-only byte path. No second affected reader was found within that inventory.

**Migration sensitivity:** media authorization, owner-preapproved; function-only, no row rewrite or grant change. Its guarded apply and data-preserving rollback are acceptable. The release must still verify the live MD5, grants and runtime gateway read and prove one benign room-only image on both phones. Do not replay the deleted R2.2.2/R2.2.3 messages.

## 070: final resource scrub

`resourceCleanupPatch.js` omits `storage_access_mode`, preserving the existing public/private value after its byte pointer is removed. No new authority is created by this non-pointer enum. The proof now constructs `verse_resources` from captured live column definitions, including its NOT NULL and CHECK constraints. The old patch reproduces **23502**; the corrected patch passes for deleted file, image, PDF, link and text rows. Active/archived rows still fail the content CHECK. The live post-29 CHECK MD5 is verified.

The independent extension also preserves both enum values across repeated scrubs, checks that ownership/visibility/status/moderation/deletion fields stay unchanged, and refuses an invalid mode. It executes the captured **AFTER-trigger function bodies**, checking their MD5s, with the source helper functions and explicitly minimal supporting tables:

- `media_reference_index` drops the deleted resource's old pointer from the reference index;
- `media_cache_invalidation` increments its generation once, with no extra increment for an identical repeated scrub;
- `media_upload_finalize` treats a deleted resource as inactive, leaving an expired cleanup stage untouched;
- `queue_deleted_resource_media` and the migration-29 settle trigger are status-column triggers; the scrub does not write status, so it starts no new deletion or settlement;
- a removing storage fence does not prevent this content-free scrub, and an already erased object is not queued again.

The scrub runs as **service_role** in those added cases. The dependency tables are reviewer fixtures, not a claim that every production trigger dependency/constraint was catalog-cloned. The two BEFORE guards were source-inspected and the server reports they passed the live failing attempts; this extension does not claim to execute those full live guards. The exact supplied proof separately covers the admission write guard, operational versus restricted holds, and migration-29 rollback. No new failure was found.

The four outstanding production cleanup steps still need to reach completed after deployment. This review does not mark them complete or authorize a manual production write.

## P3s and exact-head CI

The protected-token test now flips a middle payload character to a different character and asserts that the seal changed; it cannot accidentally preserve an existing `AA` tail. The production codec is unchanged. The two removed feed-service handlers have no application caller; removal also drops only their unused notification import. Active comment handlers and their contracts are unchanged.

All **five workflow runs** on exact SHA `67101a60` completed successfully: **16 successful jobs, two configured skips, no red jobs**. The skips are Public Schema Exposure Gate on the two Baseline runs and are not represented as passes. No split-source CI exception is used.

| Branch / workflow | Result and evidence |
| --- | --- |
| `-22-r` Backend Suites | [41499051996](https://github.com/iamnaym0ri/rora/actions/runs/41499051996): security/PG17, worker, legal and whole Vitest green; **273 files / 3958 tests** |
| `-22-r` Baseline | [41499052080](https://github.com/iamnaym0ri/rora/actions/runs/41499052080): frontend, admin, syntax and protected codec green; codec **11 files / 80 tests**; schema gate skipped |
| `-22-r` Secret Scan | [41499051854](https://github.com/iamnaym0ri/rora/actions/runs/41499051854): tracked source and history green |
| `-22` Baseline | [41499050754](https://github.com/iamnaym0ri/rora/actions/runs/41499050754): same four jobs green; schema gate skipped |
| `-22` Secret Scan | [41499050809](https://github.com/iamnaym0ri/rora/actions/runs/41499050809): both jobs green |

`exact-head-ci.json`, `ci-pg17-excerpt.txt` and `ci-test-counts.txt` retain the read receipts. Raw CI logs were not committed. Legal source/bindings are unchanged and activation remains false.

## Disposition and next action

| Item | Proposed state / limit |
| --- | --- |
| PS-FUNC-IOS-732 | fixed-unverified: source and independent disposable proofs accepted; live room-image delivery still required |
| PS-FUNC-API-070 | fixed-unverified: source and independent disposable proofs accepted; outstanding live steps still required |
| protectedTokens flake / unmounted handlers | accepted P3 fixes at this source; full CI green |
| PS-FUNC-IOS-740 | open, Android shared-client fix and separate native-picker task; no finding about a native cause from this review |
| PS-FUNC-ADMIN-069 | open, outside this delta |

Server/coordinator may use this source review for 2.2.4 assembly when the separately reviewed client source is ready. Production application and phone proofs remain under the release grant. PS-3.01, PS-3.11 and PS-3.26 remain in_progress; no owner acceptance or batch completion is asserted.

Local review harness corrections are retained transparently: the first extra probe used ON CONFLICT against a fixture without a unique key; that setup was replaced with INSERT WHERE NOT EXISTS. A second run passed all 15 assertions but retained the candidate's 10-cell exit counter; only the derived counter was corrected. Final logs exit zero. Neither correction changed the candidate SQL, API resolver or assertions.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the accompanying iOS documentation commit. The preceding native-picker blocked handoff is #1821 at `b70976f6456391f58d75587696bff22050443af9`; its phone state is carried verbatim.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-67101a60.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-67101a60/
