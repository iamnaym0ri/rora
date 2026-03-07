# Verse Hub Recommender V1 Beta — Implementation Report

## 1. What V0 Was

V0 was a hardcoded heuristic engine:
- **4 verses** defined in `VERSE_CATALOG` (aesthetics, tech, anime, car)
- **Manual similarity** via `VERSE_RELATION_MATRIX` (hand-tuned floats)
- **Signals stored in settings JSON** (`intelligenceState.verseSignals` inside `rora_main_settings`)
- Scoring: weighted sum of related-use + friend-presence + direct-engagement + ecosystem-momentum + exploration + feedback
- Adding a new verse required code changes
- Feedback was gated by `VERSE_SET` — unknown verse types were rejected
- `verseLikeService` did NOT emit recommendation signals
- `OverviewSection` did NOT emit enter events when navigating to verses

## 2. What V1 Beta Is

V1 Beta is a data-driven, learning recommender:
- **DB-driven candidates** from `verse_metadata` (no hardcoded gate)
- **Learned similarity** via co-occurrence pair stats (replaces manual relation matrix)
- **Per-user taste vector** via tag weights (updated on every interaction)
- **Append-only event log** (`verse_hub_events`) + atomic aggregate tables
- **Explainable scoring** with per-verse breakdown and matched tags
- **Per-user snapshot caching** (45s TTL, invalidated on events)
- **Batch job** for daily global stats reconciliation + co-occurrence computation
- Adding a verse is data-only (insert into `verse_metadata`)

## 3. DB Migrations Applied

| # | Migration Name | Summary |
|---|---|---|
| 1 | `add_verse_metadata_v1_columns` | Added `is_public`, `is_enabled`, `tags` (jsonb) to `verse_metadata`; seeded tags for all 4 verses |
| 2 | `create_verse_hub_events` | Append-only event log with indexes on user_id, verse_key, created_at, event_type |
| 3 | `create_verse_user_verse_stats` | Per-user per-verse aggregate counters (PK: user_id, verse_key) |
| 4 | `create_verse_user_tag_weights` | Per-user taste vector over tags (PK: user_id, tag) |
| 5 | `create_verse_global_stats_daily` | Global daily momentum stats (PK: day, verse_key) |
| 6 | `create_verse_pair_stats_daily` | Co-occurrence similarity pairs (PK: day, verse_key_a, verse_key_b; CHECK a < b) |

## 4. New Tables

| Table | Purpose | Key Columns |
|---|---|---|
| `verse_hub_events` | Append-only event log for ALL verse interactions | id, user_id, verse_key, event_type, surface, context, created_at |
| `verse_user_verse_stats` | Fast scoring aggregates per user+verse | impressions, clicks, enters, joins, dismisses, likes + last_*_at timestamps |
| `verse_user_tag_weights` | User taste vector — learned tag preferences | user_id, tag, weight (-1 to 5 range) |
| `verse_global_stats_daily` | Global momentum per verse per day | day, verse_key, impressions/clicks/enters/joins/dismisses/likes |
| `verse_pair_stats_daily` | Co-occurrence between verse pairs per day | day, verse_key_a, verse_key_b, co_enter, co_join, co_like |

**Event Taxonomy:** impression, click, enter, join, dismiss, undismiss, like, unlike, dwell, return

## 5. New/Updated Endpoints

### New Endpoints

| Method | Route | Request | Response |
|---|---|---|---|
| POST | `/rora/main/verses/event` | `{ verseKey, eventType, surface?, context? }` | `{ ok, verseKey, eventType }` |

### Updated Endpoints (now emit V1 events internally)

| Route | Change |
|---|---|
| `POST /verses/join` | Now calls `recordEventSafe(join)` |
| `POST /verses/feedback` | Now calls `recordEventSafe(action)` |
| `POST /verses/like` | Now calls `recordEventSafe(like/unlike)` |
| `POST /verses/subaccounts/default` | Now calls `recordEventSafe(enter)` |
| `GET /verses/hub` | Response now includes `v1` metadata block |

### Hub Response V1 Fields

