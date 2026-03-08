# Rora Main Post Feature — End-to-End Forensic Analysis (Legacy to Rebuild Input)

Date: 2026-03-08  
Repository: `c:\Users\Joshua\projects\rora`  
Scope: Main post/tweet feature in Rora Main (frontend + backend + contracts + dependencies)

## 1) Executive Outcome

The Main post feature is currently split across two eras and one active shell:

1. Legacy Main-native create/read/interaction stack:
- Create: `POST /rora/main/upload`
- Read/interact: `GET /rora/main/posts`, `POST/GET /rora/main/posts/:postId/*`

2. New MainShell feed stack:
- `GET /rora/main/feed/joined-verses`
- `POST/GET /rora/main/feed/posts/:postId/*`
- `POST /rora/main/feed/share`

3. Aggregated profile stack:
- `GET /rora/main/profile/:userId` (content timeline source)
- Profile still calls legacy `/rora/main/posts/:id/*` interactions endpoints.

Critical truth: post/tweet creation UI is effectively orphaned in the active MainShell path. Legacy composer code exists, but it is not mounted by current app routing.

## 2) Runtime Truth Map (What Is Actually Live)

### 2.1 Active Main path
- `/app` -> [main.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main.jsx:24) -> [App.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/App.jsx:5) -> [MainShell.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/MainShell.jsx:1374)
- Main sections are switched by [MainContent.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/MainContent.jsx:9), which points to `FeedSection/MessagesSection/VersesSection/OverviewSection/ProfileSection`.

### 2.2 Legacy post UI is present but unwired
- Legacy composer/orchestration files still exist:
  - [MainOverlayLayer.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/MainOverlayLayer.jsx:20)
  - [getMainPayload.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/getMainPayload.jsx:6)
  - [Post.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/pages/Post.jsx:5)
  - [Tweet.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/pages/Tweet.jsx:5)
  - [Feed.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/pages/Feed.jsx:8)
- `MainOverlayLayer` is not imported by active MainShell path.
- `createPost` action is only referenced by MainOverlayLayer:
  - [postActions.js](c:/Users/Joshua/projects/rora/rora-frontend/src/main/actions/postActions.js:4)
  - [MainOverlayLayer.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/MainOverlayLayer.jsx:14)

Inference: current users in MainShell cannot access legacy Main post/tweet composer through the active UI.

## 3) Backend Endpoint Inventory (Post-Feature Relevant)

### 3.1 Legacy Main-native routes (still mounted)
Defined in [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:128):
- `POST /rora/main/upload` -> [feedService.post](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:57)
- `GET /rora/main/posts` -> [feedService.fetchPosts](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:114)
- `GET /rora/main/posts/:postId/interactions` -> [feedService.getPostInteractions](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:159)
- `GET /rora/main/posts/:postId/likes` -> [feedService.getPostLikeActors](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:286)
- `POST /rora/main/posts/:postId/interaction` -> [feedService.createPostInteraction](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:177)
- `POST /rora/main/posts/:postId/like` -> [feedService.togglePostLike](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:234)

### 3.2 V2 feed interaction routes
Defined in [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:137):
- `POST /rora/main/feed/posts/:postId/like`
- `GET /rora/main/feed/posts/:postId/interactions`
- `POST /rora/main/feed/posts/:postId/interaction`
- `POST /rora/main/feed/share`

Service: [feedInteractionService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedInteractionService.js:68)
- Explicitly documented as coexistence, not replacement, for legacy `/posts/*`:
  - [feedInteractionService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedInteractionService.js:8)

### 3.3 Joined-verse feed route (active feed source)
- `GET /rora/main/feed/joined-verses` -> [contentDeliveryService.getJoinedVerseFeed](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/contentDeliveryService.js:21)
- Mounted at [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:272)

