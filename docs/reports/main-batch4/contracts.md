# Main Batch 4 — server contracts

Partial server-source, updated `server-continue-after-source`, **B4-S19 receipt lifecycle transition/rollback correction**, 2026-10-17. C-8.2c now requires the no-table prelude and compatibility backend B before the receipt schema; B is the post-schema rollback target. [Current report](server/native-lifecycle-compatibility.md), [single release dependency list](server/release-proposal-draft.md). S18 catalog policy and all client payloads/routes remain unchanged. This source is **not deployed or installed**, not server-complete, and not a phone build source. Exact independent review is pending.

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

## C-3.1 — Deployed baseline reply counts and continuation limit

Reader discussion defaults to 10 roots, clamped 1–20. Roots sort newest first by timestamp/ID; `nextCursor` continues roots. Replies sort oldest first and are capped at **100 across the fetched root set**. Deployed R12/S has no authoritative per-parent total or per-parent reply cursor. Showcase uses the same root maximum and reply fanout; its `total` counts stored comments for the work, including roots and replies before viewer filtering. It is neither a visible root count nor each root's reply total.

Do not label a loaded subset as a proven complete total or treat root pagination as reply continuation. Removing “loaded” from the toggle alone cannot close B4-03.3. The candidate now implements C-3.2; production still has the baseline limit until the operator's combined-release deployment.

## C-3.2 — Native per-root reply continuation (B4-S06)

**Implemented and locally verified in this source; independent review, deployment, shared-client adoption and phone evidence pending.** The existing Reader/Showcase discussion GET still returns the same roots, initial reply arrays, root `nextCursor` and capabilities. Each returned root additionally carries:

```json
{
  "id": "90",
  "replies": [],
  "repliesComplete": false,
  "repliesNextCursor": "opaque-server-cursor"
}
```

This example illustrates a root whose preview received no rows within the shared cap; it is not a production fixture. No `replyCount` is added and Showcase `total` keeps its existing meaning.

| Read | Route and response |
| --- | --- |
| Reader root replies | GET `/verses/:verseId/reader/works/:workId/discussion/:commentId/replies?limit=20&cursor=…` |
| Showcase root replies | GET `/verses/:verseId/showcase/works/:workId/discussion/:commentId/replies?limit=20&cursor=…` |
| Both responses | `{ok:true,parentId,replies,repliesComplete,repliesNextCursor}`; IDs are strings; reply rows use the existing native comment projection, including persona, moderation notice, canonical `editedAt` and ownership capability. |

`:commentId` is the **root's canonical comment ID** within the specified native Work, never a reply ID or Feed packet key. The optional `limit` defaults to 20 and is clamped to an integer from 1 to 100. Omit `cursor` for the start; otherwise echo the exact returned `repliesNextCursor`. Ordering is ascending `(created_at,id)` and preserves PostgreSQL timestamp precision. Existing root pagination is unchanged and uses its separate descending `nextCursor`.

`repliesComplete:true` and a null reply cursor mean that this query found no additional raw rows after the scanned range at read time. `false` always supplies a continuation cursor. The initial shared preview reads one extra sentinel but still projects at most 100 raw replies across the root set. If that preview was clipped, **every returned root gets a continuation**, including roots with zero loaded replies. This is conservative: another root may have exhausted the cap, so a continuation can finish empty. No exact per-root total is inferred from that sentinel.

Per-root reads scan at most `limit + 1` rows. Block/moderation filters can produce `{replies:[],repliesComplete:false,repliesNextCursor:…}`. Progress follows the last **raw scanned** coordinate, so the next cursor advances even when nothing is visible. The cursor binds recipe/Verse/work/root; mismatches, malformed coordinates and unsafe timestamp strings return 400 `READER_DISCUSSION_CURSOR_INVALID` or `SHOWCASE_DISCUSSION_CURSOR_INVALID`. The cursor is a position, never an access grant.

Each request re-resolves current native membership/persona/work authority. It also requires an existing root on that exact Work that survives the current block/moderation read filter. Missing, wrong-work, nested, blocked or omitted roots return 404 `*_COMMENT_NOT_FOUND`; invalid root IDs return 400 `*_COMMENT_INVALID`. Work/context/discussion denials retain C-4.2 and the corresponding existing Showcase errors. Reader's discussion-enabled check remains required. Safe redacted root notices retain the existing read behavior; they do not grant a new write capability. Dependency failure remains a real error, not a completed empty page. Both new routes require authentication and share the existing recipe read bucket (120 reads per user per 60 seconds).

**Android adoption:** preserve the new root fields in the adapter/model; keep replies collapsed initially; use loaded visible rows for “View N replies” with correct singular wording and a separate reachable “Load more replies” control whenever a reply cursor exists. A root with zero loaded replies must still expose continuation. Merge by canonical comment ID only into the matching account/Verse/work/root, keep root and reply cursors separate, and discard stale reads after dismissal or resource/account changes. Preserve the previous cursor/rows on failure; retry only this safe GET. Bound any automatic empty-page traversal and leave a reachable continuation control. Stop on definitive access loss; do not fall back to generic mutations or replay pending work. An absent field from older production is unknown completeness, not `true`, and does not authorize inventing a cursor.

These are ordinary live keyset reads, not a frozen snapshot or a subscription. Fresh reads are still needed after new comments, edits, deletes or access/moderation changes. No mutation, durable-draft, count, schema, stored descriptor or permission contract changes in this unit. Generic Main/Aesthetic pagination is outside this native unit and is not certified by these tests.

## C-5.1 — Reader avatar identity and canonical media projection

Reader comments expose native `author:{subaccountId,displayName,avatar}` or `null`; `avatar` is a permitted `{src}` or a Resource Core rendition descriptor. `loadProfileMap` scopes personas/memberships to the exact Verse and filters missing, deactivated, purged and blocked personas. Main account pictures are not a fallback for a missing Verse author. Keep the protected-image renderer and the current byte authorization paths.

**B4-S02, implemented in source; review/deployment pending:** Reader's validated string branch now calls the existing `projectMediaUrl` used by the R12 media correction. Native comments, replies, create/edit responses, work previews and curator projections therefore keep their persona identity while trusted historical storage references use the canonical media gate. Existing relative/already-gated URLs and external hosts remain unchanged; Resource Core descriptor resolution and denial remain intact. No stored descriptor, hostname registry or access grant changed.

[Read-only media evidence](server/evidence/reader-avatar-media.json) proves persona315 (Verse219) and persona392 (Verse303) currently refer to the same owned object `0f525528-38e1-43f4-964e-196c8173af16`, through their own stored descriptors. The candidate changes the former's legacy presentation; the latter was already gated. Existing authorization admits anonymous/28/30 for these exact bytes. Anonymous approved-gateway GET returned 200 JPEG, 60,474 bytes; full decode is 736×736 RGB, SHA256 `4b2ee91073952b0b029893631e11117613b9b709c7adf924195540d09c6f1285`. This is neither an authenticated native-discussion response nor an installed phone rendering claim. Other unavailable/denied resource behavior is verified in isolated service fixtures.

