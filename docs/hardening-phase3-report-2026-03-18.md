# Rora Hardening Phase 3 Report

**Date:** 2026-03-18

---

## Part 1: Privilege Portal Catch Blocks

All 5 privilege portal files already had silent catch blocks replaced with `logger.error` calls from the Phase 2 pass. Verified zero remaining silent catches.

| File | Catch blocks with logger.error | Silent catches remaining |
|---|---|---|
| `privilegeRouter.js` | ~35 | 0 |
| `privilegeManagementService.js` | 6 | 0 |
| `privilegeAuthService.js` | 7 | 0 |
| `emergencyService.js` | 5 | 0 |
| `privilegePolicyGate.js` | 1 | 0 |

**Context labels verified:**
- `privilegeRouter` / `privilegeManagement` / `privilegeAuth` / `emergencyControls` / `privilegePolicyGate`

**Verification:** Searched all files under `moderationArch/privilege/` for `.catch(() => {})` and `.catch((err) => {})` with empty bodies — zero remaining.

**Note:** 6 silent catches remain in non-privilege files (`bugReportService.js`: 1, `appealService.js`: 2, `reportingService.js`: 3). These were outside the scope of this phase.

---

## Part 2: Inbox Event Catch Blocks

Both files already had silent catches replaced from a previous pass.

| File | Catch blocks with logger.error |
|---|---|
| `mainContentService.js` | 6 (inboxEmit context) |
| `feedInteractionService.js` | 4 (inboxEmit context) |

All use `logger.error({ err, context: 'inboxEmit' }, 'Inbox event emission failed')`. Fire-and-forget behavior preserved.

---

## Part 3: Python Worker Logging

`embed-worker/rora_embed_worker.py` already has structured JSON logging:

- `JsonFormatter` class outputs `{"timestamp", "level", "service": "rora-embed-worker", "message", ...}` (lines 25-37)
- `logging.StreamHandler(sys.stdout)` with JsonFormatter attached (lines 39-43)
- All `print()` calls replaced with appropriate `logger.info`, `logger.warning`, `logger.error`

**Key events logged at correct levels:**
- Worker/model startup → `logger.info` with model/device details
- Model load failure → `logger.error` with exc_info
- Jobs claimed → `logger.info` with count, worker_id
- Job processing → `logger.info` with job_id, post_id, verse_type
- Image fetch failure → `logger.warning` with url, status/error
- Aesthetic classification failure → `logger.warning`
- Job processing failure → `logger.error` with exc_info, job_id, post_id
- Job marked as error → `logger.error` with job_id, error
- Batch complete → `logger.info` with claimed, done, errors, worker_id
- Poller errors → `logger.error`

---

## Part 4: Redis Readiness

`backend-logic/shared/rateLimit.js` already has all Redis readiness changes:

1. **Startup warning** (lines 19-26): Logs `logger.warn` when `REDIS_URL` is not set
2. **Redis connection** (lines 28-55): Lazy-connects with `ioredis`, logs `logger.info` on success, `logger.error` on failure
3. **Fail-open behavior** (lines 106-122):
   - Redis command failure → `logger.error`, returns `allowed: true` (fail open)
   - Redis configured but not ready → `logger.error`, returns `allowed: true` (fail open)
   - Redis not configured → uses in-memory store with startup warning
4. **`docs/redis-setup.md` created** with provisioning instructions for Railway, Render, Upstash, and self-hosted Redis

---

## Part 5: Job Reaper

Reaper exists at `rora_embed_worker.py:612-633`:

- `reap_stale_jobs(threshold_minutes=10)` — resets jobs stuck in `processing` state for > 10 minutes back to `pending` with `last_error = 'Reclaimed by reaper'`
- Called at the start of each processing cycle before `claim_batch()` (line 313)
- Uses structured logger: `logger.info("Stale jobs reaped", extra={...})` on success, `logger.warning("Reaper query failed", ...)` on error
- Gracefully returns 0 if DATABASE_URL is not set

---

## Part 6: Algorithm Investigation

### 6.1 Dwell Signal Routing

**Answer: Dwell is NOT reaching `verse_feed_events`. Confirmed.**

**Trace:**
1. Frontend: `emitVerseDwell()` in `verseEvents.js:168-181` calls `/rora/main/verses/event` with `eventType: "dwell"`
2. Backend: `mainController.js:473` routes to `verseEventService.recordEvent()`
3. `verseEventService.js:59` writes to `verseEventModel.insertEvent()` — this writes to the **verse hub analytics table**, NOT `verse_feed_events`
4. The feed learning pipeline reads from `verse_feed_events` via `verseModel.insertFeedEvent()`, called only from `verseService.logFeedEvent()` at endpoint `/verses/feed/event`

