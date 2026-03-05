# Feed V2.5 Foundation Pass — Report

## 1) What Exists Today (Pre-Pass Audit)

### Routes
| Method | Route | Handler | Notes |
|--------|-------|---------|-------|
| POST | `/upload` | feedService.post | Media upload + post creation |
| GET | `/posts` | feedService.fetchPosts | Legacy: loads ALL posts, no pagination |
| GET | `/posts/:postId/interactions` | feedService.getPostInteractions | Uses `get_interactions_for_post` RPC (comments only, no likes) |
| GET | `/posts/:postId/likes` | feedService.getPostLikeActors | Direct table read for liker actors |
| POST | `/posts/:postId/interaction` | feedService.createPostInteraction | Uses `create_interaction` RPC |
| POST | `/posts/:postId/like` | feedService.togglePostLike | Uses `toggle_like` RPC |
| GET | `/feed/joined-verses` | contentDelivery.getJoinedVerseFeed | Content packet feed |
| POST | `/saved/toggle` | savedContent.toggleSave | Save/unsave toggle |
| GET | `/saved` | savedContent.getSavedContent | Cursor-paginated saved list |
| GET | `/saved/check` | savedContent.checkSaved | Batch saved status check |
| GET | `/friends-corner` | friendsCorner.getFriendsCorner | Friend list + unseen counts |
| GET | `/friends-corner/:friendId/posts` | friendsCorner.getFriendPosts | Friend's Main-native posts |
| POST | `/friends-corner/:friendId/seen` | friendsCorner.markFriendSeen | Mark friend content seen |

### Tables
| Table | Key Columns | Issues Found |
|-------|-------------|-------------|
| `rora_post_likes` | PK(post_id, user_id), created_at | No verse_subaccount_id |
| `rora_comments` | id, post_id, user_id, text, parent_comment_id | No verse_subaccount_id |
| `rora_posts` | id, user_id, verse_subaccount_id, verse_type, post_type, media, like_count, comment_count | Already has subaccount |
| `saved_content` | id, user_id, content_id, content_type, UNIQUE(user_id,content_id,content_type) | OK |
| `friend_content_seen` | PK(user_id, friend_id), last_seen_post_id, last_seen_at | No last_seen_created_at |
| `inbox_events` | 24 columns, CHECK on event_type (10 values) | Missing content_shared |

### Key Problems Found
1. **Likes/comments don't track subaccount identity** — verse interactions from Main recorded as bare user_id
2. **`toggle_like` RPC** doesn't write verse_subaccount_id (can't be extended without breaking legacy)
3. **Content packets** lack enterVerseUrl, media presentation contract, and use legacy action endpoints
4. **Pagination** uses created_at only — no tie-break, risk of duplicates/skips
5. **`checkSavedBatch`** loads ALL saved rows for user (no filtering by requested IDs)
6. **`markFriendSeen`** has no friendship validation — any user can write seen markers for any other
7. **Share** is device-only (copy link), no internal friend-to-friend share
8. **No `content_shared` event type** in inbox system

---

## 2) What Changed (Files + Migrations)

### Database Migrations Applied

**Migration 1: `add_subaccount_to_likes_and_comments`**
- Added `verse_subaccount_id INTEGER REFERENCES verse_sub_accounts(id)` to `rora_post_likes`
- Added `verse_subaccount_id INTEGER REFERENCES verse_sub_accounts(id)` to `rora_comments`
- Created partial unique index `uq_post_likes_subaccount` on `(post_id, verse_subaccount_id)` WHERE NOT NULL
- Created index `idx_comments_subaccount` on `(verse_subaccount_id)` WHERE NOT NULL

**Migration 2: `add_content_shared_event_type`**
- Dropped and re-created `inbox_events_event_type_check` adding `'content_shared'`

