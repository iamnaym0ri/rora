# Release 2.2.3 server delta review — a0e2b791

**Verdict: CHANGES REQUIRED.** One P2 defect remains in the changed sibling reads: **PS-FUNC-API-734**, removed posts retain their original caption and media fields for their author in board previews, board detail and saved posts. These responses lack the generic removal notice required by owner directive #286. This is an author-view defect, not evidence of a new disclosure to another account or a media-byte authorization bypass.

Review identity: PLATFORM-SWEEP r3 / `imac-review-server`, execution `imac-mvyzb3do-rlw0d`, input #1777 (`20036cad-0e0f-4edd-bd35-0d85510a3aa6`). Exact source fetched from origin: **a0e2b791954248302678fa06d100cd6604259201**, `server/platform-sweep-22`. Delta: **73bce26d5e376b37fd4cc7bfb8260de890df593e..a0e2b791954248302678fa06d100cd6604259201**. Prior verdict #1772 carries unchanged for 732, 070, 069, migrations 28/29, their disposable-DB/rollback/runtime-identity proofs and the portal artifact. No new migration in this delta.

## Required correction

**PS-FUNC-API-734 — P2, open, source/fixture evidence.**

- `verseArch/services/postReaderAccess.js:118` exempts an author's rows from the non-author moderation exclusion. `filterPostItemsForReader` at line 131 returns the original shaped items, without an owner-view projection.
- The changed callers `verseService.js:16904` (board previews), `:17019` (board detail), and `:17650` (saved posts) apply lifecycle/contact/account privacy but never the owner's moderation projection. `verseModel.js:232` already shapes the raw caption and media into those items.
- Reproduction: benign fixture account A owns removed post 5004, with `visibility_state=removed`. Add that post to A's board 91 and read each endpoint as A. Each returns HTTP 200 with original caption `[sweep-test] post 5004`, `mediaUrl=verse-posts/7/5004.png`, original `media`, and no `_moderation` notice. This is an in-memory fixture, not a production account or upload.
- Expected: the author gets the generic removal notice with original caption and media removed. Automated and human-held posts must continue to look normally posted to their author, and remain absent for other viewers. The corrected own-profile list already implements this distinction; apply the same distinction to the three sibling projections.
- The independently added tests fail on **all three** endpoints. Include explicit assertions for the removal annotation, caption/media redaction, retained own-held content, and non-author exclusion. Refresh the affected binding(s) and republish one delta source. Do not weaken the byte authority or replace every author-held post with a notice.

## Accepted facets of this delta

**PS-SEC-API-071:** the non-author disclosure fix is independently accepted on source/fixtures, proposed **fixed-unverified**. It is not live verified. The persona list now filters access keys by moderation and visibility, then lifecycle/contact/account privacy, before pagination; content access follows. The predefined Aesthetic list excludes Only-me, held, removed and pending-review rows. Source tests exercise page offsets and readable totals. The custom-Verse path retains its established central visibility policy (including its explicit Verse-owner authority), active-membership gate and Reader archive filter; this review does not redefine that policy.

The sibling inventory covers persona counts, saved posts, board previews and board items. Independent negative cases confirm anonymous readers do not receive forbidden captions, missing/deleted rows and blocked authors are omitted, moderation lookup failure returns errors without content, and wrong-persona/cross-Verse coordinates cannot use the new held-author Post Focus fallback. Existing non-author exclusion on the three defective owner projections passes. The remaining author-removal gap is 734 above.

**Held author reads / #286 / 912:** source fixtures confirm the new Post Focus fallback is bound to the authenticated user, their current persona and Verse scope. It uses the moderation owner view and retains the subsequent lifecycle/contact/privacy pass. Removed posts remain 404 there. The own-profile list now redacts removed posts and preserves held posts with the existing owner annotation. `cs6-send-2026-11-02.7` documents these reads and the fixture; no new client field is required. Physical appearance remains for the combined client review/install.

**Bindings:** independently verified against Android **588531a357ad7aa771a45c7cd7622235638ae762** and its request. Exactly four existing client hashes change and four new entries are added; the other 16 requested entries remain correct. Exactly the two changed bound server files receive new hashes. All **356** bindings match server blobs with only those eight offered client blobs substituted. All non-binding release fields are unchanged; `activationAllowed=false`. No client source was copied onto the server branch.

**Freeze:** the sole snapshot change is `POST_CREATED.bodyHash` from `db683bd781e7c9ad` to `14969fcfa376221a`, exactly Android's request. No other frozen field changes.

## Verification and limits

| Proof | Independently observed result |
|---|---|
| Five supplied artifact SHA-256 values | All exact; `evidence/server-review-a0e2b791/artifacts.txt` |
| Focused source Vitest: heldPostReads, publicationGateEdits, cs6SendContract, profileMainPostsReviewStage | 4 files, **102/102** pass |
| Source heldPostReads plus reviewer extension | **16 pass, 3 fail / 19**; all three failures are 734 |
| Binding/freeze blob check | **356/356** match the specified combination; no unrelated release-field or freeze change |
| Exact-head CI whole backend | **272 files, 3923/3923**, success |
| Exact-head CI across both server refs | **13 success, 3 failure, 2 configured public-schema skips** |

Exact-head CI is **not all green**. Both Frontend Lint And Build jobs stop at the same requested `POST_CREATED` snapshot change (9812/9813). Legal Artifact Integrity reports exactly four changed and four missing client files from the binding fold. Those bytes exist at Android's specified commit and match the bindings. Backend Vitest, Security Node Suites (including the disposable-Postgres workflow), Embed Worker Proofs, protected-data, syntax, portal, tracked-secret and history-secret jobs pass. These are recorded as split-source assembly requirements, not hidden as green checks or attributed to a product defect. The combined source must pass every job; no guard was weakened and this review grants no CI exception. Job IDs, run IDs and exact failure lines are in `ci.json`.

Local execution used the exact extracted server source, cached dependencies and placeholder local-only configuration. The new negatives extend the source's real-handler/model-query in-memory harness; RPC/identity boundaries remain doubled as documented by that harness. This is fixture evidence, not a disposable database or production proof. The initial reviewer assertion required anonymous requests to return 401; existing public board reads may return 200. It was corrected to assert absence of forbidden post content. The final anonymous negative passes; the initial output is retained separately.

No product file, migration, live database, environment, installed app, owner data or user email was changed. No build, install, deploy, dependency update or phone flow was run. The iPhone remains on R2.2.2 `a69e9868`; WDA remains stopped. All five inherited untracked entries remain intact. Skills used: none; GitHub connector used read-only for exact-head CI. MAIN UI TOUCHED: none.

## Handoff and register states

- **734:** new/open P2, server correction required in the changed read paths.
- **071:** privacy facets accepted as fixed-unverified on source/fixtures; live closure remains with the final release.
- **732/070/069:** prior #1772 acceptance carries unchanged, without rerunning the migration review.
- **912:** owner-held read facets accepted; 734 prevents accepting the complete sibling owner projection. PS-3.01, PS-3.11 and PS-3.26 remain in progress.
- Existing server-disclosed IDs/counts-only board metadata and aggregate-stat P3 limitations remain outside this correction. No new owner decision is needed to fix 734.

Next: server corrects the three author-removal projections and republishes a small exact delta, preserving every accepted privacy/held-read boundary. Android incorporation, all-green combined CI, an owner-granted release, and phone verification remain separate gates.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-a0e2b791.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-a0e2b791/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
