# Main Batch 4 — server contracts

Partial server-source, updated `server-continue-after-source` retry a2, 2026-10-16. Existing R12/S routes and mutation contracts remain stable. This source implements Feed admission and Reader avatar corrections described below, with isolated tests and read-only media evidence. They are **not deployed or installed**, and this is not a complete-backend declaration. [Implementation and verification](server/reader-fixes.md).

Baseline: R `8de78a8b100e91055ed02401c9864bdb53af21c2`, S `79b56524cfd64e52d574a683a9f42fef4a7175e9`. [Baseline reconciliation](server/baseline-reconciliation.md), [Reader investigation](server/reader-investigation.md), [metadata receipt](server/evidence/reader-inventory.json).

## C-4.1 — Reader identity and reported fixtures

`packet.verse.verseId` is the canonical numeric Verse ID. `packet.content.contentId` is the canonical `rora_posts.id`; for Reader/Showcase it is also the native work ID. This equivalence is specific to these post-backed adapters, not a rule for arbitrary resource IDs. `packet.packetId` is a composite presentation key, never an endpoint ID. `rora_comments.id` is a separate comment coordinate. Names, recipe keys, template keys, slugs and persona IDs must not replace any of these coordinates.

| Reported surface | Exact Verse / slug | Works | Current access evidence |
| --- | --- | --- | --- |
| My Library, stored name `MY LIBLARY` | 303 / `my-liblary` | 3449, 3450, 3451, 3452 | All private, authored/owned by account28. Account28 membership546/persona392; account30 membership559/persona408. Both memberships active and personas correctly scoped. Account30 joined `2026-10-15T04:06:36.739Z`; membership is not missing. |
| Quiet Machines, three works | 228 / `quiet-machines-g6tmc` | 2932, 2933, 2934 | All private, authored/owned by account50. Account28 membership456/persona314 is active, but is not the owner/author. Account30 has no active membership in the capture. |
| Quiet Machines, four works | 219 / `quiet-machines-6n89b` | 2919, 2920, 2921, 2922 | All public within an unlisted Verse. Account28 membership457/persona315 is active. Account30 has no active membership in the capture. |
| Another duplicate, excluded from content | 222 / `quiet-machines-g38fv` | None | Verse is discarded despite its recipe-instance status being active. Do not restore or conflate it with 219/228. |

All four rows resolve to Reader recipe instances; exact instance UUIDs and archetypes are in the receipt. The receipt is a read-only database snapshot plus execution of the existing pure visibility policy. It is **not** a preserved-user-session HTTP response or current phone observation.

Reader uses authenticated routes:

| Purpose | Method and route | Relevant contract |
| --- | --- | --- |
| Runtime identity/capabilities | GET `/verses/:verseId/reader/runtime` | `{ok:true,runtime}`; rechecks membership/persona/active Reader instance. |
| Native collection | GET `/verses/:verseId/reader/works?lifecycle=active&limit=24&cursor=…` | `{ok:true,works,nextCursor,…}`; limit clamped 6–48; owner may explicitly request archived. |
| Native work | GET `/verses/:verseId/reader/works/:workId` | `{ok:true,work}`; exact Verse/work plus visibility, lifecycle, moderation and route content-access checks. |
| Discussion | GET `/verses/:verseId/reader/works/:workId/discussion` | `{ok:true,threads,nextCursor,capabilities}`. See C-2.1/C-3.1. |
| Like from Main | POST `/rora/main/feed/posts/:workId/like` | Existing toggle; `{liked,likeCount,subaccountId}`. Current Main post-read rule and Verse participation both apply. No native like bypass exists. |
| Bookmark | PUT `/verses/:verseId/reader/works/:workId/save` | Exactly `{saved:boolean}`; native Reader identity and access. |
| Joined packets | GET `/rora/main/feed/joined-verses?limit=…&before=…` | `{packets,hasMore,nextCursor,feedModel:'recipe_bundles_v1'}`. Candidate correction C-4.3 below; production still has B4-S01 until owner deployment. |

Examples: account28's permitted Quiet Machines discussion uses `/verses/219/reader/works/2920/discussion`; three-work Quiet Machines uses Verse228/work2932 and currently denies account28 because the work is private. My Library account30 must not be granted access to private work3449 merely because joining succeeded. A safe client re-read cannot broaden these permissions.

## C-4.2 — Reader denials and safe reads

