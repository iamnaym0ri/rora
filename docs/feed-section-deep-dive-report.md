# Feed Section Deep Dive Intelligence Report (Frontend + Backend)

Date: March 4, 2026  
Audience: external intelligence model onboarding to Rora feed behavior from zero context  
Scope: Main V2 feed surface (`src/main/sections/FeedSection.jsx`) plus the backend routes/services it depends on, including legacy coexistence notes

## 1) Executive Truth Snapshot

Rora currently has **two feed systems** in the repo:

1. **Main V2 Feed Section (active in Main shell)**  
   - Frontend: `rora-frontend/src/main/sections/FeedSection.jsx`  
   - Backend: `GET /rora/main/feed/joined-verses` + Friends Corner + Saved toggle routes
   - This is the feed rendered when `activeSection === "feed"` in Main shell.

2. **Legacy Feed page (still present, separate path)**  
   - Frontend: `rora-frontend/src/pages/Feed.jsx`
   - Backend: `GET /rora/main/posts` and legacy interaction routes (`/posts/:id/like`, comments, etc.)
   - Not the feed used by `MainContent` in the Main V2 section switcher.

If behavior appears inconsistent, first verify which feed path is actually in use.

## 2) Frontend Architecture Deep Dive

### 2.1 Entry and mount path

- `rora-frontend/src/main/MainContent.jsx`
  - Maps `activeSection` to section component.
  - `feed -> FeedSection`.
- `rora-frontend/src/main/MainContext.jsx`
  - `activeSection` defaults to `"feed"`.
  - Profile navigation helpers are injected into feed cards (`openProfileForUser`).
- `rora-frontend/src/main/MainShell.jsx`
  - Bottom dock button `Feed` sets `activeSection` to `"feed"`.
  - So feed is the default and primary first surface in Main V2.

### 2.2 FeedSection responsibilities

`rora-frontend/src/main/sections/FeedSection.jsx` owns:

1. Joined-verse packet stream (left/main column)
2. Friends Corner rail (right column)
3. Save toggle behavior for packets
4. Verse entry navigation from packets
5. Share fallback flow
6. Friend post expansion + seen tracking

### 2.3 Frontend data dependencies (API calls)

FeedSection issues these calls:

1. `GET /rora/main/verses/metadata`  
   - Loads verse display metadata map (font, accent, icon, display name).

2. `GET /rora/main/feed/joined-verses?limit=14&before=<cursor>`  
   - Core packet stream.
   - Cursor-based pagination by `created_at`.

3. `GET /rora/main/friends-corner`  
   - Right rail list with presence and unseen activity.

4. `POST /rora/main/saved/toggle`  
   - Toggled via packet action.
   - Payload built by `buildSavePayload(packet)`.

5. `GET /rora/main/friends-corner/:friendId/posts?limit=10&before=<cursor>`  
   - Friend expanded post history.

6. `POST /rora/main/friends-corner/:friendId/seen`  
   - Marks high-water seen pointer when row expanded and friend has unseen content.

### 2.4 Core frontend state model

FeedSection maintains:

- Packet stream state:
  - `packets`
  - `nextCursor`
  - `hasMorePackets`
  - `loadingFeed`
  - `loadingMore`
  - `feedError`

- Metadata state:
  - `metaMap`

- Friends Corner state:
  - `friends`
  - `loadingFriends`
  - `friendsError`
  - `expandedFriendId`
  - `friendPostsState` (per friend: rows, hasMore, before, loading, error)

Derived state:
- `groupedFriendPosts` via `groupByCalendarDate`.

### 2.5 Render dispatch pipeline (packet -> card component)

Pipeline per packet:

1. Resolve verse metadata:
   - `getVerseMeta(verseKey, metaMap)`
2. Resolve renderer id:
   - `resolveRenderer(verseKey, packet.packetType, packet.renderVariant)`
3. Resolve component:
   - `RENDERER_COMPONENTS[rendererId] || GenericPacketCard`
4. Render with handlers:
   - `onSave`, `onShare`, `onEnterVerse`, `onOpenAuthorProfile`

