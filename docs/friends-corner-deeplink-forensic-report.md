# Friends-Corner Deep-Link Forensic Report

Date: 2026-03-05
Author: Codex handoff
Scope: Main Feed -> Friends Corner click -> Profile deep-link behavior (post vs tweet)

## 1) Problem Statement
When clicking activity rows in Feed Section's Friends Corner:
- Tweet rows should open target profile and scroll to that tweet in content timeline.
- Post rows should open target profile and automatically open the right-side "Posts" renderer panel (same outcome as manually clicking a post in Profile content stream).

Observed regression:
- Clicking some Friends Corner post rows opened the profile but did **not** switch into posts mode, so right rail stayed hidden (or stayed as regular profile stream).
- This produced the exact mismatch shown by user screenshots:
  - Actual: left profile stream only (no post-focus right panel)
  - Expected: right panel open with focused post card stack

## 2) UX Contract (Expected Behavior)
### 2.1 Friends Corner click contract
1. Click friend row post item in Feed.
2. App navigates to profile target.
3. Profile enters `friendsPanelMode = "posts"`.
4. `focusedPostId` set to clicked post id.
5. Right panel appears (for non-self profiles only in post mode).
6. Focused post appears first in right panel.

### 2.2 Tweet click contract
1. Click friend tweet item in Feed.
2. App navigates to profile target.
3. Profile remains content stream mode (not posts panel).
4. App scrolls to tweet card with matching post id.
5. No unrelated post-card highlight should flash.

## 3) Architecture Flow (Cold-Start Context)

## 3.1 Backend friend row payload source
File: `backend-logic/roraArch/services/friendsCornerService.js`
- Endpoint: `GET /rora/main/friends-corner/:friendId/posts`
- Returns each row with:
  - `postId`
  - `text`
  - `mediaUrl` (first media extracted)
  - `type` (`rora_posts.post_type`)
  - `createdAt`, `likeCount`, `commentCount`

Relevant lines:
- select with `post_type`: around lines 166-167
- map to response with `type` + `mediaUrl`: lines 192-200

Important constraint:
- `mediaUrl` is derived by first-media extraction helper. If extraction fails for a valid post media shape, `mediaUrl` can be empty even when row is a real post.

## 3.2 Feed-side intent emission
File: `rora-frontend/src/main/sections/FeedSection.jsx`
- Handler: `openFriendPost(...)` around lines 1150+
- Emits intent via `pushInboxFocusIntent(...)` and then calls `openProfileForUser(...)`.
- Intent payload includes:
  - `surface: "profile"`
  - `profileUserId`
  - `mode: "content"`
  - `navTarget.postId`
  - `focusTarget.entityType` (`post` or `tweet`)

Current classification logic (latest patch):
- `isTweetType = post_type includes "tweet"`
- `isPostType = post_type includes "post" or "media"`
- `entityType = tweet` if tweet type
- else `post` if post type or media exists
- else fallback tweet

Also passes `navTarget.postType` for downstream diagnostics.

## 3.3 Global navigation context
File: `rora-frontend/src/main/MainContext.jsx`
- `pushInboxFocusIntent(...)` stamps token + createdAt.
- `openProfileForUser(...)` sets `profileTargetUserId` and active section `profile`.

This means profile receives both:
- a target user route switch
- an inbox focus intent to consume

## 3.4 Profile intent consumption
File: `rora-frontend/src/main/sections/ProfileSection.jsx`
- Focus effect starts around line 1100.
- Parses `focusTarget.entityType`, `postId`, comment ids, etc.
- Determines:
  - `isTweetFocus`
  - `isPostFocus`

Behavior branch:
- If post-focus:
  - set `friendsPanelMode("posts")`
  - set `focusedPostId(postKey)`
- If tweet-focus:
  - `setFocusedPostId(null)`
  - `setFriendsPanelMode("friends")`
  - paginates/scrolls to target tweet node in timeline.

Panel visibility gate:
- `isPostsMode = friendsPanelMode === "posts"`
- `showFriendsPanel = isPostsMode || isSelf`
- For non-self profile, panel only appears when `isPostsMode` is true.