The current native service validates numeric coordinates, active membership and an exact active Verse persona on each request. These are database reads, not a cached client capability grant. `fetchAuthorizedSelfVersePost` maps `private` to owner/author-only and `followers`/`members` to active-member access. Archived works are absent except the explicit owner projection; discussion does not permit archived works. The current cross-account difference in C-4.1 is therefore consistent with preserved permissions.

| Response | Meaning and client treatment |
| --- | --- |
| 400 `READER_CONTEXT_INVALID` / `READER_WORK_INVALID` | Malformed coordinate; correct construction, not a retry loop. |
| 404 `READER_NOT_FOUND` | Missing/incompatible/terminal Reader or unavailable membership. Does not reveal which private prerequisite failed. |
| 404 `READER_WORK_NOT_FOUND` | Missing, wrong-Verse, private/inaccessible, archived or suppressed work. It is not proof the row was deleted or the app binary is wrong. |
| 404 `READER_DISCUSSION_NOT_FOUND` | Reader discussion disabled/unavailable. |
| 503 `READER_IDENTITY_UNAVAILABLE` | Active membership has no usable exact persona. Preserve the truthful service state. |
| 500 `READER_INTERNAL_ERROR` | Unexpected dependency/service failure; preserve existing service-recovery handling. |
| 429 `RATE_LIMITED` | Rate limit; do not repeatedly retry. |
| Main like 404 `Post not found` | Main post read did not admit this viewer. |
| Main like 403 `VERSE_MEMBERSHIP_REQUIRED` | Readable post, but current Verse participation is missing. |

Work GET may also return a 404 without a code after the route-level content guard. Preserve established recipe-compatibility and global authentication/legal gates. An error panel may offer a bounded safe read for recoverable failures; it must not replay a mutation or use a generic route to evade a definitive denial. Generic wording such as “This work is unavailable” avoids asserting that a permission-preserving 404 proves deletion.

**B4-S01, implemented in source; review/deployment pending:** the old Feed admission checked author-profile privacy but omitted work visibility. Both ordinary and representative candidates now pass the existing `visiblePostReferences` authority and current Verse participation. Private rows retain their permissions. Do not patch fixture IDs or relax private work authority on the client.

## C-4.3 — Joined Feed admission and continuation

The candidate re-reads current persisted posts before packet construction and applies the shared Main read rule (exact resource/persona, lifecycle, work tier, author privacy, moderation/blocks, age/classification), plus existing Verse participation for a Joined surface. The membership-named self-Verse persona must belong to that exact Verse. A candidate moved to a different Verse/persona during the read is withheld. Native resource identity, routes, payload shape and mutation endpoints remain unchanged.

This applies to **both** global candidates and first-page representatives. Author/owner access to private works remains legitimate; another member's join does not unlock those works. Previously cached packets can still encounter definitive detail denials until refreshed, and must keep C-4.2's truthful handling.

The existing scan is bounded at five batches, each with `2 * limit` candidates plus a sentinel. When filtering removes every scanned candidate but unscanned candidates remain, the response may be `{packets:[],hasMore:true,nextCursor:'timestamp|id',feedModel:'recipe_bundles_v1'}`. Continue from that cursor using a bounded safe read or reachable continuation control; an empty page is not necessarily end-of-collection. `hasMore` describes candidate continuation, not a promise that the next page contains permitted rows. Cursor progress uses raw scanned coordinates; if an admitted remainder did not fit, it resumes immediately after the last selected candidate. Additive representatives cannot change that cursor. The existing four-candidate representative cap remains, so that first-page sample is not a complete per-Verse inventory.

**Android follow-up B4-S05:** inherited R12 `FeedSection.jsx` records `hasMore/nextCursor`, but renders its `packetListRef` and continuation sentinel only in the nonempty-packets branch. Thus its autoload has no scroll surface after an empty filtered first page. Make continuation reachable in that state and cover it with a shared-client fixture. This server publication does not edit that client-owned file.

## C-2.1 — Unified composer must retain canonical edit/create semantics

