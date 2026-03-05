# Feed Section Upgrade Handoff Report

Date: 2026-03-05
Audience: External engineering intelligence onboarding to this change set
Scope: Main V2 Feed + Friends Corner + Verse deep-link bridge + supporting backend contracts/routes

## 1) Executive Summary
This pass upgrades the Main feed from a legacy mixed renderer into a contract-driven V2 pipeline centered on `contentPacket.payload.mediaPresentation` and V2 feed interaction endpoints.

At a high level, the system now does all of the following:
- Renders joined-verse media content as a two-column tile grid.
- Uses explicit media modes (`single`, `duo`, `carousel_pairs`) from backend contract rather than ad-hoc client heuristics.
- Wires tile actions to V2 endpoints (`/rora/main/feed/posts/:id/*` and `/rora/main/feed/share`).
- Rebuilds Friends Corner into row-click trapdoor behavior with sticky expanded head.
- Deep-links friend post click into Profile with post focus intent.
- Adds minimal verse query bridge for `?focusPostId=...`.

## 2) Scope Boundaries
Included:
- Feed/Joined Verse data + UI behavior.
- Feed interaction endpoints and share endpoint.
- Friends Corner expansion model and friend-post click behavior.
- Verse focus query bridge.

Explicitly not included:
- Legacy feed route removal/replacement outside this flow.
- Broader profile/tweet sentence rendering logic unrelated to this feed pass.
- Any visual redesign outside requested Main black-theme constraints.

## 3) File-Level Change Map
Backend:
- `backend-logic/roraArch/contracts/contentPacket.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/models/inboxModel.js`
- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/roraArch/services/feedInteractionService.js` (new)
- `backend-logic/roraArch/services/friendsCornerService.js`
- `backend-logic/roraArch/services/inboxService.js`
- `backend-logic/roraArch/services/savedContentService.js`
- `backend-logic/shared/sharedModels.js`

Frontend:
- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/verseNav.jsx`

Docs:
- `docs/parkingLot.md` updated during the implementation stream

## 4) Backend: Contract and Route Upgrades

### 4.1 `contentPacket` Contract Expansion
`buildContentPacket(...)` now supports:
- `mediaPresentation`
- `enterVerseUrl`
- explicit `cursor`

Payload now carries `payload.mediaPresentation`, and packet top-level carries `enterVerseUrl`.
Cursor falls back to `cursor || createdAt || now`.

Why it matters:
- Frontend can render deterministic media layouts directly from contract.
- Feed pagination is now stable with composite cursor support.
- Enter-verse action can deep-link to exact post.

### 4.2 V2 Feed Interaction Routes (`mainController`)
New routes under `/rora/main/feed`:
- `POST /feed/posts/:postId/like`
- `GET /feed/posts/:postId/interactions`
- `POST /feed/posts/:postId/interaction`
- `POST /feed/share`

These coexist with legacy `/posts/:postId/*` routes; they are not replacements for older flows.

### 4.3 New Service: `feedInteractionService.js`
Implements subaccount-aware interaction behavior for joined-verse feed content.

Endpoints:
- `toggleLikeV2`
  - Resolves subaccount from `verse_type`.
  - Toggles row in `rora_post_likes` with `verse_subaccount_id` when applicable.
  - Updates `rora_posts.like_count` via RPC `adjust_post_counter`.
  - Emits inbox like/unlike events for non-self interactions.
  - Returns `{ liked, likeCount, subaccountId }`.

- `createInteractionV2`
  - Inserts comment/reply into `rora_comments` with optional `verse_subaccount_id`.
  - Increments `comment_count` only for top-level comments (`parentCommentId == null`).
  - Resolves display identity from subaccount profile when present.
  - Emits comment inbox event for non-self interactions.

- `getInteractionsV2`
  - Fetches comments for a post in chronological order.
  - Batch-resolves user + profile + subaccount identity.
  - Returns normalized rows with `subaccountId`, display `username`, and `pfp`.

- `shareContent`
  - Requires friendship verification.
  - Emits inbox event `content_shared` to recipient.
  - Returns `{ shared: true, shareEventId, deliveredToUserId }`.

### 4.4 Joined Feed Provider Upgrade (`contentDeliveryService`)
`getJoinedVerseFeed` now:
- returns `{ packets, hasMore, nextCursor }` always.
- uses deterministic ordering by `created_at DESC, id DESC`.
- supports composite cursor parsing (`createdAt|id`).
- builds `mediaPresentation` from post media.
- sets `enterVerseUrl = /verse/{verseKey}?focusPostId={postId}`.
- emits packet actions with V2 endpoints for like/comment/share/enter-verse.
- includes packet-level composite cursor.

Media presentation builder rules:
- 1 media item -> `single`, pages `[[0]]`
- 2 items -> `duo`, pages `[[0,1]]`
- 3+ items -> `carousel_pairs`, pages in pairs with trailing single page if odd
- content kind: image/slideshow/video stubs for client routing

### 4.5 Friends Corner Backend (`friendsCornerService`)
Changes:
- friend posts query now deterministic (`created_at DESC, id DESC`).
- accepts composite `before=createdAt|id` cursor.
- returns `nextCursor` for pagination.
- `markFriendSeen` now enforces friendship guard before upsert.

### 4.6 Inbox + Shared Models
- `inboxModel` event bucket map adds `content_shared -> social`.
- `inboxService` adds `emitContentShared(...)` helper.
- `sharedModels.getLikeActorsForPost` now forces public visibility output (`profileVisibility: "public"`) and narrows profile select fields.