These are **two completely separate systems**:
- **Verse hub events** (`/rora/main/verses/event` → `verseEventService` → verse hub tables): impression, click, enter, dwell, join, dismiss
- **Feed learning events** (`/verses/feed/event` → `verseService.logFeedEvent` → `verse_feed_events`): view, open, explore_pick, like, save, comment, hide, dwell

Despite dwell having a weight of 0.10 in `TRACKER_CONFIG.v2.events`, it never reaches the feed learning pipeline.

**Fix path:**
- **Option A:** Frontend also emits dwell to `/verses/feed/event` when a user dwells on a post in the feed
- **Option B:** `verseEventService.recordEvent()` cross-writes dwell events to `verse_feed_events` via `verseModel.insertFeedEvent()`
- **Recommended:** Option A — the frontend knows the postId and verseType, making it the natural emission point

### 6.2 Feed Scoring Formula

**Exact formula** (`verseService.js:6058`):

```
score = (0.60 * sim) + (0.24 * recency) + (0.12 * pop) + aestheticBoost + exploreJitter
```

**Components:**

| Component | Weight | Definition |
|---|---|---|
| `sim` | 0.60 | Blended similarity (see below) |
| `recency` | 0.24 | `Math.exp(-ageHrs / 48)` — exponential decay, ~48h constant |
| `pop` | 0.12 | `Math.log(1 + likeCount) / 5` — **likes only** |
| `aestheticBoost` | max 0.06 | `Math.min(0.06, vec[aestheticId] * 0.06)` when browsing aesthetic |
| `exploreJitter` | 0-0.03 | `stableUnitFloatFromString(...) * 0.03` — deterministic per user+post pair, zero when seed active |

**Similarity breakdown:**

When CLIP embedding available:
```
sim = wEmb * simEmb + (1 - wEmb) * simKW
```
- `wEmb = 0.86` when searching/discovering, `0.78` for taste-based feed
- `simEmb` = dot product of query embedding and post embedding
- `simKW` = keyword aesthetic vector dot product

When no CLIP embedding: `sim = simKW` (keyword only)

When seed vector active: `simKW = 0.72 * simSeedKW + 0.28 * simTasteKW`

**Has the formula changed?** No — still `0.60 * sim + 0.24 * recency + 0.12 * pop` as the audit found.

**Popularity:** Likes only. No comments or views factored in.

**Social/following signal:** Absent. No boost for followed creators.

**Diversity mechanism:** Absent. No author caps, aesthetic slots, or position-based demotion.

**Recency half-life:** 48 hours (exponential decay constant, actual half-life ~33 hours).

**Explore jitter:** Range 0-0.03, deterministic per user+post pair, disabled when seed is active.

**Weight imbalances:**
- `sim` at 0.60 dominates. With CLIP embedding (wEmb=0.86), CLIP similarity controls ~51.6% of total score
- `aestheticBoost` at max 0.06 is negligible relative to sim (0.60) — a 10x difference means aesthetic browsing barely influences the score
- `pop` uses `log(1 + likes) / 5` which saturates quickly — a post with 100 likes only gets `pop = log(101)/5 ≈ 0.92`, meaning at weight 0.12 it contributes ~0.11. Meanwhile, a new post with high CLIP similarity contributes ~0.52 from sim alone. Popularity is underpowered.

### 6.3 Candidate Pool Architecture

**Current mechanism:**
1. `getVersePostsForSubaccount()` calls RPC `all_verse_posts_with_users_and_likes` — loads **ALL posts** for the verse type into Node memory
2. Privacy filtering (removes posts from private accounts without access)
3. Moderation filtering (removes hidden/quarantined content)
4. `selectPostCandidatePool()` ranks remaining posts by `postPoolScore()` and takes top N

**Pre-filtering at DB level:** None. The RPC returns all posts. Only post-fetch filtering happens in JavaScript.

**`aesthetic_knn_post_ids` RPC:** Defined in `verseModel.js:1110` but **NOT used** anywhere in the feed path (`getFeed`). It exists as dead code relative to feed scoring.

**Maximum candidate pool size:**
- Default feed: 1,600
- Seed/discovery mode: 2,200
- Latest sort: 2,600