Relevant lines:
- mode gate: 1548-1550
- aside render: around 2299+

## 4) Why the Regression Happened
Primary regression chain:
1. We fixed an earlier bug where tweet clicks caused wrong post highlight.
2. That introduced stricter tweet/post inference logic during friends-corner click handling.
3. Some rows were misclassified as tweet due over-reliance on missing `mediaUrl` fallback despite being actual post types.
4. Profile therefore received `entityType: "tweet"` and intentionally stayed in friends mode.
5. Since `showFriendsPanel` for outsiders depends on posts mode, right panel remained hidden.

Observed symptom matched exactly:
- Profile opened correctly (routing works)
- Right post panel did not open (classification/state branch failed)

## 5) Current Fix Applied
Frontend fix in `FeedSection.jsx`:
- Updated `openFriendPost` entity type inference to prioritize backend `post_type` semantics before media presence.
- Explicitly added `navTarget.postType` for better debugging/context.

Profile behavior kept:
- Tweet deep links do not force posts panel.
- Post deep links do force posts panel.

Additionally retained tweet-scroll hardening:
- For tweet focus, Profile now attempts append pagination while searching for target `data-post-key` before final scroll attempts.

## 6) Residual Risk Areas
1. Backend `post_type` vocabulary drift:
- If backend emits unexpected type labels not containing `tweet`/`post`/`media`, client fallback may still misclassify.

2. Media extraction mismatch:
- `mediaUrl` can still be empty for some media payload shapes.
- This is less critical now, but still impacts fallback path.

3. Post not in first profile content page:
- Post focus currently assumes target post likely appears in loaded profile content set.
- Tweet path has explicit append scanning now; post path does not aggressively append-scan before rendering posts rail.

4. Race conditions between target profile reset effect and focus effect:
- Profile has reset effect on `targetUserId` that sets panel back to friends mode.
- Focus effect should re-assert posts mode for post intents, but edge timing can still be brittle under slow async/state churn.

## 7) Diagnostic Checklist For Deep Agent
If issue reproduces again, instrument in this order:
1. Feed click side (emit): log post row payload
- `postId`, `type`, `mediaUrl`, computed `entityType`

2. Intent payload:
- Full `pushInboxFocusIntent` object including `profileUserId`, `focusTarget.entityType`, `navTarget.postType`

3. Profile consume side:
- `requestedProfileUserId`, `targetUserId`, `focusEntityType`, `postKey`, `isPostFocus`, `isTweetFocus`
- resulting state writes: `friendsPanelMode`, `focusedPostId`

4. Render gate:
- evaluate `isPostsMode`, `isSelf`, `showFriendsPanel` just before render

5. Data availability:
- `contentPosts` ids
- `focusedPostId`
- whether selected focused post exists in `contentPosts`

## 8) Hardening Recommendations
1. Backend contract improvement (preferred):
- Add explicit `contentKind` for friends-corner posts endpoint (`post` vs `tweet`) so frontend never infers.

2. Profile post-focus parity with tweet-focus:
- If `focusedPostId` not found in current `contentPosts`, perform append pagination loop until found or no cursor.

3. Stabilize intent handling with per-token lifecycle trace:
- Mark stages: emitted -> profile-target matched -> state-applied -> node-found -> scrolled.

4. Make panel visibility less brittle for focused external profiles:
- Optional short-lived `showFriendsPanel` while resolving a valid post focus, even before post list materializes.

## 9) Reproduction Script
1. Open Feed section.
2. Expand any friend row in Friends Corner.
3. Click a media/post row.
4. Expected:
- profile opens target user
- right panel opens in posts mode
- clicked post is top focused card

5. Click a tweet row.
6. Expected:
- profile opens target user
- content timeline scrolls to tweet card
- no unrelated post highlight flash

## 10) Status Snapshot
At report time, code contains:
- Post/tweet type-priority classification fix in Feed intent emitter.
- Tweet deep-link pagination + scroll search in Profile.
- Posts panel gate unchanged (`isPostsMode || isSelf`) and therefore fully dependent on correct post classification/intention.