### 3.4 Profile aggregated route (active profile source)
- `GET /rora/main/profile/:userId` at [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:494)
- Content items are mapped from `rora_posts` with:
  - `id, post_type, text_content, media, created_at, like_count, comment_count`
  - [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:663)
  - mapper: [toProfileContentItem](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:63)

## 4) End-to-End Data Flow: Legacy Main Post Feature

### 4.1 Create flow (`/upload`)
Frontend payload (legacy action):
- Tweet path: JSON `{ type: "tweet", tweet: text, user }`  
  Source: [postActions.js](c:/Users/Joshua/projects/rora/rora-frontend/src/main/actions/postActions.js:9)
- Media post path: multipart with `media[]`, `caption`, `hashtags`, `type`, `user`  
  Source: [postActions.js](c:/Users/Joshua/projects/rora/rora-frontend/src/main/actions/postActions.js:26)

Backend behavior:
- Reads `caption, hashtags, tweet, type`  
  [feedService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:62)
- Uploads files to Supabase bucket path `shell/posts/{userId}`  
  [feedService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:75)
- Persists via shared model insert logic with:
  - Main post: `post_type: "post"`, `verse_subaccount_id: null`, `media` object
  - Main tweet: `post_type: "tweet"`, `verse_subaccount_id: null`, `text_content`
  - hardcoded `visibility: "public"`
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:3)
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:9)
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:21)

### 4.2 Read flow (`/posts`)
- `fetchPosts` loads `all_posts_with_users_and_likes` RPC and applies optional friends-first sorting in memory:
  - [feedService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:119)
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:43)
- Returns `payload` (full list) and meta fields (`rankingMode`, `friendPostCount`, `totalPosts`):
  - [feedService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/feedService.js:139)

### 4.3 Interaction flow (`/posts/:id/*`)
- Interactions read via RPC `get_interactions_for_post`:
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:57)
- Create comment/reply via RPC `create_interaction`:
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:73)
- Like toggle via RPC `toggle_like`:
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:94)
- Like actor fallback endpoint reads `rora_post_likes` + joins `rora/user_profiles`:
  - [sharedModels.js](c:/Users/Joshua/projects/rora/backend-logic/shared/sharedModels.js:106)

## 5) Active Consumer Surfaces and Their Contract Needs

### 5.1 Main feed (`FeedSection`) does NOT consume legacy `/posts`
- Uses packet feed only (`/feed/joined-verses`):
  - [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:928)
- Packet model expectations include:
  - `packet.content.contentId/contentType`
  - `payload.actions` endpoints
  - `payload.mediaPresentation`
  - `enterVerseUrl`
  - Source hints: [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1259), [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1260), [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1292)

### 5.2 Profile (`ProfileSection`) still depends on legacy post interaction endpoints
- Loads profile content from aggregated profile route and normalizes post/tweet by `postType`:
  - [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:501)
- For each post, calls:
  - `GET /rora/main/posts/:id/interactions` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:1081)
  - fallback `GET /rora/main/posts/:id/likes` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:1087)
  - `POST /rora/main/posts/:id/like` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:1488)
  - `POST /rora/main/posts/:id/interaction` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:1565)
- Like/reply sentence logic is highly shape-sensitive:
  - `formatLikeSentence` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:176)
  - `formatTweetReplySentence` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:241)
  - `normalizePostInteractions` [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:332)

### 5.3 Friends Corner depends on Main-native posts
- Backend surfaces friend Main posts with `contentKind` (`post|tweet`) and counters:
  - [friendsCornerService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/friendsCornerService.js:194)
  - [friendsCornerService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/friendsCornerService.js:198)
- Feed deep-link logic consumes this contract:
  - [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1350)

### 5.4 Saved and Inbox also depend on post typing fidelity
- Saved contract needs stable `contentType` (`main_post`, `main_tweet`, etc.):
  - [savedContentService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/savedContentService.js:17)
- Inbox event type depends on `postType === "tweet"` vs post:
  - [inboxService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/inboxService.js:132)
  - [inboxService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/inboxService.js:182)

