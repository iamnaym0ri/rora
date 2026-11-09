# Client contract `pexels-as-posts-2026-11-09.2`: Pexels images are posts by @rora

`.2` (iMac #2308): the seed-event like now answers the like route's private-account 403, a block answers the
unavailable 409, and a post made from a seed carries its earlier seed likes in the same transaction (a failed carry
makes nothing and answers 503; the retry makes the post and carries). Every other line of `.1` is unchanged.

Round 2.2.8, owner decision 8 Nov 23:58Z. This answers android's contract request #2303 (points 1-4). Server source:
`server/platform-sweep-228`. Fixtures: `pexels-as-posts-2026-11-09.fixtures.json` (beside this file). They are the real
handler responses from `backend-logic/tests/pexelsAsPosts228.test.mjs`; `traceId` is scrubbed.

## 0. What is true in production (read-only, 9 Nov)

Every eligible Pexels image is **already a post**:
- `seedAssetPromotionService` has promoted each one into a `rora_posts` row by the official @rora account every 5 minutes
  since March.
- The feed (`verse_feed_candidates_v1`) lists posts only. It has never served a `seed:` item since the Phase 7 cutover.

Counts from the audit role, with no row values read:
- 2,849 assets are feed-eligible.
- About 3,188 assets are linked to a post (index estimate).
- The "eligible but not yet a post" index has been scanned 18,911 times and returned 354 rows in total.
- All 56 one-way seed events are older than 1 June 2026.

So there is nothing to backfill, and the feed already shows each image once, as its post. What this round adds:
- the credit on the post;
- no notifications to @rora;
- one-way seed likes carried onto the post (migration 49, owner's sensitive decision);
- every path that still holds a `seed:` id lands on the post.

## 1. Identity: seed asset → post (request point 1)

- **The canonical id is the post id**: the numeric `id` on feed items and `post.id` in Post Focus. Use it for every action.
- **The `seed:<uuid>` mapping:** `curation.seedAssetId` (uuid) and `curation.seedId` (`"seed:<uuid>"`) on the post.
  - One asset has at most one post: `verse_seed_assets.promoted_post_id` is unique.
  - The asset row is locked `FOR UPDATE` while its post is made, so two first uses create one post (proven on PG17).
- **There is no separate "materialize" call.** A client that holds a `seed:<uuid>` calls
  `GET /verses/feed/item?postId=seed:<uuid>&verseType=aesthetics` once. Then it adopts `post.id`.
  - 200: the post it is. It is made on first use if needed; the response is the normal Post Focus body.
  - 404 `{"error":"Curated item not available"}`: the asset cannot be a post (moderation, not eligible).
  - 400 `{"error":"Invalid postId"}`: a malformed seed id.
- **`GET /verses/feed/seed-item?assetId=<uuid>`** now also answers `postId` (top level and `asset.postId`). It is `null`
  while the asset is not a post yet. Reading it never makes a post.
- **A `seed:` id on a post route** (`/verses/posts/seed:…/like`, `/comments`) is a clear `400 Invalid postId`.

## 2. Actions: the ordinary post routes (request point 2)

Use the numeric `postId` everywhere. Nothing is curated-specific.

| Action | Route | Body | Response (fixture) |
|---|---|---|---|
| like **and** unlike (toggle) | `POST /verses/posts/:postId/like` | `{verseType, verseId}` | `{message:"Post liked"\|"Post unliked", payload:{liked, like_count}, counts:{postId, likeCount, commentCount, shareCount, measuredAt}}` (`unlike`, `relike`) |
| comment | `POST /verses/posts/:postId/comments`; edit `PATCH …/comments/:commentId`; delete `DELETE …/comments/:commentId`; read `GET …/comments` | `{verseType, text, parent_comment_id?}` | `{comment, counts}` (`commentCreate`). Text screening, holds and reports are as for any post (`screenTextBeforeWrite("verse_comment")`; held-text contract unchanged) |
| save to a board | `POST /verses/boards/:boardId/items`; remove `DELETE /verses/boards/:boardId/items/:postId` | `{postId}` | `{ok, added, postSaveCount, board}` (`boardSave`) |
| report | `POST /rora/main/moderation/report` | `{subject_type:"post", subject_id:<postId>, origin_architecture:"verse", verse_type:"aesthetics", reason_code, details?, subaccount_id}` | `201 {reportId, status, autoActioned}` (unchanged) |

- **Remove the one-way seed like.** An older build that still sends `POST /verses/feed/seed-event`
  `{eventType:"like", assetId}` gets the post like:
  - the post is made on first use;
  - the like is idempotent and can never become an unlike (`ensure_post_like_v1`);
  - the answer is `{ok, duplicate, postId, payload:{liked:true, like_count}, state:{likedByMe:true, savedByMe, hiddenByMe, dismissedByMe}, counts}`
    (fixture `seedEventLike`).
- **seed-event authority:** the same as `POST /verses/posts/:postId/like`, plus the post's reader rule. Nothing is written
  (no like, no taste signal) when it refuses.
- **seed-event refusals:**
  - `409 {"error":"Curated item not available","code":"seed_asset_unavailable","postId":null}` (fixture
    `seedEventUnavailable`): the item cannot be a post, the post is held or removed, or a block or Verse membership
    denies it. These look the same on purpose.
  - `403 {"error":"Account is private","privacy":{…}}` (fixture `seedEventPrivate`): exactly the like route's answer
    when the author's account is private to this viewer.
  - `503` `seed_post_unavailable` (the post could not be made; nothing was made: try again, fixture `carryRecovered`) or
    `seed_like_unavailable` (try again later).
- **Other seed events** (`view`, `open`, `save`, `hide`, `dismiss`) stay seed taste signals and now answer `postId`. For
  a post, use `/verses/feed/event` as for any post.
- **Notifications:** none to @rora for likes or comments on its posts. Other authors are notified exactly as before.

## 3. `likedByMe` and counts after the carry-over (request point 3)

**The authority:**
- feed `liked_by_me` / `like_count`;
- Post Focus `post.liked_by_me` / `post.like_count`;
- after an action, `counts.likeCount` (and `payload.like_count`, the same value).

All are counted from like rows (`count(DISTINCT user_id)`), never from a stored counter.

**The carry-over** (migration 49, sensitive, owner's decision):
- A person who seed-liked an image gets one like on its post, dated at their first seed like.
- So `liked_by_me` is true and the count includes it (fixture `carriedLikeFocus`: `{liked_by_me:true, like_count:1}`).
- Unlike through the toggle removes it (`unlike`: `liked:false`, `likeCount:0`). Like again adds it back (`relike`).
- A post made from now on (first use or the 5-minute promoter) carries its seed likes in the SAME transaction
  (migration 50): either the post and the carried likes exist, or neither does and the next use makes both. A carry
  only ever runs on a post that did not exist a moment before, so it never undoes a later unlike (fixture
  `carryRecovered`).

**Not carried:**
- Without migration 49, posts that already exist do not carry the old one-way likes. Those stay seed events only.
- An account that is hidden (pending deletion, erased, restore-restricted, under eligibility review) is never carried.

**Disclosed limit:** someone who seed-liked and later unliked the same image *as a post* gets the like back.
`toggle_like` keeps no record of an unlike.

## 4. Attribution in feed and focus (request point 4)

**`curation` (contract `seed_curation_v1`)** appears on a feed item and on the Post Focus `post` **only** for a curated
post. Its absence means an ordinary post.

```json
"curation": {
  "contract": "seed_curation_v1",
  "seedAssetId": "<uuid>",
  "seedId": "seed:<uuid>",
  "curatedBy": { "username": "rora", "official": true },
  "label": "Curated by Rora",
  "source": { "platform": "pexels", "pageUrl": "https://www.pexels.com/photo/…/" },
  "creator": { "name": "…", "url": "https://www.pexels.com/@…" },
  "license": { "type": "…", "url": "https://www.pexels.com/license/" },
  "attributionText": "Photo by … on Pexels"
}
```

- **Authorship:** `user_profile.username` is `"rora"`. The feed has `{id, username}`; focus has `{id, username, name, pfp}`.
- **Label:** `curation.label`.
- **Credit:** `curation.creator.name` linking to `creator.url`, the source page `source.pageUrl`, and `license.type`
  linking to `license.url`. Prefer `attributionText` when it is present.
- **URLs:** every URL is `http(s)` or `null`; never infer one.
- **Deliberately not top level:** `seedAssetId`, `assetId`, `contentOrigin`, `entityType`. An older build that sees
  those treats the item as a seed (one-way like), so a client must never mark a post with a numeric id as a seed item.
- **The image** is the post's `media[0]` (`id: "seed-<uuid>"`, the same Pexels or stored URL as before).

## 5. Feed

- **Each image appears once, as its post.** No `seed:` item is served.
- **`excludeIds`:**
  - Send numeric post ids.
  - A legacy `seed:<uuid>` is accepted and hides that image's post.
  - Before this round, one non-numeric id emptied the whole page: the candidate SQL saw a null element.
- **Seed hides and dismisses** the viewer made earlier keep the post out of their feed.

## 6. Client work (android)

1. Stop classifying any item with a numeric `id` as a seed asset. Show credits from `curation` only.
2. Remove the `/verses/feed/seed-event` like. Like and unlike every post with `POST /verses/posts/:postId/like`. Resolve
   a held `seed:` id once with `/verses/feed/item?postId=seed:<uuid>`.
3. Show comments, save to board and report on curated posts as on any post.
4. Render @rora authorship, the label and the Pexels credit from section 4.
5. Send numeric ids in `excludeIds`.

MAIN UI TOUCHED: none. Only Verse (Aesthetic) responses change; no Main handler or Main response is changed.