## C-5.2 — Share recipients' permitted Main profile pictures (B4-S07)

The existing authenticated, own-account GET `/rora/main/feed/share/recipients?q=&limit=20&cursor=…` keeps its response shape:

```js
{
  friends: [{ userId, username, displayName, profilePicture, shareCount }],
  hasMore, nextCursor, query, order, asOf
}
```

`profilePicture` now contains the selected friend's permitted **Main** profile picture as a URL string, or `null`. It comes from `user_profiles` keyed by that row's `userId`; no Verse persona, current-viewer picture or name match substitutes for it. `displayName` remains the existing username value. The server hydrates only the emitted page (maximum 50 IDs) using two batch reads, excluding the pagination sentinel. Eligibility, full-relation search, ranking, counts, cursor tuple/expiry, route authentication, rate limits and send-time protections remain unchanged.

The shared visibility helper resolves current Main settings over legacy profile privacy, retaining its existing public default when neither contains a setting. Public and friends-visible profiles may supply images to these already-admitted mutual friends; private profiles do not. A missing profile/picture, malformed non-string/blank picture or failed lookup leaves `profilePicture:null` while preserving eligible recipients and pagination. Profile-read failure logs a bounded diagnostic; settings-read failure follows the existing helper's fail-closed behavior. An eligibility-RPC failure still returns 503 `share_recipients_unavailable`, never a guessed fallback list. Responses remain `Cache-Control: private, no-store`.

The existing `resolveProfilePicture` and R12 media projection preserve original object identity and canonicalize trusted historical Rora Storage descriptors. Already-projected and external URLs retain the helper's behavior; the retired default becomes `/brand/default-avatar.png`. Null-like legacy strings follow that helper's default resolution. No stored descriptor or hostname registry changes. A projected media reference grants no byte access: protected delivery still evaluates current media authority, session, blocks, privacy, lifecycle, restrictions and revocation.

**Android adoption:** continue rendering `profilePicture` through the existing protected-image component, with a circular fallback for null/unavailable/denied pictures and a clean circular crop for decoded images. Do not replace these Main identities with native Verse authors or bypass the media gateway. Keep search, ranking, four-row layout and send protections. No new endpoint or mutation integration is required.

[Read-only evidence](server/evidence/share-avatar-media.json) records account 28's eligible friends `[30,72,74,54,31]` and account 30's `[28,54]`, with runtime-role profile/settings reads. Profiles 28, 30 and 54 yielded approved public-gateway HTTP 200 and full image decodes. Profile 31 has a friends-only image: existing authority allows 28, denies anonymous and 30; no authenticated bytes were fetched or session created. Profiles 72 and 74 genuinely have no configured picture. Isolated endpoint-to-gateway fixtures verify permitted decoding and denied, revoked, missing and failed dependencies. Phone rendering and authenticated profile 31 decoding remain open.

## C-5.3 — Verse preview creator picture (B4-S08)

`GET /verses/preview/:slug` keeps the existing full-preview `author:{userId,username,displayName,avatarUrl,description}` shape. This card represents `verse.owner_user_id`'s Main creator profile and links to `/profile/:username`. It is distinct from C-5.1's native work/comment author, which uses an exact Verse persona. Neither identity is a fallback for the other.

The current preview viewer is now passed to the creator-picture lookup. For a configured string picture, self access remains allowed; other viewers follow effective Main-profile visibility, exact friendship for friends-only pictures, and bidirectional blocks. The existing settings precedence and failure behavior apply. Missing, malformed, denied or unavailable pictures return `avatarUrl:null`, retaining the creator's existing non-picture fields. Account/profile lookup failure retains the existing null-author fallback. No client-supplied creator identity, capability or media URL is accepted.

Permitted `avatarUrl` strings use existing `resolveProfilePicture` / R12 projection. The original object is preserved; canonical references and external URLs keep existing resolver semantics. Retired defaults use the local default asset; null-like legacy strings follow existing default normalization. No database descriptor is changed. The resulting reference does not grant media access: the gateway independently enforces current byte authority.

Preview admission and containment are unchanged. Public/unlisted full previews do not bypass creator-picture privacy or grant access to native content. Denied previews stay 404; valid restricted invitations still return the admission card without author/picture/stats. Predefined previews retain `author:null`. Cache controls remain private/no-store.

**Android adoption:** `VersePreviewPage.jsx` currently renders `previewAuthor.avatarUrl` with a plain `<img>`. Use the existing protected-image component for native credentialed fetch/blob delivery, with avatar-appropriate null/error/denied fallback and preserved row geometry. Keep Main profile navigation, account/Verse request scoping and no-store behavior. Do not substitute native persona media into this Main creator card, or use the card for native comment authors. No new endpoint or mutation is introduced.

[Read-only receipt](server/evidence/preview-avatar-media.json): Verse303's deployed preview returns owner28's raw stored Main image. Its local canonical projection reaches the same approved gateway object: 200, JPEG 60,474 bytes, fully decoded 736×736 RGB. Verse219/228's creator50 genuinely has no configured Main picture. Invite-only Verse218 denies anonymous preview (404, no author/stats). These are baseline observations plus local projection, not a deployed candidate or phone render. Independent review, client integration, owner deployment, installed evidence and acceptance remain open.

## C-8.1 — Attachment byte, count and transport target (B4-S09)

**Target decided; implementation and release dependencies pending.** The [machine-readable contract](server/attachment-contract.json) and [layer inventory](server/attachment-limits.md) define decimal **50 MB = 50,000,000 bytes per file, inclusive**. Reject 50,000,001 bytes before expensive preview/upload work. This is not a claim that current production accepts the larger file.

| Composer | Preserved count | Current per-file maximum | Target aggregate selected-file bytes |
| --- | ---: | ---: | ---: |
| Main DMs / ordinary Look Into Verse DMs | 3 | 12,582,912 | 150,000,000 |
| Look Into Channel Hub | 1 | 10,485,760 | 50,000,000 |

Preserve current MIME allowlists: DMs accept `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`, `video/webm`, `video/quicktime`; Channel Hub accepts `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`, `text/plain`. Channel Hub does not currently support video. This contract does not add attachment capability to work-comment adapters that lack it. HEIC refusal and existing MIME/signature validation remain. Keep original user-facing filenames on previews/descriptors; storage keys are not display names. The existing optional provider GIF remains separate from selected-file counts and budget, with its 12,582,912-byte server fetch cap and admission rules unchanged.

Target HTTP transport: **one file per upload request**, one in-flight upload per composer, maximum total multipart body **51,048,576 bytes** (file plus 1,048,576 bytes for all multipart/fields). Enforce whole-request bytes, including streamed requests without `Content-Length`, in addition to file size/count. The target upload-specific client timeout is **240,000 ms**. Preserve ordinary API timeouts, operation identity, exact targets/payloads and uncertain-outcome status checks. Upload all selected files to verified stages, then create **one** canonical message; do not turn multiselect into separate message sends.