| Surface | Create | Edit / delete | Success |
| --- | --- | --- | --- |
| Generic Main/Joined comments, including Aesthetic | POST `/rora/main/feed/posts/:postId/interaction`, `{text,parentCommentId?}` | PATCH / DELETE `/rora/main/feed/posts/:postId/interactions/:commentId`; PATCH exactly `{text}` | Create `{comment}`; edit `{interaction}`; delete `{deleted:true,commentId}`. |
| Reader | POST `/verses/:verseId/reader/works/:workId/discussion`, `{text,parentId?,operationId}` | PATCH / DELETE same path plus `/:commentId`; PATCH exactly `{text}` | `{ok:true,comment}`; delete `{ok:true,deleted:true,commentId}`. |
| Showcase | POST `/verses/:verseId/showcase/works/:workId/discussion`, same native create fields | PATCH / DELETE same path plus `/:commentId`; PATCH exactly `{text}` | Same native shapes. |

All edits use trimmed text of 1–2000 characters. Native creates also use 1–2000; generic creates allow up to 5000. `editedAt` is authoritative and must survive normalization and refresh. `canManage` is a presentation capability, not a replacement for server authorization. Reader/Showcase generic mutation aliases refuse with `409 native_discussion_required`; expanded Profile must reuse the same recipe adapter as Joined Feed.

Reliable creates use `Idempotency-Key`; native creates pair it with the identical body `operationId`. Retain the same account, Verse/work, operation ID and exact original payload. GET `/rora/main/actions/main_comment/:operationId` reads status and never creates. Existing bounded status-first recovery rules still apply.

PATCH/DELETE have no create receipt or idempotency protocol. A lost response means unknown outcome. Preserve the dispatched edit/delete evidence, read the same authorized resource, and reconcile the canonical ID/text/editedAt. Never convert Edit Send into POST, infer a local edited timestamp or automatically replay an uncertain PATCH. Sheet dismissal may clear unsent reply/edit working buffers; it cannot erase dispatched/uncertain operation evidence or cancel a committed server action. Ordinary drafts remain separate.

## C-3.1 — Current reply counts and continuation limit

Reader discussion defaults to 10 roots, clamped 1–20. Roots sort newest first by timestamp/ID; `nextCursor` continues roots. Replies sort oldest first and are capped at **100 across the fetched root set**. There is no authoritative per-parent total or per-parent reply cursor in the current Reader response. Showcase uses the same root maximum and reply fanout; its `total` counts stored comments for the work, including roots and replies before viewer filtering. It is neither a visible root count nor each root's reply total.

Do not label a loaded subset as a proven complete total or treat root pagination as reply continuation. Removing “loaded” from the toggle alone cannot close B4-03.3. A subsequent server unit must supply honest reply completeness/continuation if the client needs to make all replies reachable. This source does not invent fields that the API does not return.

## C-5.1 — Reader avatar identity and canonical media projection

Reader comments expose native `author:{subaccountId,displayName,avatar}` or `null`; `avatar` is a permitted `{src}` or a Resource Core rendition descriptor. `loadProfileMap` scopes personas/memberships to the exact Verse and filters missing, deactivated, purged and blocked personas. Main account pictures are not a fallback for a missing Verse author. Keep the protected-image renderer and the current byte authorization paths.

**B4-S02, implemented in source; review/deployment pending:** Reader's validated string branch now calls the existing `projectMediaUrl` used by the R12 media correction. Native comments, replies, create/edit responses, work previews and curator projections therefore keep their persona identity while trusted historical storage references use the canonical media gate. Existing relative/already-gated URLs and external hosts remain unchanged; Resource Core descriptor resolution and denial remain intact. No stored descriptor, hostname registry or access grant changed.

[Read-only media evidence](server/evidence/reader-avatar-media.json) proves persona315 (Verse219) and persona392 (Verse303) currently refer to the same owned object `0f525528-38e1-43f4-964e-196c8173af16`, through their own stored descriptors. The candidate changes the former's legacy presentation; the latter was already gated. Existing authorization admits anonymous/28/30 for these exact bytes. Anonymous approved-gateway GET returned 200 JPEG, 60,474 bytes; full decode is 736×736 RGB, SHA256 `4b2ee91073952b0b029893631e11117613b9b709c7adf924195540d09c6f1285`. This is neither an authenticated native-discussion response nor an installed phone rendering claim. Other unavailable/denied resource behavior is verified in isolated service fixtures.

Share friends' permitted Main identity and preview-author projection remain separate B4-05 investigations. C-8.x (all attachment limits), C-10.x (full collection ordering), C-11.x (discovery), C-13.x (banner projection) and C-15.x (report persistence) are not yet published. Unlisted Verse219/228 and discarded222 are concrete discovery-policy inputs; exposing currently unlisted catalog metadata needs the B4-11 promise audit before a decision.
