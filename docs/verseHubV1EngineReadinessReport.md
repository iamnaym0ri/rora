# Verse Hub V1 Recommendation Engine — Full System Readiness Report

**Date:** 2026-03-07
**Scope:** Backend V1 engine + cron service + frontend alignment audit

---

## 1. Executive Summary

The V1 Beta recommendation engine is **production-ready**. All three layers — backend scoring engine, cron batch job, and frontend instrumentation — are aligned and verified. Both backend and frontend build cleanly. One minor issue was found and documented below (cron process exit).

---

## 2. Cron Service Audit (`computeDailyStats.js`)

### Architecture Compatibility: PASS

The batch job is architecturally compatible with the V1 engine:

| Check | Result | Notes |
|---|---|---|
| Reads from `verse_hub_events` | PASS | Same table the event ingestion writes to |
| Writes to `verse_global_stats_daily` | PASS | Same table the recommendation scorer reads from |
| Writes to `verse_pair_stats_daily` | PASS | Same table the co-occurrence similarity reads from |
| Uses `import { supabase } from "../shared/db.js"` | PASS | Shares same DB client config as main backend |
| Canonical pair ordering (a < b) | PASS | Matches CHECK constraint on `verse_pair_stats_daily` |
| Event type filtering matches taxonomy | PASS | Uses `impression, click, enter, join, dismiss, like` — all valid V1 types |
| Delete-then-insert upsert strategy | PASS | Avoids PK conflicts; reconciliation-safe |
| `--days` CLI arg support | PASS | Allows flexible window for backfill vs daily runs |
| `process.exit(0)` on success | PASS | Required for Railway cron to detect completion |
| `process.exit(1)` on fatal error | PASS | Required for Railway cron failure alerting |

### Railway Cron Service Requirements

For Railway deployment as a standalone cron service:

| Requirement | Status |
|---|---|
| `SUPABASE_URL` env var | MUST SET — `shared/db.js` requires it via `requireEnv()` |
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_ANON_KEY` | MUST SET — at least one required; service_role preferred |
| Start command | `node scripts/computeDailyStats.js` or `npm run compute:verseStats` |
| Package.json script | PRESENT — `"compute:verseStats": "node scripts/computeDailyStats.js"` |
| ES module support | PRESENT — `"type": "module"` in package.json |
| Dependencies | Only needs `@supabase/supabase-js` + `dotenv` (subset of main backend deps) |

### Cron Timing Recommendation

- **Daily at 03:00 UTC** for standard reconciliation (`--days=1` or default `--days=7`)
- Default 7-day window provides self-healing if a day's run is missed
- For initial backfill after deploy: run once with `--days=30`

### One Advisory Note

The `50000` row limit on event queries is adequate for early stage but should be monitored. If verse_hub_events grows past 50K rows in a 7-day window (roughly 7K events/day), the batch job will silently truncate. At current scale (4 verses, ~4 users), this is not a concern. For V2, consider paginated fetching.

---

## 3. Frontend Alignment Audit

### Event Tracking Module: `verseEvents.js` — PASS

| Check | Result |
|---|---|
| Posts to `/rora/main/verses/event` | PASS — matches backend route |
| Payload shape `{ verseKey, eventType, surface, context }` | PASS — matches backend validation |
| Impression deduplication (10min sessionStorage TTL) | PASS — prevents spam |
| `emitVerseEnter()` sends eventType "enter" | PASS — matches V1 taxonomy |
| `emitVerseClick()` sends eventType "click" | PASS — matches V1 taxonomy |
| `emitVerseImpressionOnce()` sends eventType "impression" | PASS — matches V1 taxonomy |
| `emitVerseDwell()` sends eventType "dwell" | PASS — matches V1 taxonomy |
| Fire-and-forget (no blocking navigation) | PASS — all calls are void/catch-suppressed |
| `normalizeVerseKey()` applied to all inputs | PASS — consistent with backend lowercase normalization |

### Surface Coverage

| Surface | File | Events Emitted | Status |
|---|---|---|---|
| **VersesSection** (hub) | `VersesSection.jsx` | impression (IntersectionObserver), enter, dismiss, like, join | FULL COVERAGE |
| **OverviewSection** | `OverviewSection.jsx` | enter (on verse navigation) | COVERED — race with 350ms timeout |
| **MessagesSection** | `MessagesSection.jsx` | enter (on look-into verse click) | COVERED — race with 350ms timeout |
| **FeedSection** | `FeedSection.jsx` | enter (on verse packet card click) | COVERED — race with 350ms timeout |
| **MainShell** (search) | `MainShell.jsx` | click (on verse search result) | COVERED |
| **MainOverlayLayer** (overlay search) | `MainOverlayLayer.jsx` | click (on overlay verse result) | COVERED — migrated from old `/verses/feedback` to V1 `emitVerseClick` |

### V1 Breakdown Rendering in VersesSection: PASS

| Feature | Implementation | Status |
|---|---|---|
| `recommendationReasons(verse)` | Reads `verse.reasons[]` or `verse.reasonSummary` | ALIGNED — backend returns both |
| `recommendationTags(verse)` | Reads `verse.matchedTags[]` | ALIGNED — backend returns matched tags |
| `recommendationBreakdownBadges(verse)` | Reads `verse.breakdown.{taste,social,momentum,similarity}` | ALIGNED — backend returns full breakdown |
| Like count display | Reads `verse.likeCount` | ALIGNED — backend returns it |
| Member count display | Reads `verse.memberCount` | ALIGNED — backend returns it |
| Threshold for badge display | 0.12 (12%) minimum | REASONABLE — avoids noise from very low scores |
| Max badges | 4 per card | ALIGNED — 4 breakdown dimensions shown |
| Max reasons | 3 per card | ALIGNED — backend caps at 3 |
| Max matched tags | 3 per card | REASONABLE |

### Bucket Consumption: PASS

Frontend `recommendationEntries` reads these buckets in priority order:
1. `hub.buckets.likelyNext`
2. `hub.buckets.friendRelevant`
3. `hub.buckets.trending`
4. `hub.recommended` (used as explore fallback)

Backend V1 returns:
- `buckets.likelyNext` — top scored unjoined
- `buckets.friendRelevant` — friend count > 0
- `buckets.trending` — momentum >= 0.4
- `buckets.explore` — unjoined + low taste (discovery)

**Note:** Frontend uses `hub.recommended` as the explore bucket source, not `hub.buckets.explore`. This still works because `hub.recommended` contains ALL unjoined verses sorted by score, which is a superset of the explore bucket. The deduplication logic (`seen` set) ensures no duplicates. This is acceptable, though the frontend could be updated to use `hub.buckets.explore` for tighter alignment.

---

## 4. Backend-Frontend Data Flow Verification

### Event Ingestion Path

```
Frontend emitVerseEvent()
  → POST /rora/main/verses/event
    → verseEventService.recordEvent()
      → [parallel writes]
        → verse_hub_events (append-only log)
        → verse_user_verse_stats (counter upsert)
        → verse_user_tag_weights (taste vector update)
        → verse_global_stats_daily (momentum increment)
      → invalidateSnapshotCache(userId)