**Migration 3: `create_adjust_post_counter_rpc`**
- Created `adjust_post_counter(p_post_id, p_column, p_delta)` — atomic counter adjustment
- Whitelists columns: like_count, comment_count, share_count, view_count, save_count
- SECURITY DEFINER for safe execution

### Files Created

| File | Description |
|------|-------------|
| `roraArch/services/feedInteractionService.js` | 4 route handlers + 2 helpers for subaccount-aware feed interactions |

### Files Modified

| File | Changes |
|------|---------|
| `roraArch/mainController.js` | Added import + 4 new routes under `/feed/` |
| `roraArch/services/contentDeliveryService.js` | enterVerseUrl, media presentation, composite cursor, V2 action endpoints |
| `roraArch/contracts/contentPacket.js` | Accept enterVerseUrl + mediaPresentation in buildContentPacket |
| `roraArch/services/friendsCornerService.js` | Friendship guard on markFriendSeen, composite cursor on getFriendPosts |
| `roraArch/services/savedContentService.js` | `.in("content_id", ...)` filter on checkSavedBatch and checkSaved |
| `roraArch/models/inboxModel.js` | Added content_shared to EVENT_BUCKET_MAP |
| `roraArch/services/inboxService.js` | Added emitContentShared emitter |

---

## 3) Final API Contracts

### POST /rora/main/feed/posts/:postId/like
**Purpose:** Toggle like as acting subaccount

**Request:**
```
POST /rora/main/feed/posts/57/like
Authorization: session cookie
```

**Response (200):**
```json
{
  "liked": true,
  "likeCount": 3,
  "subaccountId": 42
}
```

---

### GET /rora/main/feed/posts/:postId/interactions
**Purpose:** Fetch comments with subaccount display identity

**Request:**
```
GET /rora/main/feed/posts/57/interactions
```

**Response (200):**
```json
{
  "interactions": [
    {
      "id": 101,
      "postId": 57,
      "text": "Great post!",
      "createdAt": "2026-03-05T10:30:00Z",
      "parentCommentId": null,
      "userId": 30,
      "subaccountId": 42,
      "username": "aesthetic_jane",
      "pfp": "https://..."
    }
  ]
}
```

---

### POST /rora/main/feed/posts/:postId/interaction
**Purpose:** Create comment as acting subaccount

**Request:**
```json
POST /rora/main/feed/posts/57/interaction
{
  "text": "Love this!",
  "parentCommentId": null
}
```

**Response (201):**
```json
{
  "comment": {
    "id": 102,
    "postId": 57,
    "text": "Love this!",
    "createdAt": "2026-03-05T10:35:00Z",
    "parentCommentId": null,
    "userId": 30,
    "subaccountId": 42,
    "username": "aesthetic_jane",
    "pfp": "https://..."
  }
}
```

---

### POST /rora/main/feed/share
**Purpose:** Share content with a friend via inbox

**Request:**
```json
POST /rora/main/feed/share
{
  "friendId": 31,
  "contentId": "57",
  "contentType": "aesthetics_post",
  "contentPreview": "A beautiful sunset photo",
  "navTarget": { "route": "post", "postId": 57 }
}
```

**Response (200):**
```json
{
  "shared": true,
  "shareEventId": 204,
  "deliveredToUserId": 31
}
```

---

### GET /rora/main/feed/joined-verses (Updated)
**Changes:**
- `nextCursor` now uses composite format: `"2026-03-05T10:30:00Z|57"`
- `before` query param accepts composite cursor (backward-compatible with legacy timestamp)
- Each packet includes:
  - `enterVerseUrl`: `/verse/aesthetics?focusPostId=57`
  - `payload.mediaPresentation`: `{ mediaItems, mediaCount, mediaMode, carouselPages, contentKind }`
  - Action endpoints point to V2 routes (`/feed/posts/:id/like` etc.)