## 6) Outdatedness Assessment (How Outdated and Why)

### Critical

1. Composer path is effectively dead in active MainShell.
- Active path is MainShell sections, not legacy overlay scaffold.
- Legacy create action exists but is only reachable from unwired code.

2. Split-contract architecture causes drift.
- Main feed uses packet/V2 routes.
- Profile uses legacy `/posts/*` routes.
- Legacy and V2 interaction payloads differ in shape and semantics.

3. Legacy `/posts` feed endpoint has no cursor pagination contract.
- Full list retrieval and in-memory ranking is not scale-safe.

### High

4. Main create payload model is legacy and rigid.
- Upload path uses `media: { visualMedia, caption }` for post and separate `tweet` text for tweet.
- Hardcoded public visibility in write model.

5. Interaction parsing in profile is heuristic-heavy due inconsistent payload shape.
- UI infers interaction types from multiple fallback fields (`type/kind/action/is_like/...`).

6. Legacy shell mount still exposes compatibility routes with inconsistent auth posture.
- `/shell` remains mounted: [routes.js](c:/Users/Joshua/projects/rora/backend-logic/routes.js:7)
- Example: `/shell/upload` lacks `requireAuth` while service expects `req.user`.

7. RPC dependency opacity.
- Core behavior depends on DB RPCs not defined in this repository (`all_posts_with_users_and_likes`, `get_interactions_for_post`, `create_interaction`, `toggle_like`).
- No local SQL migration files were found for these functions.

### Medium

8. Creation validation is thin.
- No strict backend validation for tweet length/type enum/media requirements in `feedService.post`.

9. Legacy naming leaks (`shell/posts/...`) in current backend code path.
- Signals historical coupling and raises maintenance confusion.

## 7) Contract Gap: Legacy Main Post vs Current MainShell Architecture

### Current MainShell architecture wants
- Packet-native feed contracts (content packets with actions, nav, meta, media presentation).
- Deterministic cursor pagination.
- Explicit, normalized interaction payloads.

### Legacy Main post architecture provides
- Separate `post`/`tweet` branch payloads.
- RPC-dependent mixed row shape for interactions.
- Non-packet feed (`/posts`) and no native packet adapter.

Conclusion: rebuild is justified and should be treated as architectural replacement with compatibility adapters.

## 8) Required Data Contracts for Rebuild (to match current post/tweet architecture)

## 8.1 Canonical main-native content row (internal)