Each recommended verse now includes:
```json
{
  "score": 0.42,
  "breakdown": {
    "taste": 0.18,
    "similarity": 0.12,
    "social": 0.08,
    "momentum": 0.15,
    "explore": 1.0,
    "metaWeight": 0.06,
    "recency": 0.0,
    "feedbackPositive": 0.0,
    "dismissPenalty": 0.0
  },
  "reasons": ["Matches your interests: visual, social", "Trending on the platform this week"],
  "matchedTags": ["visual", "social"],
  "recommendationWeight": 1.0,
  "likeCount": 5,
  "memberCount": 12
}
```

Hub response includes `v1` metadata:
```json
{
  "v1": {
    "scoringModel": "v1-beta",
    "weights": { "taste": 0.22, "similarity": 0.18, ... },
    "penalties": { "dismiss": 0.30 },
    "candidateSource": "verse_metadata",
    "candidateCount": 4
  }
}
```

Buckets now include `explore`:
```json
{
  "buckets": {
    "likelyNext": [...],
    "friendRelevant": [...],
    "trending": [...],
    "explore": [...]
  }
}
```

## 6. Scoring Model Details

### V1 Score Formula

```
score(verse) =
  w_taste     * taste_similarity(user, verse)      [0.22]
+ w_sim       * co_occurrence_similarity(verse)     [0.18]
+ w_social    * friend_presence_and_activity(verse)  [0.16]
+ w_momentum  * global_momentum(verse)               [0.12]
+ w_explore   * exploration_bonus(verse)              [0.08]
+ w_meta      * log1p(recommendation_weight)          [0.06]
+ w_recency   * recency_decay(last_interaction)       [0.10]
+ w_feedback  * legacy_feedback_positive              [0.08]
- w_dismiss   * dismiss_penalty(verse)                [0.30]
```

### Feature Definitions

- **taste_similarity**: Dot product of user tag weight vector with verse tag vector, normalized by tag count
- **co_occurrence_similarity**: Weighted sum of co-enter/co-join/co-like pair stats between this verse and user's top 5 engaged verses
- **social**: Average of friend participation count (normalized) and friend recent activity (normalized)
- **momentum**: Weighted sum of global enters (0.4), joins (0.35), likes (0.15), clicks (0.1) in last 7 days
- **explore**: 1 if not joined, 0 if joined
- **metaWeight**: log1p(recommendation_weight) / log1p(5), clamped to [0,1]
- **recency**: Max of recency decay over last enter (30d), click (21d), like (30d)
- **feedbackPositive**: Legacy settings-based positive signal (transition period)
- **dismissPenalty**: Combination of dismiss recency decay (60%) + hidden flag (40%)

### Tag Weight Deltas (per event type)

| Event | Delta |
|---|---|
| click | +0.05 |
| enter | +0.12 |
| join | +0.30 |
| like | +0.20 |
| dismiss | -0.15 |
| unlike | -0.10 |
| undismiss | +0.05 |

## 7. Co-occurrence Similarity (replaces manual relation matrix)

V0 used `VERSE_RELATION_MATRIX` — a hand-tuned 4x4 matrix of floats.

V1 learns verse-to-verse similarity from real user behavior:
1. `verse_pair_stats_daily` tracks how often the same users interact with pairs of verses on the same day
2. Pairs stored in canonical order (a < b) to avoid duplicates
3. Batch job (`scripts/computeDailyStats.js`) aggregates from `verse_hub_events`
4. Similarity = co_enter * 0.4 + co_join * 0.4 + co_like * 0.2
5. User's top 5 engaged verses are used as "source" verses, and candidate similarity is computed against all of them

As user count grows, the co-occurrence matrix naturally captures real thematic relationships — no manual tuning needed.

## 8. Caching Approach

- **Per-user snapshot cache** in memory (Map)
- **TTL: 45 seconds**
- **Invalidation**: Cache is busted when `recordVerseSignal` is called for that user
- **Max entries**: 500 (older entries evicted on size check)
- **Stale-while-revalidate**: Not implemented (cold miss rebuilds fully)
- **Scope**: Single-instance in-memory (no Redis needed at current scale)

## 9. Verification Results