Contract files:
- `src/main/contracts/contentPacket.js`
- `src/main/contracts/rendererRegistry.js`
- `src/main/components/renderers/RendererFamilies.jsx`

Important current behavior:
- Like/comment buttons displayed in packet action row are **visual only** in this FeedSection path.
- Implemented handlers in FeedSection are currently save/share/enter/profile open.

### 2.6 Feed layout and CSS model

Main feed layout classes in `src/main/main.css`:

- `.main-feed-grid`
  - Two-column grid: stream + friends corner
- `.main-feed-stream`
  - Packet column wrapper
- `.main-packet-list`
  - Scrollable packet stack
- `.main-friends-corner`
  - Right rail shell
- `.main-friends-list` / `.main-friend-row*`
  - Friend rows and expandable content
- `.vf-*`
  - Renderer family card primitives

### 2.7 UX behavior summary

- Initial load:
  - Metadata, packet feed, and friends corner all requested on mount.
- Stream:
  - Empty, loading, error states each have dedicated UI.
  - Load more uses `nextCursor`.
- Save:
  - Optimistically local to packet list after successful server toggle.
- Share:
  - Uses `navigator.share` if available; fallback copies link to clipboard.
- Enter verse:
  - Navigates to `/verse/:verseKey`.
- Friend expand:
  - Loads posts on first expand.
  - Marks unseen as seen if unseen > 0 and latest activity exists.

## 3) Backend Architecture Deep Dive

### 3.1 Route mount topology

- `backend-logic/routes.js`
  - `/rora/main` -> `backend-logic/roraArch/mainController.js`

Feed-relevant routes in `mainController.js`:

- `GET /feed/joined-verses` -> `contentDelivery.getJoinedVerseFeed`
- `POST /saved/toggle` -> `savedContent.toggleSave`
- `GET /friends-corner` -> `friendsCorner.getFriendsCorner`
- `GET /friends-corner/:friendId/posts` -> `friendsCorner.getFriendPosts`
- `POST /friends-corner/:friendId/seen` -> `friendsCorner.markFriendSeen`

Legacy routes still also present:
- `GET /posts`
- `POST /posts/:postId/like`
- `GET /posts/:postId/interactions`
- `POST /posts/:postId/interaction`
- `GET /posts/:postId/likes`

### 3.2 Auth/session assumptions

All feed routes above use `requireAuth` middleware:
- Requires `req.session.user`.
- Normalizes `req.user = req.session.user`.

Frontend axios is configured with credentials:
- `axios.defaults.withCredentials = true`
- base URL from `VITE_BACKEND_URL`.

### 3.3 Joined-verse feed service internals

File: `backend-logic/roraArch/services/contentDeliveryService.js`

Processing sequence in `getJoinedVerseFeed`:

1. Parse input:
   - `userId` from session
   - `limit` (default 30)
   - `before` cursor

2. Load active user subaccounts:
   - table: `verse_sub_accounts`
   - filter: `user_id`, `deactivated_at is null`

3. Determine joined verse keys from subaccounts:
   - Used as feed scope for packet query.

4. Load verse metadata batch:
   - via `getVerseMetadataBatch(verseKeys)`

5. Query posts:
   - table: `rora_posts`
   - filters:
     - `verse_type IN joinedVerseKeys`
     - `verse_subaccount_id IS NOT NULL`
   - order:
     - `created_at desc`
   - pagination:
     - `created_at < before` when cursor present
     - `limit + 1` for hasMore detection

6. Load friend ids:
   - table: `friends`
   - for `fromFriend` tagging in packet meta

7. Load author identity:
   - usernames from `rora`
   - pfps from `user_profiles`

8. Batch saved-state check:
   - `checkSavedBatch(userId, saveCheckItems)` from saved service

9. Build packets:
   - `buildContentPacket(...)`
   - resolves renderer hint via backend `resolveRenderer(...)`
   - embeds actions list (like/comment/save/share/enter_verse)
   - sets packet meta:
     - createdAt, cursor, fromFriend, feedCategory, isSaved, authorUserId