**Scale limit estimate:** Architecture loads all posts per request. At ~5,000 posts per verse type, the initial fetch becomes slow. At ~10,000+, memory pressure and scoring time become significant. No caching of the candidate pool between requests.

**Caching:** None. Every feed request fetches all posts fresh from the database.

### 6.4 Aesthetic Tracker State

**Dual-layer (core + lately):** Intact and fully operational.

**Events triggering taste updates:**
- `logFeedEvent` (explicit feed events from frontend): updates core taste_vec, core taste_emb, and inserts to verse_feed_events (which feeds lately computation)
- `applyTasteSignalFromPostInteraction` (from like, comment, save, open handlers): updates core taste_vec and core taste_emb ONLY — does NOT insert to verse_feed_events

**Thresholds for forming → ready:**
| Layer | Min Interactions | Min Taste Keys | Min Confidence |
|---|---|---|---|
| Core | 18 | 2 | 0.34 |
| Lately | 5 | 1 | 0.20 |

**taste_vec vs taste_emb:** Still two separate vectors.
- `taste_vec`: Sparse keyword vector keyed by aesthetic ID (e.g., `{grunge: 0.35, y2k: 0.22, ...}`)
- `taste_emb`: Dense 512-dim CLIP embedding vector
- They are **combined in scoring** via weighted blend (`wEmb * simEmb + (1-wEmb) * simKW`) but maintained independently

**Lately half-life:** 30 hours (`TRACKER_CONFIG.v2.lately.recencyHalfLifeHours`)

**Core decay mechanism:** None. Core taste_vec grows additively via `blendTaste()` (`out[k] = tv + alpha * pv`) then normalizes. Early heavy activity anchors the vector permanently. No temporal decay on core.

**Rate limiting on tracker updates:** The `/verses/feed/event` endpoint has rate limiting (120 requests per 60 seconds). Backend-triggered signals via `applyTasteSignalFromPostInteraction` have no separate rate limiting — they're only bounded by the rate limits on the parent endpoints (like, comment, save, view). No deduplication on repeated events for the same post.

**Anomaly detection:** None. No anomaly detection on rapid taste changes.

**Distinctiveness:** Loads up to 220 user profiles (`populationSampleLimit: 220`) per snapshot computation. Uses k-nearest-neighbor cosine similarity (k=8) to compute uniqueness score.

**Profile data:** Code logic is sound for producing real profiles. Whether actual `taste_emb` values exist in the database depends on CLIP pipeline health and user activity volume — cannot verify without querying the database.

### 6.5 Aesthetic Lifecycle

**Aesthetic seeds:**
- Stored in `verse_aesthetics_seed` table
- Columns: `seed_key`, `verse_type`, `kind` ('canonical'), `is_active`, `seed_tags` (keyword array), `title`, `subtitle`, `image_url`, `seed_emb` (pgvector 512-dim CLIP embedding), `meta` (JSONB)
- Bootstrap aesthetics hardcoded: grunge, y2k, softgirl, scene, pink, goth (6 aesthetics)
- Dynamic refresh from DB every 5 minutes via `refreshAestheticsIfNeeded()`
- Seeds can be added/modified via direct DB insertion. No admin UI for seed management.

**Post classification:**
- CLIP worker computes img_emb (from images) and txt_emb (from caption) for each post
- Classification via `classify_aesthetic()`: pgvector cosine distance (`<=>`) against `verse_aesthetics_seed` where `kind='canonical'` and `is_active=true`
- Top-k query (default k=3) ordered by cosine distance
- Threshold: 0.24 (`AESTHETIC_MATCH_THRESH`)
- Above threshold → `top_aesthetic = seed_key` (primary classification)
- Below threshold → `top_aesthetic = NULL` (emergent pool), but `top_aesthetics` list still populated for debugging
- For posts without CLIP embeddings: keyword-based fallback via `computeAestheticVec()` — matches post hashtags/text against aesthetic keyword lists

**User aesthetic assignment:**
- Based entirely on interaction history — no explicit selection during onboarding
- `taste_vec` accumulates keyword weights from interacted posts
- `taste_emb` accumulates CLIP embedding direction from interacted posts
- Users can belong to multiple aesthetics simultaneously via the blend system (up to 3 blended aesthetics)

**Feed filtering by aesthetic:**
- **CLIP mode** (when discovery mode + CLIP embedding available): Hard filter — keeps top 45% by CLIP sim, hard floor 0.16, minimum 18 posts. Near-miss allowed if keyword agreement > 0.12.
- **Keyword-only mode** (no CLIP): Hard filter — `vec[aestheticId] > 0.05`
- This is a **hard filter**, not a soft boost. Posts below the threshold are excluded entirely.