**Media Presentation Example (3 images):**
```json
{
  "mediaItems": [
    { "kind": "image", "url": "https://a.jpg", "w": 1920, "h": 1080 },
    { "kind": "image", "url": "https://b.jpg", "w": 1080, "h": 1080 },
    { "kind": "image", "url": "https://c.jpg", "w": 1080, "h": 1350 }
  ],
  "mediaCount": 3,
  "mediaMode": "carousel_pairs",
  "carouselPages": [[0, 1], [2]],
  "contentKind": "slideshow"
}
```

**mediaMode rules:**
| Count | mediaMode | carouselPages |
|-------|-----------|---------------|
| 1 | `"single"` | `[[0]]` |
| 2 | `"duo"` | `[[0,1]]` |
| 3 | `"carousel_pairs"` | `[[0,1],[2]]` |
| 4 | `"carousel_pairs"` | `[[0,1],[2,3]]` |
| 5 | `"carousel_pairs"` | `[[0,1],[2,3],[4]]` |

**contentKind rules:**
| Condition | contentKind |
|-----------|-------------|
| 1 image | `"image"` |
| 1 video | `"video_short"` (stub) |
| 2+ media | `"slideshow"` |

---

### GET /rora/main/friends-corner/:friendId/posts (Updated)
**Changes:**
- Response now includes `nextCursor` field (composite format)
- `before` query param accepts composite cursor

---

### POST /rora/main/friends-corner/:friendId/seen (Updated)
**Changes:**
- Now validates friendship before upsert
- Returns 403 if not friends

---

## 4) End-to-End Verification Checklist

### Like verse post from Main
- [ ] POST `/rora/main/feed/posts/{id}/like`
- [ ] Check `rora_post_likes` → row has `verse_subaccount_id` populated
- [ ] Check `rora_posts.like_count` incremented
- [ ] Unlike → row deleted, count decremented
- [ ] Self-like → no inbox event emitted

### Comment on verse post
- [ ] POST `/rora/main/feed/posts/{id}/interaction` with `{ text: "..." }`
- [ ] Check `rora_comments` → row has `verse_subaccount_id` populated
- [ ] Check `rora_posts.comment_count` incremented (top-level only)
- [ ] Reply (with `parentCommentId`) → comment_count NOT incremented
- [ ] Response includes resolved subaccount display name + pfp

### Share to friend
- [ ] POST `/rora/main/feed/share` with `{ friendId, contentId, contentType }`
- [ ] Check `inbox_events` → row with `event_type = 'content_shared'`, correct `user_id = friendId`
- [ ] Non-friend → 403 response
- [ ] Idempotency → same share request doesn't create duplicate event

### Enter Verse deep link
- [ ] GET `/rora/main/feed/joined-verses`
- [ ] Each packet has `enterVerseUrl` field: `/verse/{key}?focusPostId={id}`
- [ ] `enter_verse` action has `endpoint` matching enterVerseUrl

### Cursor pagination
- [ ] GET `/rora/main/feed/joined-verses?limit=2` → returns `nextCursor: "ts|id"`
- [ ] GET `/rora/main/feed/joined-verses?limit=2&before={cursor}` → no duplicates
- [ ] Same for `/friends-corner/:friendId/posts`
- [ ] Legacy timestamp-only cursor still works (backward compat)

### markFriendSeen rejects non-friends
- [ ] POST `/friends-corner/{nonFriendId}/seen` → 403

### Saved batch queries only requested keys
- [ ] Call `checkSavedBatch` with 5 items → SQL uses `.in("content_id", [5 ids])`
- [ ] GET `/saved/check?ids=1:post,2:post` → SQL filters by content_id IN ('1','2')

### Media presentation
- [ ] 1-image post → `mediaMode: "single"`, `carouselPages: [[0]]`, `contentKind: "image"`
- [ ] 2-image post → `mediaMode: "duo"`, `carouselPages: [[0,1]]`, `contentKind: "slideshow"`
- [ ] 4-image post → `mediaMode: "carousel_pairs"`, `carouselPages: [[0,1],[2,3]]`