### 4.7 Saved Content Service
Optimized `checkSaved` and `checkSavedBatch` to query only relevant `content_id` values using `.in("content_id", contentIds)` rather than scanning all saved rows for the user.

## 5) Frontend: FeedSection Refactor

### 5.1 Structural Rework
`FeedSection.jsx` now has dedicated helpers for:
- packet/friend dedupe
- action lookup
- media normalization
- interaction tree building
- endpoint derivation fallback
- share target normalization/hydration

Primary new UI units inside file:
- `JoinedVerseMediaTile`
- `FeedShareModal`

### 5.2 Joined Grid Rendering Rules
Eligible packets render in `.main-joined-grid` two-column layout when:
- `packet.payload.mediaPresentation` exists
- content kind is image/slideshow

Non-eligible packets render full-width (`grid-column: 1 / -1`) via existing packet renderer path.

### 5.3 Media Mode Rendering
`JoinedVerseMediaTile` follows backend contract exactly:
- `single`: one media cell, full contain behavior with bounded max height.
- `duo`: fixed 2-up side-by-side, no carousel.
- `carousel_pairs`: page indices from contract; one-index page renders left media + right dark placeholder.

### 5.4 Tile Action Wiring
- Like: uses packet `like` endpoint -> updates local liked state/count from response.
- Comment: dropdown loads via derived GET endpoint and posts via interaction endpoint.
- Save: calls `/rora/main/saved/toggle` and patches packet saved state in feed.
- Share: opens in-app friend picker modal and posts to `/rora/main/feed/share`.
- Enter Verse: uses `packet.enterVerseUrl` with fallback to action endpoint.

Share count strategy:
- optimistic local increment on successful share (tracked by packet ID).

Comment count strategy:
- increments displayed top-level count only for non-reply comments.

### 5.5 Share Modal Data Sourcing
Friend target source order:
1. normalized friends-corner rows (already loaded)
2. fallback `GET /rora/main/friends`
3. optional hydration via `POST /rora/main/pullUser` for sparse fallback rows

### 5.6 Friends Corner Trapdoor UX
Reworked behavior:
- full row click toggles expansion (arrow-button behavior removed).
- animation states: open, closing, closed via `max-height + opacity + translateY` transitions.
- expanded friend row pinned to top of list ordering while open.
- sticky row head in expanded state, posts scroll in trapdoor region.
- unseen marker clear call on expand when applicable.

### 5.7 Friend Post -> Profile Focus Bridge
Clicking a friend post:
- opens profile via `openProfileForUser(friendId)`
- pushes intent via `pushInboxFocusIntent({...})` with `surface: "profile"`, `mode: "content"`, and post entity identifiers

## 6) Verse Deep-Link Bridge (`verseNav.jsx`)
Added minimal query-based bridge for `focusPostId`:
- parses `focusPostId` from URL query.
- ensures route is on `/verse/:name/feed`; redirects there if needed.
- emits `OPEN_POST_FOCUS` intent once per `(verseName, postId)`.
- uses guard ref to prevent repetitive intent re-fire.

## 7) Styling Layer
`main.css` now includes scoped classes for new feed modules:
- `.main-joined-grid`, `.main-media-tile*`, `.main-media-grid2`, `.main-media-carousel*`
- `.main-feed-share*`
- `.main-friend-sticky`, `.main-friend-trapdoor*`, `.main-friend-post-entry`

Theme alignment preserved:
- near-black backgrounds
- thin borders
- restrained hover/transition effects
- no colorful gradient reintroduction in this feature work

## 8) End-to-End Runtime Behavior (Current)
1. Joined feed request returns contract-rich packets and next cursor.
2. UI sorts packets into tile-eligible and fallback cards.
3. Tile actions execute on contract endpoints and patch local state.
4. Share opens friend picker and emits social inbox event to recipient.
5. Friends corner row click opens trapdoor and loads friend posts with cursor pagination.
6. Friend post click opens profile + focuses selected post.
7. Enter-verse action can deep-link to a specific verse post through `focusPostId`.

## 9) Validation Status
Performed:
- frontend build passed (`npm --prefix rora-frontend run -s build`)
- targeted changed-file eslint was clean

Known unrelated repo issue:
- full frontend lint still fails due pre-existing unrelated errors in `src/blocks/blockShell.jsx` (unused vars)

## 10) Risks and Follow-Up
1. `FeedSection.jsx` has grown large and now includes multiple concern layers.
- mitigation: helper decomposition already present.
- follow-up: extract tile/share/friends into dedicated component files.

2. Contract drift risk between packet actions and client endpoint derivation.
- mitigation: fallback endpoint derivation and defensive null checks.
- follow-up: add contract tests for action key/endpoint shape.

3. Friend target hydration fallback may be slow with large friend graphs.
- mitigation: dedupe + lazy fallback only when needed.
- follow-up: enrich `/rora/main/friends` payload to remove pullUser fanout.

4. Composite cursor edge cases under identical timestamps.
- mitigation: deterministic dual ordering + `ts|id` cursor.
- follow-up: add integration tests for cursor boundaries.

## 11) Quick Orientation for the Next Agent
If you are continuing this work, inspect in this order:
1. `backend-logic/roraArch/services/contentDeliveryService.js`
2. `backend-logic/roraArch/services/feedInteractionService.js`
3. `rora-frontend/src/main/sections/FeedSection.jsx`
4. `rora-frontend/src/main/main.css`
5. `rora-frontend/src/verseNav.jsx`

Then run:
- `npm --prefix rora-frontend run -s build`
- Manual feed QA for single/duo/carousel_pairs, action flows, and friend trapdoor behavior.