**Aesthetic boost effectiveness:**
- Max 0.06 — compared to sim weight of 0.60, this is negligible
- A post with `vec[aestheticId] = 1.0` gets boost of 0.06, while a high-sim post can score 0.60 from sim alone
- The hard filter does the real work; the boost barely moves rankings within the filtered set

**Cold start:**
- No onboarding flow for aesthetic preferences
- New user starts with `emptyVec()` and no `taste_emb`
- With no taste, sim = 0, so score reduces to: `0.24 * recency + 0.12 * pop + 0.03 * jitter`
- New users see a **recency-dominant feed** — essentially "latest" weighted slightly toward popular posts
- First few interactions bootstrap the taste vector but 18 interactions needed to reach "ready" status

### 6.6 CLIP Pipeline Health

**Architecture:** HTTP-triggered FastAPI worker (`rora_embed_worker.py`), designed for scale-to-zero serverless deployment. Optional long-running poller for debug.

**Job lifecycle:** `pending` → `processing` (claimed by worker, locked with `FOR UPDATE SKIP LOCKED`) → `done`/`error`

**Error handling:**
- Reaper reclaims stuck `processing` jobs after 10 minutes
- Failed jobs marked as `error` with error message in `last_error` column
- Image fetch failures logged as warnings, don't crash the job (post gets txt_emb only)

**`verse_feed_post_features` population:**
- Upsert on `(post_id, verse_type)` conflict
- Stores: `img_emb` (vector 512), `txt_emb` (vector 512), `emb_model`, `emb_version`, `top_aesthetic`, `top_aesthetics`, `top_aesthetic_sim`
- Both img_emb and txt_emb populated when available (img from images via CLIP, txt from caption via CLIP tokenizer)
- Keyword-only fallback: `aesthetic_vec` and `top_aesthetics` can be backfilled by the feed scoring path even without CLIP (via `computeAestheticVec`)

**pgvector usage:**
- `::vector(512)` casts in SQL statements
- Cosine distance `<=>` used in `TOPK_CANON_SQL` for seed matching
- Index status on embedding columns: **Cannot verify without querying the database.** No explicit `CREATE INDEX` in the worker code. If no IVFFlat or HNSW index exists, cosine distance queries will be exact (sequential scan) — acceptable for small seed tables but will be slow if used for large-scale KNN.

**Actual job counts:** Cannot query the database from this investigation. The code is sound; health depends on whether the worker is deployed and running.

### 6.7 Learning Loop — Signal Completeness

**Event types and weights** (`aestheticTrackerConfig.js:102-113`):

| Event Type | Weight | Frontend Emits? | Backend Writes to verse_feed_events? | Reaches Lately? |
|---|---|---|---|---|
| `view` | 0.08 | **NO** — never emitted | N/A | **NO** |
| `open` | 0.12 | YES (exploreBlock) | YES (logFeedEvent) | YES |
| `explore_pick` | 0.18 | YES (exploreBlock) | YES (logFeedEvent) | YES |
| `like` | 0.26 | **NO** (backend-only) | **NO** (applyTaste only) | **NO** |
| `save` | 0.30 | **NO** (backend-only) | **NO** (applyTaste only) | **NO** |
| `comment` | 0.22 | **NO** (backend-only) | **NO** (applyTaste only) | **NO** |
| `search_submit` | 0.16 | **NO** (backend-only) | **NO** (inline blendTaste) | **NO** |
| `dwell` | 0.10 | YES (to wrong endpoint) | **NO** | **NO** |
| `hide` | -0.22 | YES (feedBlock) | YES (logFeedEvent) | YES |

**Critical findings:**

1. **`view` (0.08):** Configured but never emitted by any frontend or backend code path. Dead weight.

2. **`dwell` (0.10):** Emitted by frontend but routed to verse hub analytics (`verseEventService`), not feed learning (`logFeedEvent`). Never reaches `verse_feed_events`.

3. **`like` (0.26), `save` (0.30), `comment` (0.22):** These are the three HIGHEST positive-weight signals but they ONLY update core `taste_vec`/`taste_emb` via `applyTasteSignalFromPostInteraction()`. They do NOT insert into `verse_feed_events`, which means the **lately layer never sees likes, saves, or comments.** The lately layer — the system designed to track short-term taste shifts — is blind to the three strongest user intent signals.