---

## 5) Codex Handoff

### How to wire joined-verse card actions

**Like button:**
```javascript
// Use packet.payload.actions[0].endpoint (or find by key === "like")
const action = packet.payload.actions.find(a => a.key === "like");
const res = await axios.post(action.endpoint);
// res.data = { liked: boolean, likeCount: number, subaccountId }
// Update local state with res.data.liked and res.data.likeCount
```

**Comment button:**
```javascript
const action = packet.payload.actions.find(a => a.key === "comment");
// POST to action.endpoint with { text, parentCommentId? }
const res = await axios.post(action.endpoint, { text: "Great!" });
// res.data = { comment: { id, text, username, pfp, ... } }
```

**Fetch comments for a post:**
```javascript
// GET the interactions endpoint (same path, GET method)
const action = packet.payload.actions.find(a => a.key === "comment");
const interactionsUrl = action.endpoint.replace("/interaction", "/interactions");
const res = await axios.get(interactionsUrl);
// res.data = { interactions: [{ id, text, username, pfp, parentCommentId, ... }] }
```

### How to wire share modal to /feed/share
```javascript
// User picks a friend from friend list, then:
await axios.post("/rora/main/feed/share", {
  friendId: selectedFriendId,
  contentId: String(packet.content.contentId),
  contentType: packet.content.contentType,
  contentPreview: packet.payload.text?.slice(0, 100) || null,
  navTarget: packet.nav,
});
// Show success toast. Recipient sees it in inbox.
```

### How to use enterVerseUrl
```javascript
// Option A: direct URL
window.location.href = packet.enterVerseUrl;
// e.g. "/verse/aesthetics?focusPostId=57"

// Option B: use nav object for custom routing
const { verseKey, surface, params } = packet.nav;
navigateToVerse(verseKey, { focusPostId: params.postId });
```

**Note:** The Verse frontend must support `focusPostId` query param to scroll/highlight the target post. If not yet implemented, this should be added in a Verse frontend pass.

### How to consume new cursor format
```javascript
// Initial load
const res = await axios.get("/rora/main/feed/joined-verses", { params: { limit: 30 } });
let nextCursor = res.data.nextCursor; // "2026-03-05T10:30:00Z|57" or null

// Load more
if (res.data.hasMore) {
  const moreRes = await axios.get("/rora/main/feed/joined-verses", {
    params: { limit: 30, before: nextCursor },
  });
  nextCursor = moreRes.data.nextCursor;
}
// Same pattern for /friends-corner/:friendId/posts
```

### How to render media using mediaPresentation
```javascript
const mp = packet.payload.mediaPresentation;
if (!mp || mp.mediaCount === 0) {
  // Text-only post
} else if (mp.mediaMode === "single") {
  // Render single media item: mp.mediaItems[0]
} else if (mp.mediaMode === "duo") {
  // Render side-by-side: mp.mediaItems[0], mp.mediaItems[1]
} else if (mp.mediaMode === "carousel_pairs") {
  // Carousel with pages: mp.carouselPages
  // Each page is an array of indices into mp.mediaItems
  // e.g. page [0,1] → show mediaItems[0] and mediaItems[1] side by side
  // Page [4] → show mediaItems[4] alone (odd last item)
}
```

### What remains out of scope
- **Mention detection** — no @mention parsing or inbox events for mentions
- **Event aggregation** — likes/comments not grouped (e.g., "5 people liked your post")
- **Realtime push** — no WebSocket/SSE for live feed updates
- **Verse frontend focusPostId** — deep link contract defined, Verse must support it
- **`friend_content_seen.last_seen_created_at`** — not added; seen tracking still uses post ID
- **Main-native post subaccount** — V2 endpoints work for Main-native posts too (subaccountId = null)
- **Video duration classification** — `video_short` vs `video_long` stubbed, not computed from actual duration
