# Rora Main Content Domain V1 — Spine Build + Profile Migration Report
Date: 2026-03-08

---

## 1) Preflight Findings

### What is live and used
- **MainShell** mounts 5 sections: FeedSection, MessagesSection, VersesSection, OverviewSection, ProfileSection
- **MainOverlayLayer** exists but is NOT mounted anywhere in MainShell — legacy dead code
- **ProfileSection** was the ONLY active consumer of legacy `/rora/main/posts/*` endpoints (4 calls)
- **FeedSection** uses the V2 `/rora/main/feed/posts/*` endpoints (subaccount-aware)
- **GET /rora/main/profile/:userId** handles profile content loading with cursor pagination directly from `rora_posts`

### What is legacy but still depended on
- **POST /upload** and **GET /posts** — still used for legacy feed creation/listing (no active MainShell consumer, but kept for safety)
- **Shell routes** (`/shell/*`) — mirror of main routes, unused by frontend since beta readiness pass
- **Old page components** (Feed.jsx, Posts.jsx, Tweets.jsx, Comments.jsx, Reply.jsx, Post.jsx, Tweet.jsx) — orphaned, only imported by unused MainOverlayLayer

### What was migrated now vs later
- **Now:** ProfileSection moved off all 4 legacy `/posts/*` endpoints to new `/content/*` endpoints
- **Now:** Legacy `/posts/:postId/interactions`, `/posts/:postId/likes`, `/posts/:postId/like`, `/posts/:postId/interaction` routes now delegate to mainContentService (single source of truth)
- **Later:** GET /posts (full feed fetch via RPC), POST /upload (creation via legacy shape), shell routes

---

## 2) New Canonical Endpoints and Contracts

