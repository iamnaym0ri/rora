# Batch 3 comment contract and scoped corrections

Android dependency request: `24c22cb161bca641d3825d1fb6ee53a4a9a5fee9`, `docs/reports/feed-batch3/agent-handoff.md`, item 4. This is a server contract inventory, not another requirement ledger. Baseline is installed combined R11 `718d27d625d889d4d29ff77396d7c0a43f892605`, deployed S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, backend tree `9c70636bf7c0d085f64228a4f7fd88644d1546a1`.

The existing contracts below are supported by that baseline. Corrections explicitly marked **proposed source** are in this publication's backend tree; they require matching independent review and the eventual separately authorized API rollout. They are not installed or deployed by this report. No SQL/RPC change, production mutation, test comment or deployment was performed. Parent server's bounded read-only production catalog capture at `2026-10-14T23:15:04.620Z` is retained in `evidence/comment-catalog.json`.

## Exact client coordinates and envelopes

`packet.content.contentId` is the canonical `rora_posts.id`, including native works. A native route uses the numeric canonical Verse ID and that work ID. `verseName`, author display name, template labels and recipe names are presentation/adapter choices, never substitute IDs. Comments use canonical `rora_comments.id`; normalize numeric/string IDs for map keys without inventing another comment store.

| Surface | Read/create | Edit/delete | Successful shapes |
| --- | --- | --- | --- |
| Generic Joined Verse, including Aesthetic | GET `/rora/main/feed/posts/:postId/interactions`; POST singular `/interaction` with `{text,parentCommentId?}` | PATCH/DELETE `/rora/main/feed/posts/:postId/interactions/:commentId`; PATCH `{text}` | GET `{interactions:[...]}`; POST 201 `{comment}`; PATCH `{interaction}`; DELETE `{deleted:true,commentId}` |
| Reader | GET/POST `/verses/:verseId/reader/works/:workId/discussion`; POST `{text,parentId?,operationId}` for reliable creates | PATCH/DELETE same path plus `/:commentId`; PATCH exactly `{text}` | GET `{ok:true,threads,nextCursor,capabilities}`; POST 200/PATCH 200 `{ok:true,comment}`; DELETE `{ok:true,deleted:true,commentId}` |
| Showcase | GET/POST `/verses/:verseId/showcase/works/:workId/discussion`; same native create fields | PATCH/DELETE same path plus `/:commentId`; PATCH exactly `{text}` | GET adds `workId,total` to native shape; POST 201/PATCH 200 `{ok:true,comment}`; DELETE same native shape |

Generic comments expose `id,postId,text,createdAt,editedAt,parentCommentId,userId,subaccountId,username,pfp,author,canManage` and safe `_moderation` when present. Native comments expose string `id,parentId`, `text,createdAt,editedAt,canManage,author`; author is native `{subaccountId,displayName,avatar}` or explicit `null` (Showcase also `isOwner`). An absent/departed/blocked persona must not be filled from Main. Avatar resolution is covered separately by the server media report.

## Editing and uncertainty

All full discussion reads and successful PATCH acknowledgments already carry authoritative `editedAt` from `rora_comments.edited_at`. New rows return null. Retain that server value through normalization, merging and refresh; never infer an edit from local mode entry, attempted text or client time. Generic creation accepts up to 5000 characters, but **every edit accepts trimmed 1–2000 characters**, as do native creates. Generic edit fields currently allow 5000; Android should correct this without truncating the original or its preserved edit draft.

The current live `mutate_owned_rora_comment_v1` locks the row matching exact comment ID, post ID and user ID. It returns `not_found` for mismatches, validates trimmed text, stamps `edited_at=clock_timestamp()` on edit, and decrements the root counter only for root deletion. It has no operation ID, request hash or edit-version compare-and-set. PATCH does not use the create journal. Repeating PATCH can restamp the edit and invoke moderation again. A lost PATCH response therefore means **outcome unknown**: preserve the edit text, refresh the same authorized resource, reconcile the canonical ID/text/editedAt, and do not automatically retry or claim failure proves noncommit. Cancel before submitting only exits local edit mode; stopping local HTTP work cannot undo a committed edit. Delete uncertainty is likewise resolved by reads, not a destructive blind retry.

`canManage` is the existing comment-ownership flag. It does not replace current server authorization. Native mutation re-resolves active membership, exact active persona, recipe instance and work visibility; Reader also requires enabled discussion. Missing/inaccessible/archived work and removed membership are not an empty successful discussion. Generic mutation previously checked readable post plus row ownership only.

**Proposed source correction:** generic PATCH/DELETE now require current Verse participation and return `403 VERSE_MEMBERSHIP_REQUIRED` before mutation if the seat is gone. Persisted Reader/Showcase work metadata returns `409 native_discussion_required` on generic mutation, preserving the typed native gate rather than bypassing it through Main aliases. Main-native behavior remains unchanged. R11's Main comments adapter already selects typed mutation paths for these recipes, as do native Reader/Showcase components; no client path migration is needed. This closes a concrete negative invariant: a formerly permitted public read must not authorize a discussion mutation after access loss.

**Proposed source correction:** the production Reader preview RPC omits `edited_at`, although full discussion reads select it. Reader's API now makes one bounded read using the native discussion columns (`id,post_id,parent_comment_id,user_id,text,created_at,edited_at,verse_subaccount_id`) for exactly the RPC's selected preview IDs and the already authorized work IDs. It checks each exact pair, preserves RPC selection/order, then applies the existing visibility filter to the current rows. Text and edit timestamp come from the same row if an edit races the RPC; old preview text is not combined with a newer timestamp. Missing/deleted/cross-work rows are omitted; query failure fails the read rather than presenting an invented unedited state. This is API-only hydration; the RPC and full discussion pagination are unchanged.