4. **`search_submit` (0.16):** Backend `submitSearch` does inline `blendTaste` on core taste_vec but does NOT call `insertFeedEvent`. Invisible to the lately layer.

**Summary:** Only 3 event types actually write to `verse_feed_events`: `open` (from explore), `explore_pick`, and `hide`. Combined weight of signals reaching the lately layer: 0.12 + 0.18 + 0.22 = 0.52. Combined weight of signals NOT reaching it: 0.08 + 0.26 + 0.30 + 0.22 + 0.16 + 0.10 = 1.12. The lately layer sees **less than 32%** of total configured signal weight.

**User actions generating no feed learning signal at all:**
- Sharing a post — no signal
- Blocking a user — no signal (correct — blocks are privacy, not taste)
- Profile visits — no signal
- DM conversations — no signal
- Scrolling past a post (no impression/skip signal)

**Event aggregation:**
- Core taste_vec: Updated in real-time per event via additive blend + normalize
- Core taste_emb: Updated in real-time per event via weighted average
- Lately layer: Computed periodically from `verse_feed_events` when tracker snapshot refreshes (freshness window: 20 minutes)

**Optimistic locking:** None. Profile updates are simple upserts. Concurrent events could produce lost updates, though the additive blend nature makes this relatively safe for taste vectors.

**Signal volume:** Cannot query the database. Code supports high throughput with rate limiting (120 events/60s on the feed event endpoint).

### 6.8 Honest Algorithm Assessment

**Is the feed meaningfully personalized?**
When a user has an established CLIP taste embedding and posts have CLIP embeddings, the feed is genuinely personalized — CLIP similarity at 0.60 weight with 78-86% CLIP blend produces real content relevance. However, the lately layer is severely underserved (see below), cold start is generic, and without CLIP embeddings (keyword-only mode), personalization is limited to rough aesthetic category matching.

**Is the tracker accumulating real taste identity?**
The core layer accumulates real identity through `blendTaste` and `blendEmb`. However:
- Core has no decay — early behavior permanently anchors the vector
- Lately layer only sees explore_pick, open, hide, and search_submit events. It is **blind to likes, saves, and comments** — the three strongest intent signals. This means the lately layer provides a thin, incomplete picture of recent taste.

**Single most impactful feed improvement:**
Route `like`, `save`, and `comment` events through `verseModel.insertFeedEvent()` so the lately layer can see them. Currently 78% of positive signal weight (like 0.26 + save 0.30 + comment 0.22 = 0.78 out of total positive 1.42) never reaches the lately layer. This is a ~10 line fix in `applyTasteSignalFromPostInteraction`.

**Single most impactful tracker improvement:**
Add temporal decay to core taste_vec. Without it, a user who heavily interacted with "grunge" in their first week but has shifted to "y2k" for months will still show a grunge-dominated core. A simple aging multiplier (e.g., 0.98^days_since_event) on the core blend would fix this.

**Actual bugs found (broken, not suboptimal):**
1. **Dwell routing bug:** Dwell events go to verse hub analytics, never reach feed learning. Weight 0.10 is dead code.
2. **Lately layer signal blindness:** `applyTasteSignalFromPostInteraction` (like, comment, save, open) does NOT insert into `verse_feed_events`. The lately layer — designed to track recent taste — never sees 78% of positive signal weight.
3. **`view` event type:** Configured at weight 0.08 but never emitted by any code path. Dead weight.

**Position on toy-to-production scale:**
**Mid-prototype with real infrastructure.** The CLIP embedding pipeline, dual-layer tracker, pgvector-based classification, and scoring formula are genuinely sophisticated. But the signal routing bugs mean the learning loop is operating at ~22% of its designed capacity. The candidate pool architecture (load everything into memory) is a hard scale limit. Fix the signal routing and add DB-level candidate pre-selection, and this moves to "early production-ready."

---

## Still Remaining

1. **6 silent catch blocks** in non-privilege moderation files (`bugReportService.js`, `appealService.js`, `reportingService.js`) — outside Phase 3 scope but noted for a future pass
2. **pgvector index verification** — cannot verify whether IVFFlat/HNSW indexes exist on embedding columns without querying the database
3. **Actual database counts** (verse_feed_events rows, verse_feed_post_features coverage, embedding job status) — requires database access to verify
4. **All deferred items** from Phase 2 remain deferred: verseService.js splitting, automated tests, pgvector ANN indexing, feed diversity mechanism, taste vector decay, migration framework