| Check | Status |
|---|---|
| All 6 backend modules import cleanly | PASS |
| Frontend build (Vite) succeeds | PASS |
| verse_metadata has is_public, is_enabled, tags columns | PASS |
| All 4 verses have seeded tags | PASS |
| verse_hub_events table created with indexes | PASS |
| verse_user_verse_stats table created with PK | PASS |
| verse_user_tag_weights table created with PK | PASS |
| verse_global_stats_daily table created with PK | PASS |
| verse_pair_stats_daily table created with PK + CHECK constraint | PASS |
| recordVerseSignal no longer gates on VERSE_SET | PASS |
| verseLikeService emits like/unlike events | PASS |
| joinVerse emits join events to V1 tables | PASS |
| recordFeedback emits events to V1 tables | PASS |
| setDefaultVerse emits enter events to V1 tables | PASS |
| Hub response includes v1 metadata + breakdown | PASS |
| Snapshot caching with 45s TTL + invalidation | PASS |
| Batch job script created | PASS |
| No new security advisories from changes | PASS |

## 10. Codex Handoff Section

### UI Changes Now Possible

1. **Breakdown badges**: Each recommended verse card can show taste/similarity/momentum/social badges explaining the score
2. **Matched tag chips**: Show which user interests matched this verse
3. **Explore bucket**: New "Explore something new" section alongside likelyNext/friendRelevant/trending
4. **Verse like count + member count**: Now available per verse card
5. **Recommendation weight indicator**: Admin-boosted verses can show a subtle indicator

### New Fields to Render

```
verse.breakdown.taste       → "Matches your taste"
verse.breakdown.similarity  → "Similar to verses you enjoy"
verse.breakdown.social      → "Friends are active here"
verse.breakdown.momentum    → "Trending this week"
verse.matchedTags           → Tag chips showing matched interests
verse.reasons[]             → Human-readable explanation strings
verse.likeCount             → Heart count
verse.memberCount           → Member count
```

### Frontend Instrumentation Needed

| Surface | Event | Current Status | Action Needed |
|---|---|---|---|
| VersesSection | impression (card shown) | NOT EMITTED | Add `POST /verses/event { eventType: "impression" }` when cards mount |
| VersesSection | click/enter/dismiss | EMITTED via /feedback | Already wired (dual-write to V1) |
| OverviewSection | enter (navigate to verse) | NOT EMITTED | Add `POST /verses/event { eventType: "enter", surface: "overview" }` before navigation |
| MessagesSection | enter (open look-into) | NOT EMITTED | Add `POST /verses/event { eventType: "enter", surface: "messages" }` before navigation |
| Search results | click (verse from search) | NOT EMITTED | Add `POST /verses/event { eventType: "click", surface: "search" }` on search result click |
| Any verse entry | dwell (time in verse) | NOT IMPLEMENTED | Optional: track time and send dwell event on exit |

## 11. Known Limitations of V1 Beta

1. **No impression tracking yet**: Frontend doesn't emit impression events — taste vector learns only from explicit actions
2. **Cold start**: New users have empty tag weights and no co-occurrence data — falls back to momentum + explore + legacy feedback
3. **Single-instance cache**: Snapshot cache is in-memory, not shared across instances (fine for single Railway deployment)
4. **Batch job not scheduled**: `computeDailyStats.js` exists but must be manually scheduled (Railway cron or external trigger)
5. **Legacy dual-write**: V0 settings JSON is still written to (backward compat) — can be removed once V1 is proven stable
6. **No dwell tracking**: Time-in-verse signal not captured yet
7. **OverviewSection and MessagesSection** don't emit enter events (frontend change needed)
8. **Co-occurrence is day-level**: Users who interact with the same verses on different days don't generate co-occurrence — could be relaxed to weekly windows

### Recommended V2 Upgrades

1. **Impression tracking** from frontend (card visibility observer)
2. **Dwell time tracking** (enter/exit timestamps)
3. **Remove legacy dual-write** to settings JSON
4. **Session-level co-occurrence** (instead of day-level)
5. **Collaborative filtering** (user-user similarity, not just verse-verse)
6. **Lightweight embeddings** (tag2vec or content embeddings from verse descriptions)
7. **A/B testing framework** for weight tuning
8. **Redis/external cache** for multi-instance deployments
