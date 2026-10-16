# Native reply continuation — Batch 4 server unit

2026-10-16. Task `server-continue-after-source`, execution `server-mvaqkpns-5h4uu`, input message `125750f4-cbd1-4f0d-b779-2437db8feb55` (#70). Branch `server/main-batch4`, managed checkout `/home/iamnaym0ri/projects/rora-main-b4`.

**B4-S06 is implemented and locally verified; B4-03.3 remains partially complete across the product.** Reader and Showcase previously stopped after 100 replies across a root page. There was no reply cursor or per-root total. The new source preserves that bounded preview and adds per-root continuation, making the remaining authorized replies addressable without inventing a total. Shared-client integration, independent review, operator deployment, installation and owner acceptance remain open. This is a consumable partial `server-source`, not `server-complete` or a phone build source.

## Verified input and preserved scope

Fetched exact source `2fb0be782b152b83553d5304c053738dc10a3dad` from origin and verified all five supplied artifact SHA256 values. It is an ancestor of the starting clean documentation tip `134cdd9985eb4c0f8d428259993cf18f49fa5780`. Existing backend tree `0a779b8bb03dfc9b6d9fa726d552367df30a3b3d` and B4-S01/S02/S04 corrections are preserved. The earlier iOS review documentation is also retained.

Before editing authority-sensitive reads, traced both native authority/work lookups, root/reply queries, shared block/moderation filtering, safe persona projection, route authentication and read-rate limits. The new path uses those existing boundaries. No shared frontend, native project, signing, legal selection or deployment guard was changed. No production database/media/session access, social action, schema migration, build, install, deploy or environment change was performed in this unit.

## Implementation

- `backend-logic/verseArch/recipes/nativeDiscussionReplies.js` owns only bounded read pagination. Initial previews fetch one sentinel beyond the existing 100-row cap, return the same maximum 100 raw replies, and attach `repliesComplete`/`repliesNextCursor` to each returned root. On a clipped preview, every returned root gets a cursor at its own last scanned reply, or at its beginning if it received none. This avoids starving roots behind a busy thread and preserves batched queries instead of adding per-root count queries.
- `readerRuntimeService.js` and `showcaseRuntimeService.js` add `listReaderDiscussionReplies` and `listShowcaseDiscussionReplies`. They re-resolve current authority and the exact readable Work before any comment lookup. The shared reader then requires the exact visible root, scans up to 100 replies plus a sentinel, and progresses on raw rows before filtering. Existing author/media, moderation notice, `editedAt` and ownership projections apply to the returned replies.
- `readerRoutes.js` and `showcaseRoutes.js` add authenticated GET `/:id/{reader|showcase}/works/:workId/discussion/:commentId/replies`. They use the existing read-rate bucket, error mapping and logger. Existing creates, edits, deletes, reliable operation receipts and root pagination are untouched.

The full client contract is [C-3.2](../contracts.md#c-32--native-per-root-reply-continuation-b4-s06). No exact reply total is exposed. `repliesComplete:false` means that further scanning is required, not that another visible row is guaranteed. Both a starved preview root and a filtered page may continue to an empty result. The client must keep continuation reachable even at zero visible rows and must not mistake root `nextCursor` for `repliesNextCursor`.

Reply cursors bind recipe/Verse/work/root, reject malformed input, constrain timestamp syntax before constructing the PostgREST predicate, and retain timestamp microseconds plus an ID tie-break. Deleting the last scanned reply does not break continuation. A previously issued cursor cannot bypass revoked membership, current work denial, a missing/foreign/nested root or block/moderation omission. As with existing reads, this is not a cross-request snapshot; newly inserted earlier rows or changed visibility require a fresh read.

## Verification

| Check | Result and evidence |
| --- | --- |
| Before runtime changes: four focused cap/HTTP tests | **4 failed as expected**: missing completeness/cursor fields and new routes returning 404. [Negative transcript](evidence/native-replies-before.txt). |
| `node node_modules/vitest/vitest.mjs run tests/mainBatch4NativeReplies.test.mjs tests/readerDiscussionProjectionContract.test.mjs tests/feedBatch2NativeAvatar.test.mjs --maxWorkers=1 --no-file-parallelism`, from `backend-logic` | **115/115 PASS**, three files. Includes 69 new native reply tests and 46 existing projection/avatar tests. [Transcript](evidence/native-replies-tests.txt). |
| Reader canonical contract | **16/16 PASS**. [Contract transcript](evidence/native-replies-contract-tests.txt). |
| Showcase discussion adapter contract | **14/14 PASS**. Same transcript. |
| Showcase canonical contract | **35/36**, one historical source-scanner mismatch. It expects `create_showcase_comment_v1` inline although R12 already invokes it through `discussionOperation.js`. The exact unchanged failing assertion fails identically on immutable R12, prior server-source and this candidate. [Comparison](evidence/native-replies-canonical-baseline.json), [reproducer](evidence/audit-showcase-reply-contract.mjs). This is retained as an audit mismatch, not silently repaired or reported green. |
| Legal artifact integrity | **306/306 bindings PASS**, `activationAllowed=false`. None of the five changed/new runtime paths is a current source-binding entry; the manifest is unchanged. [Receipt and runtime hashes](evidence/native-replies-legal.json). |

The new tests exercise both real services and Express routers over synthetic persistence. They cover 225 replies; exact cap versus overflow; starved and empty roots; interleaved roots and separate root pagination; excluded cross-work children; fully filtered pages; safe notices/edits/personas; block and inactive-author handling; missing, nested and foreign roots; revoked membership including reuse of an existing cursor; persona/work/publication denial; timestamp microseconds and ID ties; deleted cursor rows; cursor scope/format errors; bounded page size; and truthful HTTP auth/rate/dependency errors. Writes/RPCs are unavailable in the fixture and asserted absent.

The Supabase query model, auth/rate dependencies and moderation decisions are isolated mocks. These tests establish service/route behavior against those boundaries; they do **not** establish a production PostgREST response, physical phone rendering, production latency or a full live permission audit. The prior access-policy and decoded-media evidence remains attached to the previous source. No new database schema or query primitive beyond the existing ordered, scoped comment reads is needed.

The canonical mismatch comparison runs only the exact source assertion, not the whole historical suite. Reproduce with `node docs/reports/main-batch4/server/evidence/audit-showcase-reply-contract.mjs`. Focused test commands and exit codes are retained in the transcripts. No broad historical test restart was performed.

## Remaining work and release implications

Android should consume C-3.2 across the existing native adapters used by Joined Feed, expanded Profile, standalone Reader/Showcase and applicable Look Into discussion surfaces. Preserve collapsed replies, honest loaded counts with separate continuation, stale-read suppression and all durable mutation evidence. The single live requirement ledger should mark B4-03.3's native server continuation implemented/locally verified; client adoption, generic/Main coverage, independent review, deployment, installed observations and owner acceptance stay open.

iMac should independently review this exact partial publication, including scoped cursors, zero-visible-row progress, root authorization, unchanged author/media projection and the reported test limits. This source does not claim resolution of the iPhone keyboard/caret/isolation findings.

The later combined release requires the operator to deploy this backend before the new client depends on these fields/routes. No configuration, environment, migration, new RPC, permission grant or storage change is needed for this unit. Existing clients ignore the additive metadata and retain their prior behavior. The full reviewed release proposal and rollback remain an assembly task; no production action is authorized or requested here.

Next server units remain the other avatar paths, every 50 MB attachment enforcement layer, full-collection ordering/catalog policy, Overview banner projection and reporting persistence. C-4.3 empty filtered Feed continuation remains a client follow-up. Unlisted catalog promises and legitimate private-work restrictions remain unresolved policy inputs, not permissions to broaden access.