```json
{
  "id": 123,
  "authorUserId": 45,
  "postType": "post",
  "textContent": "optional text body",
  "media": [{ "url": "...", "kind": "image", "w": 1080, "h": 1350 }],
  "caption": "optional caption",
  "hashtags": ["a", "b"],
  "mentions": [],
  "visibility": "public",
  "verseType": null,
  "verseSubaccountId": null,
  "counters": {
    "likeCount": 0,
    "commentCount": 0,
    "shareCount": 0,
    "viewCount": 0,
    "saveCount": 0
  },
  "likedByMe": false,
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

Notes:
- `postType` must remain explicit and stable (`post|tweet`) because profile and inbox behavior branches on this.
- Tweet = text-first artifact; post = media-first artifact.

## 8.2 Feed packet adapter output (for MainShell feed compatibility)

Must satisfy [contentPacket contract](c:/Users/Joshua/projects/rora/backend-logic/roraArch/contracts/contentPacket.js:129):

```json
{
  "packetId": "main:main_post:123",
  "verse": { "verseKey": "main", "verseName": "Rora Main" },
  "content": {
    "contentId": "123",
    "contentType": "main_post",
    "subaccountId": null,
    "authorUsername": "user",
    "authorPfp": "..."
  },
  "packetType": "media",
  "renderVariant": "standard",
  "payload": {
    "text": "caption/text",
    "media": [],
    "mediaPresentation": { "mediaItems": [], "mediaCount": 0, "mediaMode": null, "carouselPages": [], "contentKind": null },
    "stats": { "likeCount": 0, "commentCount": 0, "viewCount": 0, "shareCount": 0, "saveCount": 0 },
    "actions": [
      { "key": "like", "endpoint": "/rora/main/feed/posts/123/like" },
      { "key": "comment", "endpoint": "/rora/main/feed/posts/123/interaction" },
      { "key": "save", "endpoint": "/rora/main/saved/toggle" },
      { "key": "share", "endpoint": "/rora/main/feed/share" }
    ]
  },
  "nav": { "verseKey": "main", "surface": "post_detail", "params": { "postId": 123 } },
  "meta": { "createdAt": "ISO", "cursor": "ISO|123", "feedCategory": "main", "fromFriend": false, "isSaved": false }
}
```

## 8.3 Profile content item output

Must satisfy `normalizeContentTimelineItems` input expectations:
- `id`
- `postType`
- `text`
- `media`
- `createdAt`
- `likeCount`
- `commentCount`

Source alignment:
- [mainController.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/mainController.js:63)
- [ProfileSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:499)

## 8.4 Interaction row output (profile compatibility)

To avoid heuristic parsing drift, standardize legacy and V2 interaction reads to:

```json
{
  "id": 99,
  "interaction_type": "comment",
  "text": "...",
  "created_at": "ISO",
  "parent_comment_id": null,
  "user": {
    "id": 45,
    "username": "user",
    "displayName": "User",
    "pfp": "...",
    "profile_visibility": "public"
  }
}
```

Like actor list (`/likes` fallback) should remain:

```json
{
  "userId": 45,
  "username": "user",
  "displayName": "User",
  "profilePicture": "...",
  "profileVisibility": "public",
  "likedAt": "ISO"
}
```

## 8.5 Friends Corner post summary output

Required fields per active consumer:
- `postId`
- `text`
- `mediaUrl`
- `type`
- `contentKind` (`post|tweet` authoritative)
- `createdAt`
- `likeCount`
- `commentCount`

Source alignment:
- [friendsCornerService.js](c:/Users/Joshua/projects/rora/backend-logic/roraArch/services/friendsCornerService.js:194)
- [FeedSection.jsx](c:/Users/Joshua/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1350)

## 9) Recommended Rebuild Direction (Architectural)

1. Introduce a single Main-native content domain service (new), then adapter routes.
- New canonical endpoints should serve create/read/interact with normalized contracts.
- Keep legacy `/upload` and `/posts/*` as compatibility wrappers during migration.

2. Unify interactions on one normalized shape.
- `feedInteractionService` already supports `verse_type = null` posts; leverage this to converge logic.

3. Add a packet adapter for main-native content.
- So Main feed can optionally include Main-native posts without separate renderer logic.

4. Reintroduce composer in active MainShell, not legacy overlay scaffolding.
- Place in MainShell/FeedSection with direct modern contracts.

5. Remove dead or hard-gate legacy UI files after migration stabilization.
- `MainOverlayLayer`, `getMainPayload`, legacy `pages/Feed/Post/Tweet`.

6. Hard deprecate `/shell` post routes after compatibility window.
- `/shell` should not remain a hidden alternative for content operations.

## 10) Rebuild Risks and Unknowns

1. DB RPC implementations are external to repo.
- Any migration must validate live SQL behavior for interaction RPCs and counters.

2. Existing profile and inbox expectations are stricter than they look.
- `postType` misclassification will break wording, reply behavior, and event typing.

3. Legacy data format variance exists in `media` and interaction rows.
- Adapters must normalize old rows for backward compatibility until cleanup completes.

## 11) Final Verdict

Your assessment is correct: the Main post feature is outdated enough that a near-rebuild is the right move.

It is not fully gone; backend + profile/friends dependencies still rely on it. But the active MainShell UI path has effectively dropped creation and moved feed rendering to a different architecture. The correct strategy is architectural unification with staged compatibility, not incremental patching of the legacy overlay system.