10. Emit response:
   - `{ packets, hasMore, nextCursor }`

### 3.4 Saved content service internals

File: `backend-logic/roraArch/services/savedContentService.js`

`toggleSave` behavior:

1. Requires `contentId` + `contentType`.
2. Checks existing row in `saved_content` by `(user_id, content_id, content_type)`.
3. If exists -> delete -> `{ saved: false }`.
4. Else insert snapshot row with source/nav/author metadata -> `{ saved: true }`.

FeedSection uses this for packet save toggling.

### 3.5 Friends Corner service internals

File: `backend-logic/roraArch/services/friendsCornerService.js`

`getFriendsCorner`:

1. Load friend ids from `friends`.
2. Load presence map via `getPresenceBatch(friendIds)`.
3. Load friend usernames + pfps.
4. Load seen pointers from `friend_content_seen`.
5. Query recent Main-native friend posts from `rora_posts`:
   - `verse_type IS NULL`
   - sorted newest first
   - max 500 rows
6. Compute per-friend:
   - `unseenCount` (`post.id > last_seen_post_id`)
   - `latestActivity` summary
   - `hasPosted`
7. Sort:
   - unseen first, then unseen count desc, then username asc.

`getFriendPosts`:
- Validates friendship.
- Returns paginated Main-native posts for one friend.
- Includes text/mediaUrl/type/createdAt/likeCount/commentCount.

`markFriendSeen`:
- Upserts `friend_content_seen` with provided `lastSeenPostId`.

## 4) End-to-End Runtime Sequences

### 4.1 Initial feed paint

1. User enters Main shell (default section feed).
2. FeedSection mounts.
3. Parallel requests:
   - verses metadata
   - joined-verse packets
   - friends corner list
4. Frontend merges verse metadata with local fallbacks.
5. Packet list rendered by registry-based component mapping.
6. Friends rail rendered with unseen/presence indicators.

### 4.2 Load more packets

1. User clicks `Load more`.
2. Frontend sends `before=nextCursor`.
3. Backend returns next page + hasMore + nextCursor.
4. Frontend appends packets and updates pagination state.

### 4.3 Save toggle flow

1. User clicks save in packet action row.
2. Frontend builds payload via packet contract helper.
3. Backend toggles `saved_content` row.
4. Frontend patches packet:
   - `meta.isSaved`
   - action label `Save` / `Unsave`

### 4.4 Friends Corner expand flow

1. User expands friend row.
2. If first time expanded, frontend fetches friend posts.
3. If `unseenCount > 0`, frontend posts seen watermark using latest post id.
4. Local row unseen count is set to 0 after successful mark.

## 5) Contract Shapes (Practical)

### 5.1 Joined-verse feed response shape

High-level:

```json
{
  "packets": [
    {
      "packetId": "aesthetics:aesthetics_post:123",
      "verse": {
        "verseKey": "aesthetics",
        "verseName": "Aesthetic Verse",
        "fontClass": "verse-font-aesthetics",
        "accentColor": "#ff7ca3",
        "iconUrl": "..."
      },
      "content": {
        "contentId": 123,
        "contentType": "aesthetics_post",
        "subaccountId": 45,
        "authorUsername": "userA",
        "authorPfp": "...url..."
      },
      "packetType": "post",
      "renderVariant": "standard",
      "payload": {
        "text": "...",
        "media": [],
        "stats": { "likeCount": 0, "commentCount": 0, "viewCount": 0, "shareCount": 0, "saveCount": 0 },
        "actions": [
          { "key": "like" },
          { "key": "comment" },
          { "key": "save", "active": false, "endpoint": "/rora/main/saved/toggle" },
          { "key": "share" },
          { "key": "enter_verse" }
        ]
      },
      "nav": { "verseKey": "aesthetics", "surface": "post_detail", "params": { "postId": 123 } },
      "meta": {
        "createdAt": "...",
        "cursor": "...",
        "fromFriend": false,
        "feedCategory": "recent",
        "isSaved": false,
        "authorUserId": 88
      },
      "renderHints": {
        "rendererId": "AestheticPostCard",
        "useVerseFontClass": true,
        "useVerseAccent": true,
        "showVerseAttribution": true
      }
    }
  ],
  "hasMore": true,
  "nextCursor": "2026-03-03T12:34:56.000Z"
}
```

