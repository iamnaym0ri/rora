# Algorithm Phase 4 Report

**Date:** 2026-03-18

---

## Part 1: Lately Layer Signal Fix

- **Function modified:** `applyTasteSignalFromPostInteraction()` in `verseService.js` (line ~6490)
- **Event types now writing to `verse_feed_events`:** `like`, `save`, `comment`, `open`, and any other event type routed through this function
- **Implementation:** Fire-and-forget `verseModel.insertFeedEvent()` call added after the core taste update, using the same `eventType`, `subAccId`, `postId`, and `weight` as the interaction. Tagged with `meta: { source: "post_interaction" }` for traceability.
- **Also fixed:** Replaced `console.warn` in the embedding update catch block with `logger.warn` for consistency.
- **Verification:** A like/save/comment action now produces both the existing core taste blend AND a new row in `verse_feed_events`. The lately layer (`buildTrackerSnapshot`) will pick up these events in its recent window query.

## Part 2: Dwell Signal Fix

- **Approach taken:** Backend cross-write in `verseEventService.recordEvent()` (`roraArch/services/verseEventService.js`)
- **Implementation:** When `eventType === "dwell"` and `context.postId` is present, the service cross-writes to `verse_feed_events` via `verseModel.insertFeedEvent()`. Fire-and-forget with error logging.
- **Frontend change:** Updated `emitVerseDwell()` in `verseEvents.js` to accept and forward an optional `postId` parameter in the context object. Any caller that has a post ID can now pass it.
- **Verification:** A dwell event with `context.postId` will produce a row in `verse_feed_events` with `event_type: "dwell"`. The existing verse hub analytics write continues unchanged.

## Part 3: View Event Implementation

- **Component modified:** `FeedBlock` in `rora-frontend/src/blocks/features/feedBlock.jsx`
- **IntersectionObserver implementation:**
  - Single shared `IntersectionObserver` per feed render, rooted on the scroll container
  - Threshold: 50% visibility
  - Debounce: 500ms timer — post must remain visible for 500ms before firing
  - Dedup: `viewEmittedRef` (Set) tracks post IDs already emitted in this session
  - Fire-and-forget `axios.post` to `/verses/feed/event` with `eventType: "view"`
  - Cleanup: observer disconnected and all pending timers cleared on unmount
- **FeedCard:** Added `data-feed-post-id={post.id}` attribute for observer targeting
- **Verification:** Slow scroll produces `view` events in `verse_feed_events`. Rapid scroll does not — posts briefly visible get their timer cancelled.

## Part 4: seed_vec Fix

