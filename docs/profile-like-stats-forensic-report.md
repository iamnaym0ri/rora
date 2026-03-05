# Profile Like/Reply Stats Fallback Forensic Report

## 1) Executive Summary

The user-facing bug is:

- In Profile -> focused post cards (right panel posts renderer), the like sentence still falls back to count-only text such as:
  - `1 person liked your post`
  - `2 people liked your post`
- This means the app is **not receiving resolved liker actor identities** (display names) at render time for those posts.

This fallback is deliberate in code, but it should only appear when actor identities are unavailable.  
Your requirement is that when identities are available, we must always render scenario-based sentences using display names.

The current system has two data paths for likes:

1. Primary: `/rora/main/posts/:postId/interactions` -> parsed into likes/comments.
2. Secondary fallback: if likes list is empty but `likeCount > 0`, call `/rora/main/posts/:postId/likes` to fetch liker actors.

If both fail to produce liker actors, UI correctly falls back to `N person/people liked ...`.

Given the screenshot, that is exactly what is happening in production for those posts.

---

## 2) Canonical Product Rules (Source of Truth)

This section states the expected behavior exactly, so a deep model can validate implementation fidelity.

### 2.1 Post like sentence rules

Use **displayName**, not username.

If viewer liked:

1. Viewer only:
   - `You liked your post` (self profile)
   - `You liked the post` (other profile)
2. Viewer + 1 person:
   - `You and {X} liked your/the post`
3. Viewer + 2 people:
   - `You, {X} and {Y} liked your/the post`
4. Viewer + >2 people:
   - `You, {X} and {N} others liked your/the post`
   - sentence becomes expandable/clickable, dropdown reveals remaining names

If viewer did NOT like:

1. 1 person:
   - `{X} liked your/the post`
2. 2 people:
   - `{X} and {Y} liked your/the post`
3. >2 people:
   - `{X}, {Y} and {N} others liked your/the post`
   - sentence becomes expandable/clickable, dropdown reveals remaining names

No likes:

- `No likes yet.`

### 2.2 Name visibility and clickability

- Render displayName publicly.
- If account is public, name is clickable to open profile.
- If account is private, name is not clickable.

### 2.3 Hidden names dropdown behavior

- Only appears for `... and N others ...` cases.
- Has a thin search input.
- Filters display names live.
- `No matches.` when nothing matches.

### 2.4 Perspective wording

- Self profile: `your post` / `your tweet`
- Other user profile: `the post` / `the tweet`

### 2.5 Tweet reply sentence

- Same sentence-shaping pattern as likes, but verb is `replied to`.
- Reply stat line is clickable when replies exist and reveals thread.

---

## 3) Where This Logic Lives (Code Map)

### Frontend

- `rora-frontend/src/main/sections/ProfileSection.jsx`
  - `formatLikeSentence(...)`
  - `formatTweetReplySentence(...)`
  - `normalizePostInteractions(...)`
  - `loadPostInteractions(...)`
  - focused posts render block (`likeSummary.text`)

### Backend

- `backend-logic/roraArch/mainController.js`
  - route mount for `/rora/main/posts/:postId/likes`
- `backend-logic/roraArch/services/feedService.js`
  - `getPostLikeActors(...)`
- `backend-logic/roraArch/models/feedModel.js`
  - `getLikeActorsForPost(...)`
- `backend-logic/shared/sharedModels.js`
  - direct `rora_post_likes` select + join to `rora` and `user_profiles`

---

## 4) Current Decision Flow in UI

For a focused post card:

1. Load interactions:
   - `GET /rora/main/posts/:postId/interactions`
2. Parse rows:
   - determine row type (like/comment)
   - build `likes[]` actors + comment graph
3. If `likes.length === 0 && likeCountHint > 0`:
   - `GET /rora/main/posts/:postId/likes`
   - use those actors as likes list
4. Build sentence:
   - `formatLikeSentence({ likes, fallbackCount, ownerPerspective })`
5. If no actors but count exists -> fallback text:
   - `1 person liked ...` / `2 people liked ...`

This fallback is exactly what appears in the screenshot, therefore:

- actor list was empty at sentence render time.

---

## 5) Why Screenshot Proves Fallback Path

Observed:

- `2 people liked your post`

This phrase is generated only by fallback branch where:

- `likes[]` is empty
- `fallbackCount > 0`

Therefore this is not a formatting bug. It is a **data-shape/data-source failure** for liker actors.

---

## 6) Ranked Root-Cause Hypotheses