### Endpoints (under `/rora/main/content`)

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/content/create` | Create post or tweet (multipart form-data) |
| GET | `/content/list` | Cursor-paginated content list |
| GET | `/content/:postId` | Single content item |
| POST | `/content/:postId/like` | Toggle like |
| GET | `/content/:postId/interactions` | Get comments (threaded) |
| POST | `/content/:postId/interaction` | Create comment/reply |
| GET | `/content/:postId/likes` | Get like actors list |

### MainContentRow Response Shape
```json
{
  "id": 123,
  "postType": "post" | "tweet",
  "author": {
    "userId": 1,
    "username": "alice",
    "displayName": "Alice",
    "pfp": "https://...",
    "profileVisibility": "public"
  },
  "textContent": "Hello world",
  "caption": null,
  "media": [{ "url": "https://...", "kind": "image" }],
  "counters": {
    "likeCount": 5,
    "commentCount": 2,
    "shareCount": 0,
    "viewCount": 10,
    "saveCount": 0
  },
  "likedByMe": true,
  "createdAt": "2026-03-08T12:00:00Z",
  "cursor": "2026-03-08T12:00:00Z|123"
}
```

### List Response
```json
{
  "items": [MainContentRow, ...],
  "hasMore": true,
  "nextCursor": "2026-03-07T10:00:00Z|120"
}
```

### Interactions Response
```json
{
  "interactions": [{
    "id": 1,
    "interactionType": "comment",
    "text": "Great post!",
    "createdAt": "2026-03-08T12:30:00Z",
    "parentCommentId": null,
    "parent_comment_id": null,
    "user": { "userId": 2, "username": "bob", "displayName": "Bob", "pfp": "", "profileVisibility": "public" }
  }]
}
```

### Like Toggle Response
```json
{ "liked": true, "likeCount": 6 }
```

### Like Actors Response
```json
{
  "likes": [{
    "userId": 2,
    "username": "bob",
    "displayName": "Bob",
    "profilePicture": "",
    "profileVisibility": "public",
    "likedAt": "2026-03-08T12:00:00Z"
  }]
}
```

---

## 3) Implementation Summary

### New files
| File | Purpose |
|------|---------|
| `roraArch/contracts/mainContentContract.js` | Canonical types, cursor helpers, shape factories, packet adapter |
| `roraArch/models/mainContentModel.js` | DB layer — cursor pagination, like toggle, interactions, author resolution |
| `roraArch/services/mainContentService.js` | 7 route handlers conforming to contract |

### Modified files
| File | Change |
|------|--------|
| `roraArch/mainController.js` | Added `/content/*` routes, imported mainContentService, legacy `/posts/*` interaction routes now delegate to mainContentService |
| `roraArch/contracts/index.js` | Added mainContent export |
| `rora-frontend/src/main/sections/ProfileSection.jsx` | Migrated 4 endpoint URLs from `/posts/*` to `/content/*`, updated response shape reading |

### RPC Strategy
- **Kept:** `adjust_post_counter` RPC — used by mainContentModel for atomic counter updates (like_count, comment_count)
- **Replaced:** `toggle_like` RPC — replaced with direct insert/delete + adjust_post_counter for explicit control
- **Replaced:** `get_interactions_for_post` RPC — replaced with direct `rora_comments` query for deterministic ordering
- **Replaced:** `create_interaction` RPC — replaced with direct insert + adjust_post_counter
- **Not touched:** `all_posts_with_users_and_likes` RPC — still used by legacy `GET /posts` route (feedService.fetchPosts)
- **Normalized at service layer:** all outputs strictly conform to mainContentContract shapes

---

## 4) Cursor Semantics and Guarantees

- **Format:** `"${created_at}|${id}"` — composite cursor for deterministic pagination
- **`before=cursor`:** Returns items older than cursor, ordered by `created_at DESC, id DESC`
- **`since=cursor`:** Returns items newer than cursor (for incremental polling), reversed to newest-first before returning
- **No duplicates:** Cursor boundary uses strict less-than with OR-clause on `(created_at = X AND id < Y)` to handle same-timestamp rows
- **Limit:** Enforced server-side, capped at 80 items max per request
- **hasMore:** Determined by fetching `limit + 1` rows and checking overflow

---

## 5) ProfileSection Migration Summary

### What changed
- `loadPostInteractions()` — URL changed from `/rora/main/posts/${key}/interactions` to `/rora/main/content/${key}/interactions`; response reading updated to handle `{ interactions: [...] }` shape (with fallback to `{ payload: [...] }`)
- Like actors fetch — URL changed to `/content/${key}/likes`; response reading updated for `{ likes: [...] }` shape
- `togglePostLike()` — URL changed to `/content/${key}/like`; response reading updated to read `res.data` directly (V1 returns `{ liked, likeCount }` without payload wrapper)
- `submitCommentDraft()` — URL changed to `/content/${postId}/interaction`

### What was preserved
- `normalizePostInteractions()` — unchanged, handles both legacy RPC shapes and new contract shapes via its defensive field resolution
- `resolveInteractionType()` / `resolveInteractionActor()` — unchanged, compatible with new `{ interactionType: "comment", user: {...} }` shape
- Profile timeline source (`GET /rora/main/profile/:userId`) — unchanged, still returns content items from `rora_posts` directly
- All UI behavior (dropdown comments, inline reply, like counts, threaded replies) — unchanged

---

## 6) Legacy Sealing/Removal Actions

### Routes delegated to mainContentService (reduced drift)
| Legacy Route | Now Delegates To |
|---|---|
| `GET /posts/:postId/interactions` | `mainContent.getInteractions` |
| `GET /posts/:postId/likes` | `mainContent.getLikeActors` |
| `POST /posts/:postId/like` | `mainContent.toggleLike` |
| `POST /posts/:postId/interaction` | `mainContent.createInteraction` |

### Routes kept with original handler (no active consumer change needed)
| Route | Handler | Reason |
|---|---|---|
| `POST /upload` | `feed.post` | Different creation shape (legacy media payload); composer migration is a future pass |
| `GET /posts` | `feed.fetchPosts` | Uses RPC for ranking; no active MainShell consumer; future replacement with `/content/list` |

### Legacy files identified for future removal
- `MainOverlayLayer.jsx` — not mounted
- `getMainPayload.jsx` — never used
- `pages/Feed.jsx`, `pages/Posts.jsx`, `pages/Tweets.jsx`, `pages/Comments.jsx`, `pages/Reply.jsx`, `pages/Post.jsx`, `pages/Tweet.jsx` — orphaned
- Shell routes (`/shell/*`) — duplicate of main routes, no frontend consumer

### Security posture
- All `/content/*` routes are behind `requireAuth` middleware
- All legacy `/posts/*` routes remain behind `requireAuth`
- No unauthenticated post creation route exists
- Shell routes remain active but auth-protected

---

## 7) Risks/Unknowns and Next Follow-ups

### Risks
- **RPC `all_posts_with_users_and_likes`** — still used by `GET /posts` (feedService.fetchPosts). This RPC returns a non-normalized shape and does not support cursor pagination. When `GET /posts` is retired, this RPC can be deprecated.
- **Profile endpoint content fetch** — `GET /profile/:userId` fetches content directly from `rora_posts` with its own `toProfileContentItem()` mapping. This is separate from mainContentService but consistent (both read `rora_posts` with `verse_type IS NULL`). Could be unified in a future pass.

### Next follow-ups
1. **Composer UI (Codex)** — build new composer using `POST /content/create`
2. **Feed migration** — replace `GET /posts` (RPC-based, no cursor) with `GET /content/list` in any remaining surfaces
3. **Legacy cleanup** — remove orphaned frontend files, shell routes
4. **Profile endpoint unification** — optionally have profile route call `mainContentModel.listContent` for content section

---

## 8) Codex Handoff

### Endpoints for the new composer UI
| Action | Method | Endpoint | Notes |
|--------|--------|----------|-------|
| Create post | POST | `/rora/main/content/create` | Multipart form-data; fields: `postType`, `textContent`, `caption`, `hashtags`, `visibility`; file field: `media` (array) |
| Create tweet | POST | `/rora/main/content/create` | Same endpoint; set `postType: "tweet"`, include `textContent` |
| List user content | GET | `/rora/main/content/list?authorUserId=X&limit=20` | For profile timeline |
| Browse all content | GET | `/rora/main/content/list?limit=20&before=cursor` | For feed browsing |

### Constraints
- **File size:** Server uses multer defaults (no explicit limit configured in mediaUpload.js — relies on multer/Supabase limits)
- **Supported media types:** image/jpeg, image/png, image/webp (guessExt in mediaUpload.js); server accepts any file multer passes through
- **Tweet text:** Required for `postType: "tweet"` (400 error if empty)
- **Post type:** Must be `"post"` or `"tweet"` (400 error otherwise)
- **Auth:** All endpoints require active session cookie (`requireAuth` middleware)
- **Response:** Create returns a single `MainContentRow` object (status 201)

---

End of report.