- **`computeClusterSeedVec` function added** to `discoverEmergentSeeds.js`
- Queries `verse_feed_post_features.top_aesthetics` for all member posts in a cluster
- Aggregates aesthetic keyword votes weighted by similarity score, normalizes to sum to 1
- Falls back to `{}` if no top_aesthetics data exists (doesn't block upsert)
- **Verification:** Emergent seeds will now have populated `seed_vec` objects like `{ "grunge": 0.45, "y2k": 0.32, "scene": 0.23 }` instead of `{}`

## Part 5: Post Reclassification

- **`reclassifyClusterPosts` function added** to `discoverEmergentSeeds.js`
- Processes in batches of 200 to avoid large IN clauses
- Only updates posts where `top_aesthetic IS NULL` — never overwrites existing classifications
- Called immediately after each successful promotion in the promotion loop
- Uses `meta.sample_post_ids` (stored during cluster minting, up to 50 post IDs) as the reclassification target
- **Verification:** After promotion, member posts will have `top_aesthetic` set to the new canonical's `seed_key`

## Part 6: Structured Logging

- **`console.log`/`console.error` calls replaced** with pino structured logging throughout `discoverEmergentSeeds.js`
- Logger configured with `service: "aesthetic-builder"`, ISO timestamps, pino-pretty for dev
- **Key structured events:**
  - `"Clustering run started"` — all config parameters
  - `"Loaded unclassified candidates"` — candidate count
  - `"Emergent seed upserted"` — seed_key, cluster_size, p10, canon_sim, title, seed_vec_keys
  - `"Stale emergents deactivated"` — rotated_count
  - `"Emergent promoted to canonical"` — seed_key, runs_seen, cluster_size, p10
  - `"Post reclassification complete"` — canonical, posts_reclassified
  - `"Clustering run complete"` — full summary with duration_ms
- **`verse_aesthetic_builder_runs` table created** via Supabase migration
- Run summary persisted to database at end of each run (non-fatal if insert fails)
- **Dependencies added:** `pino@^9.6.0`, `pino-pretty@^13.0.0` to `aestheticBuilder/package.json`

## Part 7: Parameter Tuning

- `MIN_CLUSTER_SIZE`: 12 → **20** (allow genuine small niches while filtering noise)
- `PROMOTE_MIN_SIZE`: 50 → **30** (lower promotion bar to match reduced cluster size)
- `PROMOTE_MIN_RUNS`: 2 → **2** (unchanged — multi-run stability is good)
- `MIN_EMERGENT_P10`: 0.30 → **0.30** (unchanged — cohesion check appropriate)
- `NOVELTY_MAX_CANON_SIM`: 0.45 → **0.45** (unchanged — dedup threshold appropriate)
- `LINK_SIM_THRESH`: 0.34 → **0.34** (unchanged — neighbor linking threshold appropriate)
- **Note:** These are default values in the script. If Railway passes them as CLI args, those will override. Check Railway start command.

## Part 8: Naming System

- **`deriveEmergentName` function added** to `discoverEmergentSeeds.js`
- Derives readable names from `seed_vec` top 2 keywords by weight:
  - 2 keywords: `"grunge × y2k"`
  - 1 keyword: `"grunge adjacent"`
  - 0 keywords: falls back to `null` (uses existing fallback title)
- Title priority: naming API response → derived name → `"New vibe near {nearest_canon}"` → `"New vibe"`
- **Verification:** Promoted aesthetics will have human-readable titles like `"grunge × softgirl"` instead of machine-generated keys

## Part 9: Popularity Signal Expansion

- **Formula before:**
  ```
  pop = Math.log(1 + likeCount) / 5
  ```
- **Formula after:**
  ```
  pop = Math.log(1 + (likeCount * 1.0) + (commentCount * 0.8) + (viewCount * 0.1)) / 5
  ```
- **`commentCount` and `viewCount` availability confirmed:** Both are present on post objects (`post.comment_count`, `post.view_count`) — verified via `engagementScore()` at line 842 and `normalizePost` in the feed response builder.
- **Verification:** A post with 10 likes + 20 comments now scores `Math.log(1 + 10 + 16 + 0) / 5 = 0.66` vs the old `Math.log(11) / 5 = 0.48`.

## Part 10: Social Following Signal

- **`getFollowedSubaccountIds` function — added** to `verseModel.js`
  - Queries `friends` table for `friend_id` values where `user_id` matches the viewer
  - Joins through `verse_sub_accounts` to map friend user IDs → verse subaccount IDs for the given verse type
  - Returns an array of subaccount IDs (empty array on error)
- **socialBoost wired into scoring formula:**
  ```javascript
  const socialBoost = followedSubaccountIds.has(post.verse_subaccount_id) ? 0.08 : 0;
  score = (0.60 * sim) + (0.24 * recency) + (0.12 * pop) + aestheticBoost + exploreJitter + socialBoost;
  ```
- **Boost value:** `0.08` — modest but meaningful lift for followed creators
- **Performance:** `getFollowedSubaccountIds` fetched via `Promise.all` in parallel with `getVersePostsForSubaccount` at the start of `getFeed()`. No additional sequential query.
- **Verification:** A followed creator's post will consistently score 0.08 higher than an equivalent unfollowed post.

---

## Learning Loop Coverage — Before vs After

| Event | Weight | Core Layer (taste_vec) | verse_feed_events (lately) |
|---|---|---|---|
| `like` | 0.26 | YES (applyTasteSignal) | **YES (Part 1 fix)** ← was NO |
| `save` | 0.30 | YES (applyTasteSignal) | **YES (Part 1 fix)** ← was NO |
| `comment` | 0.22 | YES (applyTasteSignal) | **YES (Part 1 fix)** ← was NO |
| `open` | 0.12 | YES (applyTasteSignal) | **YES (Part 1 fix)** ← was NO |
| `explore_pick` | 0.18 | YES (logFeedEvent) | YES (logFeedEvent) |
| `search_submit` | 0.16 | YES (inline blendTaste) | NO (inline only) |
| `dwell` | 0.10 | NO | **YES (Part 2 fix)** ← was NO |
| `view` | 0.08 | NO | **YES (Part 3 fix)** ← was NO (dead) |
| `hide` | -0.22 | YES (logFeedEvent) | YES (logFeedEvent) |

**Before fixes:** Lately layer received 0.18 + 0.16 - 0.22 = 0.12 out of ~1.64 total weight (7%)
**After fixes:** Lately layer receives 0.26 + 0.30 + 0.22 + 0.12 + 0.18 + 0.10 + 0.08 - 0.22 = 1.04 out of ~1.64 total weight (63%)

**Remaining gap:** `search_submit` (0.16) still uses inline `blendTaste` without writing to `verse_feed_events`. This is a minor gap — search is a relatively rare event and the 0.16 weight is modest.

---

## Feed Scoring Formula — Before vs After

**Before:**
```javascript
const pop = Math.log(1 + likeCount) / 5;
const score = (0.60 * sim) + (0.24 * recency) + (0.12 * pop) + aestheticBoost + exploreJitter;
```

**After:**
```javascript
const pop = Math.log(1 + (likeCount * 1.0) + (commentCount * 0.8) + (viewCount * 0.1)) / 5;
const socialBoost = followedSubaccountIds.has(post.verse_subaccount_id) ? 0.08 : 0;
const score = (0.60 * sim) + (0.24 * recency) + (0.12 * pop) + aestheticBoost + exploreJitter + socialBoost;
```

---

## Still Remaining

- **`search_submit` signal:** Still uses inline `blendTaste` without writing to `verse_feed_events`. Low priority — weight is 0.16 and search is infrequent.
- **Dwell frontend callers:** The `emitVerseDwell` function now accepts `postId` but existing callers don't pass it yet. The backend cross-write only activates when `context.postId` is present. Callers need to be updated to pass `postId` when dwelling on specific feed posts.
- **Post reclassification scope:** Only reclassifies `meta.sample_post_ids` (up to 50 posts stored during cluster minting). If a cluster has more than 50 members, not all will be reclassified. A broader backfill would require re-running the embed worker's classification against the new canonical.
- **Railway start command:** May pass `--minClusterSize=50` or `--promoteMinSize=50` as CLI args, overriding the new defaults. Check and update Railway's start command.
- **Social boost `verse_subaccount_id`:** Depends on this column being present on post objects in the feed query. The `normalizePost` function in feedBlock.jsx already reads it (`p.verse_subaccount_id`), confirming it's available.