### 5.2 Friends corner row shape

```json
{
  "userId": 17,
  "username": "friendA",
  "profilePicture": "...",
  "presenceStatus": "active",
  "unseenCount": 3,
  "latestActivity": {
    "postId": 910,
    "text": "truncated text",
    "mediaUrl": "...",
    "type": "post",
    "createdAt": "..."
  },
  "hasPosted": true
}
```

## 6) Important Behavioral Boundaries

1. **Main V2 feed is verse-centric packet feed**, not the legacy mixed post/tweet feed.
2. **Friends Corner is Main-native only** (`verse_type is null`), by design.
3. **Renderer registry is the abstraction boundary**:
   - Main never imports Verse-side components directly.
4. **Save state is persisted** (`saved_content`) and reflected in packet meta/action.
5. **Like/comment interactions in FeedSection packet cards are currently non-wired UI controls** in this path.

## 7) Risks / Drift Points for External Intelligence

### 7.1 Dual-feed coexistence risk

Because both `/feed/joined-verses` and `/posts` stacks exist, debugging can target the wrong system unless entry path is confirmed.

### 7.2 Action parity mismatch

Packet action row visually shows like/comment counts/buttons, but FeedSection currently only handles:
- save
- share
- enter verse
- open profile

So UX may imply capabilities not implemented on this surface.

### 7.3 Pagination cursor stability

Cursor is `created_at` only. If many rows share identical timestamps, edge duplication/skip is possible without secondary tiebreak key.

### 7.4 Saved-state batch cost

`checkSavedBatch` currently pulls all saved rows for user then builds a set, rather than querying only requested keys. Cost grows with user saved volume.

### 7.5 Seen watermark assumption

Friends unseen uses `post.id > last_seen_post_id`. This assumes monotonic post ids represent chronology reliably for unseen semantics.

### 7.6 markFriendSeen friendship guard

`markFriendSeen` upsert path does not re-check friendship; `getFriendPosts` does. If strict parity is needed, add the same guard.

## 8) Practical Debug Playbook (Feed Issues)

When feed appears wrong, inspect in this order:

1. Confirm UI path:
   - Is user in Main V2 `FeedSection` or legacy `pages/Feed.jsx`?

2. Validate network sequence:
   - `/verses/metadata`
   - `/feed/joined-verses`
   - `/friends-corner`

3. Inspect packet payload:
   - `packetType`, `renderVariant`, `verse.verseKey`, `renderHints.rendererId`.

4. Inspect renderer resolution:
   - frontend `resolveRenderer(...)` return id
   - presence in `RENDERER_COMPONENTS`

5. Validate save toggle:
   - payload from `buildSavePayload`
   - backend returns `{saved: true|false}`
   - frontend patch to `packet.meta.isSaved`

6. Validate Friends Corner unseen:
   - `friend_content_seen` row values
   - latest post id and unseen count logic

## 9) Extension Guidance (If upgrading feed next)

High-impact upgrades in current architecture:

1. Wire like/comment packet actions in FeedSection to backend interaction routes.
2. Convert `checkSavedBatch` to key-filtered query for scale.
3. Add deterministic cursor tie-break (`created_at`, `id`) to avoid page edge ambiguity.
4. Add explicit friendship check to `markFriendSeen`.
5. Add unified telemetry markers per feed request stage for faster diagnosis.

## 10) External-Intelligence Handoff Summary

The active Main feed is a **contract-driven joined-verse packet stream** with a **separate Main-native friends activity rail**.  
Frontend rendering is registry-based and intentionally decoupled from verse components.  
Backend packet assembly already carries renderer hints, save state, and friend metadata, but surface interaction parity is incomplete (save/share/enter are wired; like/comment are not in FeedSection).  
The largest operational complexity is dual-feed coexistence (Main V2 packet feed vs legacy `/posts` feed), which must always be disambiguated first during analysis.