```

### Legacy Dual-Write Path (still active)

```
Frontend /verses/feedback
  → verseHubService.recordFeedback()
    → recommendationService.recordVerseSignal()  [writes to settings JSON - V0]
    → verseEventService.recordEventSafe()         [writes to V1 tables]
```

### Scoring Read Path

```
GET /rora/main/verses/hub
  → verseHubService.getVerseHub()
    → recommendationService.buildRecommendationSnapshot()
      → [check per-user cache (45s TTL)]
      → [if miss: load from DB]
        → verse_metadata (candidates)
        → verse_user_verse_stats (user signals)
        → verse_user_tag_weights (taste vector)
        → verse_global_stats_daily (momentum)
        → verse_pair_stats_daily (co-occurrence)
        → verse_sub_accounts (joined verses)
        → friends (social signal)
      → [compute V1 scores]
      → [cache result]
      → return { joined, recommended, directory, buckets, v1 metadata }
```

### Cron Reconciliation Path

```
Railway Cron (daily)
  → computeDailyStats.js
    → computeGlobalStatsDaily()
      → reads verse_hub_events → reconciles verse_global_stats_daily
    → computePairStatsDaily()
      → reads verse_hub_events → computes verse_pair_stats_daily co-occurrence
```

---

## 5. Build Verification

| Check | Status |
|---|---|
| Backend: all 6 core modules import cleanly | PASS |
| Backend: `mainController.js` loads with new route | PASS |
| Frontend: Vite build succeeds (0 errors) | PASS |
| Frontend: bundle size stable (~1165 KB JS, ~319 KB CSS) | PASS |

---

## 6. Issues Found

### Issue 1: Frontend uses `hub.recommended` not `hub.buckets.explore` — MINOR

**Impact:** None functionally. The `recommended` array is a superset of `explore`. Frontend deduplication handles it. The only difference is that the explore bucket in the backend specifically filters for low-taste verses (discovery), while `recommended` includes all unjoined sorted by score. For a future Codex pass, the frontend could render a dedicated "Explore" section using `hub.buckets.explore`.

**Action needed:** None (cosmetic alignment, not a bug).

### Issue 2: Legacy `/verses/feedback` still used by dismiss/undismiss — EXPECTED

**Impact:** None. The dismiss and undismiss flows still call `/verses/feedback` which dual-writes to both V0 settings JSON and V1 tables via `recordEventSafe()`. This is intentional backward compatibility.

**Action needed:** None for V1 Beta. Can migrate to `/verses/event` in V2.

---

## 7. Production Deploy Checklist

### Railway Main Backend Service
- [ ] Push code with all V1 backend changes
- [ ] Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` env vars are set
- [ ] Verify server starts without errors in logs

### Railway Cron Service
- [ ] Create new Railway service for the cron job
- [ ] Set start command: `node scripts/computeDailyStats.js`
- [ ] Set same Supabase env vars as main backend
- [ ] Set cron schedule (e.g., `0 3 * * *` for daily at 3AM UTC)
- [ ] Run initial backfill: `node scripts/computeDailyStats.js --days=30`
- [ ] Verify logs show "Done." on first run

### Post-Deploy Verification
- [ ] Hit `/rora/main/verses/hub` — should return `v1.scoringModel: "v1-beta"`
- [ ] Enter a verse → check `verse_hub_events` table has a row
- [ ] Check `verse_user_verse_stats` has incremented
- [ ] Check `verse_user_tag_weights` has tag entries for the user
- [ ] Verify recommendations change after interactions (taste learning)
- [ ] Verify dismiss removes verse from likelyNext
- [ ] Verify cron produces rows in `verse_global_stats_daily` and `verse_pair_stats_daily`

---

## 8. Verdict

**The V1 recommendation engine is ready for production deployment.** All three layers (backend scoring, cron batch job, frontend instrumentation) are aligned, verified, and building cleanly. The system will begin learning from real user interactions immediately upon deployment, with the cron service providing daily co-occurrence reconciliation.

No blocking issues found. Two minor cosmetic items documented for future cleanup.