**No new stage route, signing endpoint or payload is published in C-8.1.** Current DMs still POST multipart to `/rora/main/messages/send` and `/rora/main/messages/look-into/send`. Channel Hub already stages one multipart `attachment` at `/verses/:id/channel-hub/attachments/stage` using its version/actionKey/room/channel/ordinal-zero request and verified receipt, then commits separately. C-8.2 will specify implemented transport changes. A read-signed media URL is not an upload grant. Do not invent client upload endpoints or storage access.

Existing route callers still have independent limits: legacy shared byte preparation/image-worker input/output at 12 MiB, Channel Hub inspection/receipt and two live database size constraints plus allocator at 10 MiB, worker read/inline-video defaults at 12 MiB. C-8.1a below adds an internal message-only processing path; existing routes do not call it yet. Both configured private storage buckets have a 52,428,800-byte per-object maximum, already above target; global Storage/proxy and Cloudflare zone limits remain unverified. Worker default statements are source/configuration inferences, not running-process reads. Provider acceptance and complete larger-file delivery remain unverified. Preserve pixel/frame/time/memory limits, authorization, admission and truthful held/failure behavior.

The only runtime correction in B4-S09 removes duplicate parser headroom: locked Multer 2.3 already adds the byte needed for an inclusive boundary. `uploadChat` now receives `CHAT_ATTACHMENT_LIMITS.fileSize` directly; the intended current maximum remains 12,582,912, and 12,582,913 is rejected at the parser. Existing MIME/count/routes/error contracts are unchanged. This applies to shared parser consumers without widening unrelated resource/avatar/post limits. [51 focused tests](server/attachment-limits.md#focused-verification-and-retained-history) pass; synthetic 50 MB fixtures establish current rejection, not acceptance.

**Android adoption:** prepare exact constants, selection validation, compact image/video previews and truthful document names, including the separate Channel Hub reliable-send validator. Preserve counts, selected files when the picker is cancelled, object-URL cleanup and durable pending work. Wait for C-8.2 before changing DM staging, and for matching backend/schema/configuration receipts before delivering larger uploads. Keep implementation, review, deployed and installed ledger columns separate. Actual 50 MB local preview/multiselect memory behavior on both phones remains open. No schema/environment/deployment changed in this unit.

## C-8.1a — Message attachment processing foundation (B4-S10)

**Internal backend contract, implemented and locally verified; no HTTP route or deployed 50 MB entitlement.** [Implementation and limits](server/message-attachment-bytes.md). `prepareMessageAttachmentBytes(file, {surface})` admits at most **50,000,000 actual Buffer bytes**, inclusive, only for server-selected `surface:'chat'` or `'channelHub'`. It uses the existing surface MIME table. Chat still rejects documents/audio; Hub still rejects video. Untrusted `file.size`, `profile` and `maxBytes` fields cannot widen a limit. `prepareUploadBytes(file)` and existing callers retain 12,582,912 bytes.

Images undergo the same complete disposable-process decode/re-encode, EXIF removal, orientation, color/alpha handling and supported animation preservation. Input and normalized output both obey the selected byte cap. Existing work limits remain: 8,192 pixels per axis, 33,554,432 pixels across frames, 100 frames, 8-second decoder timeout, 12-second parent kill timer and 128 MiB V8 heap setting. APNG remains refused. These are separate work constraints, not a promise that every file below 50 MB is processable.

Across active and queued image inputs, admission retains the former **62,914,560-byte** total budget, with one active decoder and at most four waiting. A second large file can receive existing `503 image_processing_busy` before another decoder is spawned. A timeout/output refusal holds its slot until the child closes, preventing overlap. This is a decoder-input budget, not a cap on HTTP body buffers, native allocations, whole-service RSS or phone memory.

`stageMessageAttachmentUpload({surface, ...args}, client)` uses the existing private-bucket check, reserve/store/finish RPCs, exact prepared-byte hash, non-overwriting storage, typed failures and same-key recovery. It returns the existing internal `{bucket,objectKey,mediaId,stageId,sha256,mime,bytes,mediaClass}` result. It creates no message and confers no recipient/Verse access. The future authenticated route must select the surface, actor, bucket, folder and authority from trusted context and enforce its own target/count/body/rate limits. Never copy those fields from multipart metadata. Existing `stageMediaUpload` stays on the legacy byte profile.

The valid local PNG proof admits exactly 50,000,000 bytes, re-encodes to 18,910,244 bytes, preserves all 6,291,456 RGB pixels and binds those exact normalized bytes to an injected private stage. Structural MP4/PDF fixtures establish byte/validation boundaries, not playable-video or rendered-document proof. No production upload or social send was performed. Focused local tests: 65/65 PASS.

**Android adoption:** retain C-8.1 target constants and current route limits. There is still no C-8.2 route to call; do not enable 50 MB sending or infer a signed upload endpoint from this internal helper. Keep B4-08.5/.6 partial; B4-08.7/.8 have local byte/queue/recovery evidence, and B4-08.10 has valid local-image evidence. Deployment, native memory/playback and installed acceptance remain open. **iMac review:** review the exact source for surface/type isolation, unchanged legacy callers, byte admission, child shutdown, stage recovery and legal bindings.

C-8.2a below now supplies Main staging/commit; ordinary Look Into and Hub integration remain pending. C-10.x (full collection ordering), C-11.x (discovery), C-13.x (banner projection) and C-15.x (report persistence) are not yet published. Unlisted Verse219/228 and discarded222 are concrete discovery-policy inputs; exposing currently unlisted catalog metadata needs the B4-11 promise audit before a decision.

## C-8.1b — bounded multipart requests and handler lifetime (B4-S11)

Implemented locally; not deployed. [Report](server/upload-transport.md) and [machine-readable limits](server/attachment-contract.json). No new 50 MB HTTP stage/commit endpoint is published; C-8.2 remains pending.

The existing POST `/rora/main/messages/send` and `/rora/main/messages/look-into/send` retain three files at 12,582,912 bytes each; total multipart body is now capped at **38,797,312 bytes**. Existing POST `/verses/:id/channel-hub/attachments/stage` retains one file at 10,485,760 bytes; total body is capped at **11,534,336 bytes**. Exact maxima are accepted. Content-Length and actual streamed bytes, including preamble/epilogue, are checked before handler dispatch. Existing MIME/field/name/operation contracts remain.

All three share **one active multipart request per authenticated account, two per server process**, no waiting queue, and a 240,000-ms request-body timeout. The slot covers handler completion even after client disconnect. JSON requests bypass this multipart admission gate; multipart text-only requests share it. Existing rate limits and authority checks remain. This is not a cluster quota, RSS bound or server cancellation of a dispatched operation.

New typed errors: HTTP 400 `file_too_large` with `reason:request_body_too_large`; HTTP 503 `media_upload_transient` with `reason:upload_capacity` or `reason:upload_request_timeout` and `Retry-After:3`. These pre-handler answers do not certify an earlier attempt uncommitted. Preserve original identity/payload and status-first recovery; do not turn a local abort into server cancellation.

The internal `messageUploadTransport.stage(surface)` parser is ready for server-selected `chat`/`channelHub`: one `attachment` file, **50,000,000** inclusive bytes, **51,048,576** total body, at most five flat fields, existing surface MIME sets. It grants no target/storage authority. The route owner must connect authentication, rate controls, canonical target/action checks, byte preparation and a handler wrapped with `messageUploadTransport.run(handler)`. Keep only synchronous validation/context middleware between parser and wrapped handler. No current route calls this larger parser; Android must keep current limits until C-8.2 and release receipts exist.

Ledger: B4-08.5/.6 partial; .7/.8 advance request/admission bounds only; .10 isolated HTTP evidence, not native decode/preview/delivery.

## C-8.2a — Main conversation stages and one-message commit (B4-S12)

**Implemented and locally verified, not deployed. Main conversations only.** This supersedes the earlier C-8.1a/b statement that no larger-file route exists in source; those sections describe their own publication boundary. [Report](server/main-message-attachments.md), [machine contract](server/attachment-contract.json). Ordinary Verse Look Into and Channel Hub must not use these Main routes. Keep existing file caps/transport active until the matching backend and operator dependency receipts are verified. The old `/messages/send` schema drops this new field. The new `/messages/send-staged` route prevents that compatibility hazard: an old backend returns 404. Never fall back to the legacy send route on 404/503.

Persist the authenticated account binding, exact Main thread ID, one `main_message` operation UUID, original file descriptors and ordered attachment slots before the first upload. A descriptor `source` has exactly:

| Field | Meaning |
|---|---|
| `name` | Original user-facing filename; 1–255 UTF-16 code units, nonblank, no `/`, `\` or ASCII control characters. Preserve Unicode; never use a storage UUID as the label. |
| `type` | Existing chat MIME allowlist; canonicalized by the server (`image/jpg` becomes `image/jpeg`). No new document/audio/HEIC entitlement. |
| `size` | Integer **original** file byte count, 1–50,000,000 inclusive. |
| `sha256` | Lowercase 64-hex SHA-256 of those original local bytes. Calculate once and retain with the draft/operation; image normalization does not change this original descriptor. |

| Method and route, relative to `/rora/main` | Request and result |
|---|---|
| POST `/messages/threads/:threadId/uploads/:operationId/:slot` | Multipart with exactly one `attachment` file and a `source` field containing the descriptor as JSON. Slot is 0, 1 or 2. HTTP 201 `{state:"stored", attachment:{slot,source}, expiresAt}` after actual stored bytes are recorded. No message, recipient effect, storage path or public media entitlement is created. |
| POST `/messages/threads/:threadId/uploads/:operationId/:slot/status` | **Safe read**, JSON `{source}`; POST keeps filenames out of query strings. HTTP 200 `state:"absent"`, `"reserved"`, `"stored"` or `"published"`. Stored includes the same `attachment` and `expiresAt`; published includes `reconciliationRequired:true`. This endpoint never writes/finishes a stage or retries a message. `Cache-Control:no-store`. |
| POST `/messages/send-staged` | JSON with existing `threadId`, optional `text`, `replyToMessageId` and provider `gif`, plus `stagedAttachments:[{slot,source},…]`. Require `Idempotency-Key` equal to the staging operation UUID. One to three unique slots; list order is send order, and gaps are allowed. No multipart files in this commit. All stages resolve before **one** existing held Main message insert. Existing 201 message/admission response. |
| GET `/actions/main_message/:operationId` | Existing authoritative message-result lookup after any uncertain commit. Its request/response contract is unchanged. |
| POST `/actions/main_message/:operationId/cancel` | Existing explicit operation cancellation, with its existing committed-versus-cancelled semantics; not implied by picker cancellation, local abort or sheet dismissal. |

Each stage is bound to the current account, exact Main thread, operation UUID and slot, plus original source descriptor and server-prepared bytes. Upload and status check current thread membership, DM blocking, account lifecycle, existing operation receipt and cancellation. Upload repeats authority after body parsing. The commit repeats existing send authority/receipt/cancellation/reply checks and resolves only private `stored`, unexpired stages. A committed operation receipt wins before stage lookup; no re-upload or extra message is needed for that known result. The original ordered JSON payload remains part of the existing keyed operation fingerprint: editing text, target, order or descriptors after dispatch conflicts, so retain the exact journal entry.

Limits: **50,000,000 bytes per selected file, at most three, 150,000,000 original bytes across selected files**. Upload them individually and sequentially; do not concatenate files or create one message per file. Each request is bounded to 51,048,576 total bytes and uses C-8.1b's shared capacity/timeout. Processing limits from C-8.1a still apply. Stored/normalized size and digest come from the registry, not the client. The optional provider GIF stays on its separate existing import/admission limit.

Status rules: `absent` means no matching stage was observed; `reserved` can include a completed object whose finish response was lost. Neither is a message outcome. Reconcile the operation first whenever a commit might have been dispatched. A file upload can then be retried only with the same identity and original bytes. `published` requires operation reconciliation. A known receipt produces HTTP 409 `{code:"operation_already_committed",committed:true}` on stage/status; use the existing action lookup for the message. Cancelled operations return existing `operation_cancelled`.

Errors: source/coordinates invalid → 400 `invalid_attachment_source`/`invalid_attachment_identity`; actual bytes/hash/MIME mismatch → existing 400 `invalid_media_bytes`; changed source under a reserved slot → 409 `media_upload_key_conflict`; expired/cleanup stage → 410 `media_upload_expired`; current target/account denial → 403; transient reads/processing/storage → existing 503 typed media errors with bounded retry. An absent/reserved/published stage at commit yields 503 `media_upload_transient`, reason `attachment_status_required`. Preserve the journal and existing status-first handling; these responses never cancel an earlier unknown commit. No automatic new operation ID or changed payload replay.

The registry retains its existing 24-hour unpublished expiry and cleanup. These endpoints do not extend expiry, publish bytes independently or delete local previews/drafts. Independent review, ordinary Look Into/Hub work, worker/storage/operator dependencies and matching native delivery evidence remain open. Ledger: B4-08.5/.6 stay partial; .7/.8/.10 gain only Main local stage/commit/recovery evidence (93 focused checks), not deployed or installed acceptance.


## C-8.2b — ordinary Look Into file stages only (B4-S13)

**Implemented and locally verified; not deployed. Native DM file stages only, with no staged message commit/status contract yet.** [Report](server/look-into-staging.md), [machine contract](server/attachment-contract.json). Main C-8.2a remains Main-only. Keep current client file caps and transport until native commit/recovery and release dependencies are available. A stage receipt must never be submitted to legacy `/messages/look-into/send` or to a Main send/action endpoint.

All paths below are relative to `/rora/main`. `verseKey` is the existing lowercase template key; `threadId` is the native DM UUID; `uploadId` is a client-generated UUID for a retained batch of local files; `slot` is 0, 1 or 2. The query parameter `verseId` is mandatory for self Verses (`aesthetic_club`), a positive safe integer. For predefined keys it is optional, but if present must equal the resolved persona's actual Verse. A template key or display name never identifies a self Verse.

| Route | Request and result |
| --- | --- |
| POST `/messages/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot?verseId=:verseId` | Multipart: one `attachment` file and JSON-string `source:{name,type,size,sha256}`, with the same validated source fields as C-8.2a. 201 `{state:"stored",attachment:{slot,source},expiresAt}`. Original filename preserved; no storage URL or message returned. |
| POST `/messages/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot/status?verseId=:verseId` | JSON `{source}`; safe read. 200 state `absent`, `reserved`, `stored` or `published`. Only `stored` includes the receipt/expiry; `published` includes `reconciliationRequired:true`. `Cache-Control:no-store`; no finish/publish/message write. |

Each request checks account visibility, the actual native persona owner/type and exact thread membership/type, plus current block permissions. Self-Verse lifecycle must be active. Upload repeats authority after body parsing. Private stage identity binds account, actual Verse, persona, native thread, upload batch and slot. The original descriptor and normalized bytes/media class are immutable under that key. The batch UUID is not a Main `main_message` operation, cancellation token or proof of message submission. Changing targets must not transfer a stage or silently rewrite dispatched work.

Limits reuse C-8.1a/b: inclusive 50,000,000 original bytes per file, one file per request, 51,048,576 total request bytes, shared one-active-per-account/two-per-process upload capacity, no queue and 240-second body timeout. Three selected files/150,000,000 original bytes remain the intended message limit, **not a claim that this unit commits them**. Existing native legacy send remains 12,582,912 bytes per file, at most three; Hub remains 10,485,760 bytes/count one. MIME entitlements and all processing limits remain unchanged. Upload sequentially; preserve original source descriptors/local files for exact retry.

Recovery rules are file-only: a lost upload response first permits a safe stage read. `reserved` may mean stored bytes with an unconfirmed finish; `stored` confirms the file stage. A subsequent file retry uses the same target/batch/slot, original name/type/digest/bytes. The existing 24-hour unpublished expiry and cleanup still apply. No stage state establishes whether a message committed; `absent`, expired or a local close is never permission to forget an uncertain message. Native staged message commit/status must be supplied before client adoption. No automatic fallback or new message operation identity.

Authority errors: 401 unauthenticated; 400 malformed coordinates/source or missing self `verseId`; 403 `no_subaccount`, `attachment_target_unavailable`, `media_owner_unavailable`, `blocked_user` or `block_check_unavailable`. The last means permission could not be established, not a definitive assertion that a block exists. Bytes/type/count/whole-body errors retain existing 400 media codes; changed stage source gives 409 `media_upload_key_conflict`; expired/cleanup gives 410 `media_upload_expired`; stage/processing/storage uncertainty gives the existing 503 typed media errors. These file responses neither cancel nor reconcile any older unknown message.

Connected legacy correction: Look Into send now queries canonical `dm_members.subaccount_id` and refuses unreadable/incomplete member or owner/block results. It examines every returned peer with exact-count completeness, bounded to 1,000 others and owner batches of 100. Exceeding/completeness failure yields `block_check_unavailable`; a real bidirectional block yields `blocked_user`; restrictions remain separate. No message behavior, count/type entitlement or recipient effects were otherwise changed.

Ledger: B4-08.5/.6 stay partial; B4-08.7/.8/.10 gain only native file-stage/access/read/retry evidence. Native message commit/recovery, Hub, independent review, deployment dependencies and installed acceptance remain open. No production capability should be inferred from source publication.

## C-10.1 — Full Joined/Owned ordering and favourite timestamps (B4-S15)

After deploying this source, `GET /rora/main/verses/joined-list` (`joined`), `/rora/main/verses/hub` (`joined`, `subaccounts`), `/rora/main/verses/joined` (`subaccounts`), and `GET /verses/mine?scope=owned|all` (`owned`, `joined`) order the **complete collection**, before a caller slices it. Existing collection response keys remain. Joined: exact default Verse once, remaining favourites, remaining alphabetical. Owned: favourites, remaining alphabetical; no default priority. Pin/activity/last-used do not outrank these buckets. Owned rows remain excluded from the hub's Joined collection as before.

Rows expose `isFavourite` and `favouritedAt` (ISO timestamp or null) on `joined-list`, hub and mine; `isDefault` is exact-ID based when `defaultVerseId` exists. The legacy `/verses/joined` response keeps its snake-case flags and carries chronology through `settingsContext`. Name order is `Intl.Collator('en', {sensitivity:'base', numeric:false})`, then numeric Verse ID, then canonical preference token. Within favourites, known dates are earliest first; unknown legacy dates form a trailing alphabetical/ID group. No historical dates are invented from array position, join time or created time.

`POST /rora/main/verses/favourite` retains `{verseType, verseId?, favourited?:boolean}` and its existing ownership/membership, rate and error checks. Send an explicit boolean for idempotent intent. The operator's proposed function replacement adds `favouriteVerseTimestamps` to the existing response and persisted `settings.verses`. Tokens: `verse:<id>` when a numeric Verse ID is supplied (including predefined IDs); `predefined:<key>` for legacy predefined key-only calls. A numeric preference takes precedence if both forms exist for one predefined Verse. New favourite stores database time; repeated true preserves it; false removes it; refavourite creates a new date. Legacy favourites retain null until genuinely unfavourited/refavourited. Ordinary settings PATCH cannot write this service-owned field. `favouriteVerseOrder` remains for compatibility but is **not** the Batch 4 ordering authority.

**Production dependency:** `backend-logic/scripts/batch4VerseFavouriteProposal.mjs` exports `batch4FavouriteSql`, applied only in disposable PostgreSQL so far. It belongs in the single combined release proposal. Current production has no timestamp writer; do not claim live chronology or fabricate a timestamp client-side. Client optimistic state must reconcile with the server and preserve list selection/position by canonical ID.

## C-11.1 — Complete eligible Verse catalog, sections and continuation (B4-S15)

**B4-S18 update — owner decision 2026-10-17:** the link-only promise is dropped for catalog listing. All visibility modes, including unlisted, are included. This does not grant content access, membership, member-list access or permission to self-join. Deleted/discarded/archived/provisioning/failed records, unclaimed outreach drafts and successfully read containment exclusions remain outside the catalog; no deleted records are restored.

Use authenticated `GET /verses/discover`. Query parameters: `q` (up to 64 characters), `template_key` (exact), `recipe_key` (exact persisted recipe key), `section=public|invite_only|first_generation`, `limit` (1–500, default 30), `offset` (nonnegative safe integer, default 0). Filters combine with AND over the full eligible collection before sorting, totals and pagination. Search covers name/slug and already-listed public/invite-only tagline; newly exposed unlisted/private metadata does not leak through tagline search. No membership/join exclusion exists.

Response retains `verses`, `query`, `template_key`, `traceId`, `recipe_key`, `section`, `catalogVersion:1`, `total`, `offset`, `limit`, `nextOffset`; `inclusion_rule` is now `active_all_visibility_modes; excludes_drafts_and_contained`. Fetch until `nextOffset === null`; changing a filter starts at zero. Sorting uses C-10.1 across the full filtered collection. Pages are live, not a frozen snapshot; deduplicate by `verse_id` and restart on deliberate refresh.

Rows retain numeric `verse_id`, distinct `slug`, name, template, stored `visibility`, `recipe_key` and `catalog_generation`. Add:

| Field | Meaning |
| --- | --- |
| `catalog_section` | `public` for public and link-readable unlisted recipe entries; `invite_only` for first-generation entries and other non-public/non-unlisted modes. This is the shelf classification, not content authority. |
| `join_mode` | `public`, `link`, or `invite_only`. First generation is always `invite_only`, even before the owner applies the data update. Unlisted recipe entries stay `link`; generic Main join continues to refuse them, and existing authorized link/preview/entry flow is unchanged. Unknown visibility modes fail closed to invite-only treatment. |

**Client consumption:** use `catalog_section` for the Public/Invite-only shelves; recipe shelves include all access modes. First-generation entries also appear in **First generation verses** and must not show a self-Join button. Existing members retain Enter. `visibility` is not rewritten to imply that unlisted content became public. Keep native preview/entry authority, invite acceptance and safe error handling.

New unlisted/private catalog exposure is limited to identifying/presentation metadata (ID, slug, name, recipe/template/generation/access section, hero/banner descriptors). `tagline` and `description` are null; `showcase` retains only `heroImageUrl`, `browseAnimationUrl`, `heroImagePosition`; member/content/view/activity metrics are null. The media gateway retains its authorization. Existing public/invite-only response fields stay compatible. First-generation metrics are null even while their stored visibility awaits migration. Catalog presence never authorizes private work or member-list reads. **B4-S18-R2:** formerly unlisted **139** keeps exactly this catalog-only presentation and the tagline-search exclusion by identity, before and after the operator's unlisted → invite_only admission change; response shape is unchanged.

Generation uses the **13 audited immutable IDs**, not missing metadata or a display name: **1, 2, 3, 4, 11, 12, 13, 14, 137, 138, 139, 140, 145**. Recipe registry identity supersedes the mapping, with manifest fallback. ID-based generation survives a rename; the audited slugs remain strict data-migration preconditions. Unknown generation still appears in its access shelf. Show ID/slug for duplicate names and never route by display name.

Read-only candidate-model evidence now returns **63 active entries**, `nextOffset:null`: 13 first-generation and 50 recipe entries; Public shelf 14, Invite-only shelf 49. The prior 57-entry discrepancy is resolved by inclusion of **139, 153, 219, 228, 231, 234**. Both Quiet Machines fixtures 219/228 appear as distinct Reader entries. At capture, stored visibility remained 14 public / 43 invite-only / 6 unlisted. The proposal changes six first-generation rows, producing 9 public / 49 invite-only / 5 unlisted; shelf totals stay 14/49. Inventory remains 84 persisted records, with 21 inactive records excluded.

**First-generation admission:** source guards Main join (ID or predefined key), direct entry, starter onboarding and cockpit reactivation before creating/reactivating an identity. Outsiders/departed members receive `403` / `VERSE_INVITE_ONLY`; no automatic onboarding join is made. Existing owners/active memberships retain access. Predefined entries also recognize active, non-purged, correctly scoped legacy personas, including the `aesthetic` alias. Preview and slug resolution preserve those members' access. Validated invite acceptance remains unchanged. Main post access preserves the same legacy-persona authority while retaining post-tier, author-privacy and containment restrictions.

**Owner-applied data/preservation dependency:** `batch4FirstGenerationProposal.mjs` exports `buildBatch4FirstGenerationSql(currentMediaDefinition)`. The exact reviewed output is [the combined SQL proposal](server/evidence/catalog-owner-policy-proposal.sql). It verifies the captured media function digest and replaces only four Verse-audience predicates to preserve active predefined personas without manufacturing memberships, then verifies all 13 identities and changes only **1/2/3/4/13/139** to invite-only. Only 13/139 also change `builder_config.privacy`. Existing member/persona rows, other configuration and content are unchanged. Apply atomically **after the matching backend preservation logic is live**; never apply the data-only export alone. The runtime/media prerequisite is necessary because three eligible Aesthetics users have legacy personas without membership rows. No production migration was applied. See the release draft for preflight, triggers, verification and rollback.

Invalid section/offset returns 400. Failed Verse, persisted-draft, recipe or requested public-metric reads return 500. **Inherited exception:** containment-store query errors log and return an empty exclusion set, so discovery continues without containment exclusions. Successful reads use canonical string IDs before filtering/totals/pages (S17 correction). Persisted drafts are checked with creation disabled and fail closed. This source does not claim outage-safe containment.

## C-13.1 — Overview carousel media projection (B4-S15)

`GET /rora/main/overview/poll` retains `membershipPayloads`, keyed by exact numeric Verse ID. Each payload adds `identity.carouselBackground: {kind:'banner'|'hero'|'black', src:string|null}`. It selects configured `browseAnimationUrl` (including GIF) first, that Verse's own hero second, null/black third. It never falls back to the Main profile banner or another Verse's template art. Existing identity hero fields remain compatible.

Membership queries now carry canonical surface authority/builder surface and use the already projected `heroUi` for banners. Canonical configuration outranks frozen builder_config. Whole responses retain `projectMediaDeep`; protected fetch must use the established media loader/session. The descriptor preserves the original GIF reference without thumbnail substitution or server transcoding. Clients must bind/cache by account + Verse ID, clear stale payloads on changes, respect reduced motion (use own hero or black when animation cannot be paused), and distinguish configured-but-failed media from absent configuration. `kind` denotes configuration precedence, not a successful network decode.

Read-only inventory found one configured active catalog GIF: Verse145/Spiders, external pinimg. The stored asset returned 200 image/gif, 1,493,162 bytes, 500×210, 58 frames; first frame decoded. This proves source bytes, not the installed carousel. Other Verses without configured banner remain a genuine absence, not a fabricated delivery failure.

## C-9.1 — Showcase work preview and Caser legacy media (B4-S15)

Use the existing authorized `GET /verses/:verseId/showcase/works/:workId` projection and `work.image`, not a packet ID or a fabricated Resource Core URL. Caser is Verse195, work1943 (`Makimaa`), a post-backed Showcase work with public work tier, legacy stored PNG and no `coverResourceId`. The native `legacy_public` image now passes through `projectMediaUrl`, exactly preserving the owned object coordinate. Resource descriptors and unavailable/legacy-protected states keep their existing semantics. Content admission still precedes projection; the gateway still applies object authorization.

Current read-only authority admits account28 to object `a784a959-ed74-4883-b82c-4573a6c9786f`; it denies anonymous/account30. Therefore no anonymous bytes were fetched and no account30 access is promised. Android/iMac must render the compact preview through the protected loader and verify account28's authorized image after deployment; no server-side session was manufactured. This correction changes a descriptor, not work ownership or publicity.

## C-15.1 — Report Post identity, persistence and receipt (B4-S15)

Authenticated `POST /rora/main/moderation/report`, existing 10 attempts / 300 seconds per account. Payload: `{subject_type:'post', subject_id:'<rora_posts.id>', origin_architecture:'main'|'verse', verse_type?:string|null, reason_code, details?:string|null, subaccount_id?:number|string|null}`. Reader and Showcase use their post-backed work IDs; curated seed assets use `subject_type:'seed_asset'` with that native ID. Never send composite packet IDs, Verse IDs or comment IDs as post IDs. Comment reporting remains its own `subject_type:'comment'` contract.

The backend now verifies the positive bigint post coordinate and existence, derives origin/Verse type from that persisted post, refuses self-reporting even without prior moderation state, and never returns target content. Supplied reporter persona is retained only if active, owned by the reporter and scoped to the target Verse; an older Main caller's author persona is discarded, preserving account attribution. Main clients should omit `subaccount_id` unless they possess the actual reporter persona.

Allowed reason codes remain `illegal_content`, `csam`, `credible_threat`, `doxxing`, `targeted_harassment`, `spam`, `coordinated_abuse`, `self_harm`, `misinformation`, `adult_policy_violation`, `impersonation`, `copyright`, `other`; details max 2,000 characters. Existing UI requires an explanation for Other. A successful persisted report returns 201 `{reportId,status,autoActioned}`. If a later automation dependency fails, it still returns the real receipt with `reviewAutomationPending:true`, logs the failure, and leaves the durable open report in the moderation queue. This means received for review, never automatic removal or resolution.

400: invalid target/reason/self-report; 404: absent target; 503: target read unavailable; 409: this account already reported this exact subject; 429: rate limit; 500: persistence/unexpected failure. A lost response remains uncertain; never show success without 201 or confirmed duplicate 409. The ordinary duplicate read is preserved. Production race-proof duplicate handling additionally depends on the proposed unique index in `batch4ReportDuplicateProposal.mjs`; no duplicate deletion is proposed. Once installed, a confirmed unique-conflict maps to 409.

Persistence is `content_reports`, the same table read by privileged `/reports` with `handle_reports` permission. Isolated HTTP→validation→service→repository→admin-list fixtures pass; three pre-change failures are retained. Production read-only evidence found one existing user-profile report and no post reports; none were created by this work. This is not a reproduction of the original phone entry-control failure: Android still verifies action wiring/modal dismissal, all recipe entry paths and truthful client feedback.

## C-8.2c — ordinary Look Into staged message commit and recovery (B4-S16)

Consumable candidate source, **requires the native schema proposal and matching backend/capacity release receipt before activation**. Extends C-8.2b; does not change legacy multipart send, Main operations, Hub actions or work discussion permissions.

Base `/rora/main`. The C-8.2b `uploadId` becomes the **same UUID** as `operationId` below. Persist it with the immutable original request, source filenames/types/sizes/hashes and staged slots before dispatch. Slots remain distinct 0..2, in attachment display order; 1..3 selected files, each at most 50,000,000 bytes. Optional provider GIF remains separate, with its existing 12,582,912-byte import cap.

- `POST /messages/look-into/operations/:operationId/send`, JSON: `{verseKey, verseId, threadId, text?, replyToMessageId?, gif?, stagedAttachments:[{slot,source}]}`. Same source descriptor as C-8.2a/b. Native thread/reply IDs are UUIDs; self-Verse `aesthetic_club` requires exact numeric `verseId`. Unknown properties rejected. Authentication plus existing `msg` rate limit 30/minute. The existing JSON body envelope is 2 MiB; actual schema bounds are substantially smaller.
- `POST /messages/look-into/operations/:operationId/status`, **same exact saved JSON body**. Safe SELECT-only handler, `Cache-Control: no-store`, existing status rate pattern 120/minute. POST prevents filenames/text entering URLs. Does not stage, publish, finish, moderate, mark read or send anything.
- Committed send: `{success:true, operation:{state:"committed", operationId, resultId, createdAt, refreshThread:true}, replayed:boolean}`. Status returns the inner operation object directly. `resultId` is the canonical native message UUID. Refresh the existing authorized thread reader for the current projection/held state; this receipt contains no message body/media URLs and makes no delivery/visibility claim. Deleted or removed results remain committed and **must never be recreated**.
- No observed receipt: status returns `{state:"absent",operationId,reconciliationRequired:true}`. This is not cancellation or permission to discard an uncertain journal. After bounded status and stage checks, an explicit retry may submit **only the same operation and exact saved body** to this idempotent route. If a stage has expired or authority is lost, retain unresolved evidence; no new-ID fallback. Closing UI is not server cancellation. This contract adds no cancel endpoint.
- Changed text, reply, GIF, target, source metadata, digest, slot/order conflicts: 409 `idempotency_conflict`. Original key IDs are used to verify old receipts after key rotation. Missing/corrupt receipt schema/key evidence fails closed (503), never `absent`. 410 `operation_expired` requires retained local evidence, not resend. Current authorization denial stays 403. A known SQL rejection rolls back; transport failure after dispatch returns `outcome_unknown` and requires safe status. Never use Main action status/cancel or legacy `/messages/look-into/send` for this journal; never fallback on 404/503.

API checks receipt before stage/GIF work, then rechecks authority after preparation. The proposed service-only `commit_staged_verse_dm_v1` transaction serializes account/operation, repeats active account/seat/membership/Verse/thread/block/reply checks, locks and verifies all stages, inserts one message through existing encryption/hold/reference hooks, asserts the hold and stage publication, and inserts the receipt. Missing hold/finalizer or a late receipt failure rolls back all writes. No thread preview, recipient badge/activity or notification is emitted by this handler; existing admission release owns those effects. Moderation and worker nudges happen only after a receipt exists.

`verse_dm_operation_receipts` has no message/thread/seat FK. Full keyed receipt/target/result retained 30 days; the existing retention worker then clears those details while retaining only actor/operation/time tombstone until account purge. A message deletion, stage cleanup or receipt compaction cannot authorize replay. The account-deletion manifest and actor FK purge both forms. Proposal: `backend-logic/scripts/batch4NativeMessageProposal.mjs`. Production remains unchanged.

**B4-S19 release dependency correction:** apply the guarded no-table compactor prelude, deploy the reviewed compatibility backend B and drain all raw-old API/lifecycle workers, then apply the native table/real-compactor transaction before the full candidate. B explicitly classifies the actor FK and retains bounded compaction; raw79b56524 does neither and is not an eligible post-schema rollback target. The real purge guard is unchanged. All receipts/tombstones remain until lawful account purge; clients retain their journals on B's404 and never use a legacy-send fallback. Exact source patch/trees, phase guards, verification and rollback are in the [single release draft](server/release-proposal-draft.md#lifecycle-transition-and-rollback-source-b--b4-s16-r1-correction). No public route/payload or 50 MB activation gate changed.

## C-8.2d — Channel Hub 50 MB source limits (B4-S16)

The existing `POST /verses/:id/channel-hub/attachments/stage` keeps its version-1 payload, `actionKey`, exact room/channel/Verse identity, `ordinal:0`, receipt and reliable send/status semantics. **One file remains the count limit**. No video capability is added. JPEG/PNG/WebP/GIF/PDF/plain-text allowlist, extension/signature validation, private storage, original display filename, stored-byte digest verification, admission and expiry rules remain.

Candidate route now uses the message-only one-file parser: inclusive 50,000,000 bytes/file, 51,048,576 whole multipart body bytes, 240,000 ms body deadline, one active upload/account and two/process across the shared upload transport. Inspection, safe byte preparation and receipt validation use the same decimal threshold. Schema proposal `backend-logic/scripts/batch4HubLimitProposal.mjs` raises the **two named size constraints and existing allocator guard together**; existing grants, RLS, ordinal, authority and replay checks are preserved. Apply only in the reviewed combined release. Do not raise the client limit against the old schema.

All section8 configuration/schema prerequisites are collected in [the draft release proposal](server/release-proposal-draft.md). Local byte/HTTP/transaction proofs are not deployed throughput, provider acceptance or physical-phone preview evidence.

## C-8.3 — 50 MB activation (B4-08.5-ACT)

Fix round on R `2ccb0ec0`. **No server route, payload or schema change.** The C-8.1 to C-8.2d limits are already live in production (#235):
- 50,000,000 bytes per file, inclusive;
- Main and ordinary Look Into: 3 files and 150,000,000 selected bytes;
- Hub: 1 file;
- one file per multipart request, a 51,048,576-byte whole body and a 240,000 ms deadline;
- Hub CHECK constraints and allocator at 50,000,000.

**Android:** set `MESSAGE_ATTACHMENT_RELEASE = { enabled: true, receipt: 'C-8.3/<server-source commit>' }`, using the exact server-source commit published for this round, with `MESSAGE_ATTACHMENT_BYTES = 50_000_000` and `MESSAGE_UPLOAD_TIMEOUT_MS = 240_000` unchanged. Keep:
- counts, types and per-surface rules;
- validation before hashing;
- sequential per-file stages;
- journals, and saved status reads after any rollback;
- no Main or legacy send fallback.

**Pre-activation prerequisites (B4-S21-R2).** Every one must be met **before the R that opens the gate is installed**. If any fails, stop activation: keep the current R's closed gate on the phones and do not set the 50 MB worker values.

| # | Prerequisite | Status |
| --- | --- | --- |
| P1 | Cloudflare maximum upload size is at least 51,048,576 bytes. | **Satisfied:** owner receipt 2026-10-17, Free plan, 104,857,600 bytes. |
| P2 | Google Video Intelligence accepts and **fully screens** a clip of **exactly 50,000,000 bytes** sent inline (66,666,813 bytes of JSON), by the worker's own rules: one submission, status `completed`, coverage complete against the probed duration (segment, first and last frame, gaps), and every frame likelihood known. | **Open.** It can be proven only by one real provider call. The owner runs [`provider-acceptance-check.py`](server/fix-round/provider-acceptance-check.py) (`make`, then `check`). It refuses any other size and uses the worker's real `screen()` path. If it fails, keep `RORA_VIDEO_INLINE_MAX_BYTES` at its current value: videos above it upload but stay held for human review. 50 MB **video** delivery is then not supported, and the owner decides. A 413 being held is not success. |
| P3 | The worker has the memory for the chosen concurrency (table below). | **Open.** The owner reads the worker service's memory limit and its 24-hour peak usage, including models; headroom = limit − peak. Pick the largest row that fits and set `RORA_MEDIA_VIDEO_CONCURRENCY` and `RORA_MEDIA_IMAGE_CONCURRENCY` to it. **Stop if headroom is under 1.3 GiB.** |
| P4 | Storage path: a 50,000,000-byte read finishes within the `/storage/v1/` route timeout. | **Open.** Measure at least 13.3 Mbit/s from the worker's network path, or set the Envoy route timeout to 120 s. |
| P5 | Worker values applied after P2–P4: `RORA_SCAN_MAX_INLINE_BYTES=50000000`, `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, plus the row's concurrency values. | **Open.** Owner applies; rollback is removing them. |

**Required headroom = 1.25 × (V × 240 MiB + I × (21P + 64H + 100,000,000 bytes))**, above the worker's normal 24-hour peak. V and I are the video and image slots.
- The video job (240 MiB) is measured with the real worker code.
- The image job is a conservative complete allocation bound for the real renderer. It counts the eight images alive at the `_flatten` peak (pixel planes 20P), their row-pointer arrays (8 × 8 × H), a 5% allocator allowance and the input bytes.
- It uses the dimension bound the API already enforces before storage on every image upload path, including all 50 MB message paths: **H, W ≤ 8,192 px and P ≤ 33,554,432 px** (`imageUploadWorker.mjs`). The stored object is the re-encoded output.
- Details: [derivation](server/fix-round/evidence/capacity-memory-bound.md).

| Video / image slots | Required headroom (P = 33,554,432, H = 8,192; image job 768 MiB) |
| --- | --- |
| 4 / 4 (current defaults) | **5.0 GiB** |
| 2 / 2 | **2.5 GiB** |
| 2 / 1 | **1.6 GiB** |
| 1 / 1 | **1.3 GiB** (minimum) |

**Optional owner lever:** `RORA_RENDITION_MAX_PIXELS=24000000` gives 4.0 / 2.0 / 1.3 / 1.0 GiB. The cost is that images between 24 and 32 MP are then held for review instead of screened.

**Pre-existing, unchanged by this activation:** images that reach the worker without the API decoder keep the worker's pixel-only guard, so their row arrays are unbounded today. Closing that needs a one-line worker axis guard, a separate runtime follow-up. [Capacity proof and checklist](server/fix-round/server-fix-round.md).

## C-4.4 — Members see their Verse's works (owner directive 16)

No rule change. Members read `public`, `followers`, `members` and `verse_only` Verse content; `private` stays owner-only, because Reader drafts and scaffolds use it.

Two Verses' works are hidden by their stored `private` value:
- My Library **303**: works 3449–3452;
- Quiet Machines **228**: works 2932–2934 (owner account 50; account 28 is a member). The owner decided this one should get the same change.

Owner-applied, hardened SQL sets them to `followers` (members only), with rollback. It pins each row's inspected empty state and verifies replays (B4-S21-R1). No client change is needed. [Trace and SQL](server/fix-round/server-fix-round.md#directive-16-reader-works-for-members-303-and-228).