## 6.1 Most likely: `/posts/:postId/likes` is failing or returning empty in production

Reasons:

- If interactions payload does not include like actors, UI depends on this new endpoint.
- Endpoint failure is swallowed in frontend catch, then UI silently falls back to count text.

Signals to confirm:

- Network tab: `/rora/main/posts/:id/likes` returns 404/500/empty payload for affected post.

## 6.2 Very likely: Supabase RLS mismatch on direct table reads

Important architectural detail:

- Backend Supabase client uses `SUPABASE_ANON_KEY` (not service role) in:
  - `backend-logic/shared/db.js`

New likes endpoint uses direct table reads:

- `.from("rora_post_likes").select(...)`

If `rora_post_likes` RLS is restrictive for anon role, this can return error or no rows in production even when likes exist.

This would produce exactly the observed fallback.

## 6.3 Possible: backend deployment mismatch / stale backend pod

- Frontend deployed, backend route not deployed/restarted.
- New route missing -> 404 -> fallback.

## 6.4 Possible: interactions RPC omits likes for profile posts

- `get_interactions_for_post` may be comments-centric in this environment.
- If likes omitted there and `/likes` fallback fails, fallback sentence appears.

---

## 7) Deep Model Investigation Playbook (Deterministic)

Run these checks in order.

### Step A: Confirm runtime routes and versions

1. Hit health endpoint and confirm backend build timestamp/commit if available.
2. Verify server contains:
   - `/rora/main/posts/:postId/likes` route.

### Step B: Browser Network inspection on one broken post

For a post showing `N people liked ...`:

1. Capture `postId`.
2. Inspect:
   - `GET /rora/main/posts/{postId}/interactions`
   - `GET /rora/main/posts/{postId}/likes`
3. Record:
   - HTTP status
   - response payload length
   - error body if non-200

Interpretation:

- If `/likes` 404 -> backend route not live.
- If `/likes` 500 -> server/DB query failure.
- If `/likes` 200 + empty while `like_count > 0` -> data source or RLS issue.
- If `/likes` returns actors but UI still fallback -> frontend parse/merge regression.

### Step C: Backend server logs

Check for:

- `getPostLikeActors:` errors in `feedService`.

### Step D: Data-layer truth validation

For one affected post ID:

1. Query `rora_posts.like_count`.
2. Query `rora_post_likes` rows for that post.
3. Join to user/profile to ensure actor rows are resolvable.

If like rows exist but endpoint returns empty, investigation should focus on:

- RLS policies
- key/role used by backend client
- table name/schema correctness

### Step E: Frontend fallback diagnostics

Temporarily instrument:

- log when fallback branch is used with:
  - postId
  - likeCountHint
  - likes actor count
  - `/likes` response status/count

This isolates whether failure is network, backend, or parse.

---

## 8) Why “Push Done” But Still Broken Is Plausible

A push alone does not guarantee runtime parity.

Common reasons:

1. Frontend deployed, backend not deployed.
2. Backend deployed but old container still serving.
3. Backend deployed but `/likes` endpoint blocked by DB policy.
4. ENV mismatch (e.g., anonymous key policy behavior differs across environments).

Given current code, the UI will quietly degrade to fallback text in all those cases.

---

## 9) Recommended Durable Fix Direction

Best long-term approach:

1. Move liker-actor retrieval into a DB RPC used by backend (security-definer style), consistent with existing architecture.
2. Or enrich existing `get_interactions_for_post` RPC to always include like actors.
3. Avoid direct table selects for sensitive tables when backend uses anon key.

Why:

- It removes silent RLS mismatches.
- Keeps one canonical source for interaction payload shape.
- Reduces split-brain between interactions and likes endpoints.

---

## 10) Acceptance Criteria to Close This Bug

For a post with known likes:

1. UI never shows `N person/people liked ...` if liker actors are available.
2. Sentence follows exact scenario rules using displayName.
3. `... and N others ...` becomes clickable only in required cases.
4. Search within hidden names works and shows `No matches.`.
5. Public names clickable, private names non-clickable.
6. Perspective wording:
   - self -> `your post`
   - other -> `the post`
7. Works after refresh and across both content and saved timelines where relevant.

---

## 11) Immediate Triage Checklist (Shortest Path)

1. Open one affected post in production.
2. Verify `/rora/main/posts/{id}/likes` in Network.
3. If non-200 or empty with nonzero `like_count`, treat backend data path as root cause.
4. Validate DB row existence in `rora_post_likes` for same post ID.
5. Fix backend retrieval path (route deployment and/or RLS/RPC approach).