## Replies, order, counts and safe excerpts

| Existing behavior | Generic Joined Verse | Reader / Showcase |
| --- | --- | --- |
| Parent validation | Existing visible same-post comment; generic service does not impose root-only ancestry | Existing visible same-work **root** only; replies to replies are refused |
| Root order | Flat query orders `created_at ASC`; no ID tie-break/cursor contract | `created_at DESC,id DESC`; default 10 roots, max 20; opaque `nextCursor` continues roots |
| Reply order/load | Flat response, no explicit pagination metadata | `created_at ASC,id ASC`; **100 replies across all roots in the fetched page**, not 100 per root |
| Counts | No per-root total or completeness field | No per-root total or reply cursor. Showcase `total` is all stored work comments before visibility filtering; Reader work `discussion.total` is the same kind of aggregate from its preview RPC |

Root `nextCursor=null` does not establish reply completeness. The shared post `comment_count` tracks roots, while native work totals include replies. Do not substitute either for a parent's reply count. `threads[].replies.length` counts loaded visible replies only. Preserve root continuation and label loaded counts honestly; independent reply continuation/authoritative per-parent totals are absent and remain the separately tracked pagination limitation. Do not claim the later suggested 30-root/20-reply defaults are already deployed.

Generic `commentThreads` currently rebuilds only roots plus direct replies; Android must preserve any supplied deeper native ancestry rather than silently reparenting/dropping it. Do not submit a generic route merely to bypass a native root-only restriction. Collapse/expansion state is local presentation keyed by account/resource/root ID; it must not mutate the canonical parent, clear drafts/pending operations, or mislabel a loaded subset as the entire thread.

Use only the currently authorized comment body's excerpt with its exact parent ID. Safe shared moderation filtering can return redacted `removed_notice`/`stripped` rows, owner `under_review_notice`/`own_content` rows, or omit a row entirely. A cached excerpt must not override a later unavailable/withheld response. Null author alone means withheld/missing persona, not necessarily a removed comment body.

**Proposed source correction:** Reader/Showcase projections previously discarded `_moderation` after the shared filter made its visibility/redaction decision. They now retain that existing safe annotation beside the already filtered text, on roots/replies and Reader previews. They do not reconstruct withheld content, add private moderation fields or change ownership flags. Android should retain and consume the annotation for truthful status/excerpts and avoid offering replies to a non-visible target; server create validation remains authoritative.

## Creation recovery remains distinct from editing

Reliable generic creation uses `Idempotency-Key`; native creation pairs that header with identical body `operationId`. Native exact body/recipe/Verse/work coordinates are fingerprinted under account and `main_comment` operation identity. Recover through GET `/rora/main/actions/main_comment/:operationId`, which never executes a mutation. Initial acknowledgments and recovery resolve one canonical comment ID; recovery's wrapper is `{state:'committed',committed:true,operationId,result:{interaction}}`.

The R11 native client deliberately keeps recovered author null/management disabled until a typed native refresh restores its current persona/permissions. Preserve that safe adaptation. The status response uses the current canonical row, so an independently changed/removed row may fail the original-text matcher; that uncertainty never grants a new-ID resend.

`404 operation_not_found` alone permits the existing same-ID/exact-payload retry disposition. Access loss, `410 operation_expired`, `410 operation_committed_unavailable`, changed-payload `409 idempotency_conflict`, unavailable status/503 and other uncertainty never authorize a generic/unkeyed fallback or new-ID resend. Native committed reply recovery precedes validation of a now-missing original parent; ordinary new replies still revalidate it. Moderation precedes fallible persona projection and replay guards avoid duplicate create/count/moderation side effects. Comment server cancellation remains unsupported; local stop retains unresolved work and cannot promise no server commit. No notification ownership change is proposed here.

## Evidence and remaining boundaries

Focused isolated service tests, no live social operations:

- `comment-moderation-negative.txt`: 8 desired-invariant failures on baseline (all missing native notices), 2 omitted-row checks already passed.
- `comment-preview-negative.txt`: 5 desired-invariant failures on baseline for missing metadata/read, deleted/cross-work rows and query failure.
- `comment-mutation-negative.txt`: 12 desired-invariant failures on baseline for native bypass and missing participation/failure gate; 6 unchanged behaviors already passed.
- `comment-contract-positive.txt`: **53/53** across `feedBatch3CommentMutation.test.mjs`, extended `feedBatch2NativeAvatar.test.mjs` and `readerDiscussionProjectionContract.test.mjs`, serial one-worker run. This covers real service adapters with isolated database/media/moderation boundaries, not a production failure or physical-device run.
- Parent review found that the initial preview hydration combined old RPC text with current `edited_at`. `comment-preview-concurrency-negative.txt` reproduces that exact race (1 failure). The corrected full-row read, order/selection preservation and subsequent redaction pass **27/27** in the changed `feedBatch2NativeAvatar.test.mjs` (`comment-preview-concurrency-positive.txt`); the unaffected mutation/full-discussion test evidence above carries.

Source changes are limited to `mainContentService.js`, `readerRuntimeService.js`, `showcaseRuntimeService.js` and the two targeted test files. The parent server owns final source publication, legal-binding refresh, independent-review handoff and deployment proposal. Existing creation/recovery/database proof carries; it was not rerun. Native SQL row-lock/mutation definition was inspected read-only, not re-executed against owner data. No per-parent pagination implementation, edit receipt protocol, notification rebuild or new public API endpoint is claimed. Android owns adapted UI/source and iMac independently reviews; installed observations and owner acceptance remain pending Batch 3 delivery.
