# Profile Display Bar V1.1 "Finish the Infra" — Report

**Date:** 2026-03-09

---

## Preflight Findings

| Item | Status |
|---|---|
| `user_verse_activity_events` | Table exists, RLS enabled, in supabase_realtime publication |
| `friend_activity_events` | Table exists, RLS enabled, in supabase_realtime publication |
| `connector_activity` | Table exists, RLS enabled, in supabase_realtime publication |
| Frontend enrichment | `useFriendsActivity.js` does `pullUser` enrichment via `/rora/main/pullUser` for actor identity |
| Card 1 key usage | Frontend reads new `activity.verseActivity` (falls back to `verseActivityLegacy`) |
| Realtime tables monitored | `friend_activity_events`, `connector_activity` (not yet `user_verse_activity_events`) |

---

## 1) Summary of Implementations

### A) Retention Cleanup Cron
- Created `backend-logic/scripts/cleanupActivityRetention.js`
- Batched deletion (5000 rows per batch) with dry-run support
- Default retention: 14 days (friend + verse), 30 days (connector)
- Added `cleanup:activityRetention` script to package.json

### B) Friend Activity Payload Enrichment
- `emitFriendActivity()` now fetches actor identity (username, displayName, pfp, profileVisibility) and embeds it in `payload.actor`
- Also embeds pre-computed `action` and `detail` strings in payload
- Read API (`getFriendActivityStream`) prefers embedded `payload.actor`, falls back to DB lookup for legacy rows
- New realtime INSERT records are fully render-ready — no `pullUser` needed

### C) Card 1 Verse Activity Contract Stabilization
- `activeNow` window changed from 5 minutes to 10 minutes
- `todayTimeline` defined as last 24 hours (rolling window, not midnight-based)
- All fields always present (empty arrays/objects, not nulls)
- Added lightweight endpoint: `GET /rora/main/profile/:userId/activity`
- Same privacy + block gates as full profile endpoint

---

## 2) Files Changed

| File | Change |
|---|---|
| `backend-logic/scripts/cleanupActivityRetention.js` | **NEW** — retention cleanup cron script |
| `backend-logic/roraArch/services/friendActivityService.js` | **MODIFIED** — added `fetchActorIdentity()`, enriched payload in `emitFriendActivity()`, updated `getFriendActivityStream()` to prefer embedded actor |
| `backend-logic/roraArch/services/verseActivityService.js` | **MODIFIED** — changed activeNow from 5min to 10min window |
| `backend-logic/roraArch/mainController.js` | **MODIFIED** — added `GET /profile/:userId/activity` endpoint |
| `backend-logic/package.json` | **MODIFIED** — added `cleanup:activityRetention` and `poll:spotify` scripts |

---

## 3) SQL Migrations

No new SQL migrations in this pass. All tables and RLS policies were already in place from V1.

---

## 4) Retention Cron

### Default Retention Windows
| Table | Retention | Justification |
|---|---|---|
| `friend_activity_events` | 14 days | Short-lived notifications; older events have no display value |
| `user_verse_activity_events` | 14 days | Profile display only shows last 24h; 14 days gives margin for analytics |
| `connector_activity` | 30 days | Spotify history may be useful for "recently played" display; longer window |

### How to Run Locally
```bash
cd backend-logic

# Dry run (no deletions)
node scripts/cleanupActivityRetention.js --dryRun=1

# Live run with defaults (14/14/30 days)
node scripts/cleanupActivityRetention.js

# Custom retention windows
node scripts/cleanupActivityRetention.js --daysFriend=7 --daysVerse=7 --daysConnector=14
```

### Railway Cron Deployment
- **Start command:** `npm run cleanup:activityRetention`
- **Cron schedule:** `30 3 * * *` (daily at 03:30 UTC — staggered from computeDailyStats)
- **Required env vars:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- **Optional env:** `DRY_RUN=1` for first-run verification
- **Root directory:** `backend-logic`

---

## 5) Friend Activity Payload — Before vs After

### BEFORE (V1) — realtime INSERT record
```json
{
  "id": 42,
  "friend_user_id": 5,
  "actor_user_id": 12,
  "event_type": "friend_entered_verse",
  "payload": {
    "verseKey": "aesthetics"
  },
  "created_at": "2026-03-09T14:30:00Z"
}
```
Frontend had to call `/rora/main/pullUser?userId=12` to get username/pfp.

### AFTER (V1.1) — realtime INSERT record
```json
{
  "id": 43,
  "friend_user_id": 5,
  "actor_user_id": 12,
  "event_type": "friend_entered_verse",
  "payload": {
    "verseKey": "aesthetics",
    "actor": {
      "userId": 12,
      "username": "alice",
      "displayName": "Alice",
      "pfp": "https://storage.supabase.co/users/12/pfp/avatar.jpg",
      "profileVisibility": "public"
    },
    "action": "entered a verse",
    "detail": "Entered aesthetics"
  },
  "created_at": "2026-03-09T14:30:00Z"
}
```
Frontend can render immediately from `payload.actor` — no pullUser needed.

### Confirmation
- New rows are render-ready from realtime INSERT alone
- Old rows (without `payload.actor`) still work via DB fallback in `getFriendActivityStream()`
- Frontend should prefer `payload.actor` but keep `pullUser` as fallback for old rows

---

## 6) Verse Activity Contract

### Exact Shape
```typescript
activity.verseActivity = {
  activeNow: Array<{ verseKey: string, lastActiveAt: string }>,  // always [], never null
  todayTimeline: Array<{                                          // always [], never null
    verseKey: string,
    eventType: "enter_verse" | "leave_verse" | "dwell_ping" | "action" | "visit",
    createdAt: string,
    surface: string | null
  }>,
  countsByVerse: Record<string, number>,                          // always {}, never null
  lastEventAt: string | null,                                     // ISO timestamp or null
  recentActivity: Array<{                                         // legacy-compat, always []
    verseKey: string,
    lastEventAt: string | null,
    eventCount: number
  }>
}
```

### Definitions
- **activeNow:** Verses with any activity event within the last **10 minutes**. Deduped by verseKey, sorted by lastActiveAt DESC.
- **todayTimeline:** All activity events within the last **24 hours** (rolling window, not midnight-based). Capped at 20 items, sorted by createdAt DESC.
- **countsByVerse:** Count of events per verseKey within the 24-hour window.
- **lastEventAt:** Timestamp of the most recent event, or null if no events in window.
- **recentActivity:** Legacy-compatible array grouped by verse, sorted by lastEventAt DESC, capped at 8.

### Empty State Behavior
When no events exist in the 24-hour window:
```json
{
  "activeNow": [],
  "todayTimeline": [],
  "countsByVerse": {},
  "lastEventAt": null,
  "recentActivity": []
}
```
All fields are always present — never null, never undefined.

---

## 7) Codex Handoff

### What Codex Must Update

**FriendsActivityCard / useFriendsActivity.js:**
1. In `normalizeFriendActivityRow()` or the `onRealtimeInsert` handler: prefer `row.payload.actor` fields for username, displayName, and avatar
2. Specifically: `username = payload.actor?.username || row.username || "Unknown"`
3. Also use `payload.action` and `payload.detail` directly when present
4. **Deprioritize** the `pullUser` enrichment path — keep as fallback for old rows, but skip the fetch if `payload.actor?.username` exists and is not "Unknown"
5. The `enrichActor()` function should check `payload.actor` first before fetching

**VerseActivityCard / Card 1:**
1. Subscribe to `user_verse_activity_events` via Supabase Realtime (currently not subscribed)
2. On INSERT event, refetch verse activity via new `GET /rora/main/profile/:userId/activity` endpoint (or merge locally)
3. Render `activeNow` as green-dot indicators with verse names
4. Render `todayTimeline` as chronological event feed
5. Show `lastEventAt` as relative timestamp

**useProfileActivityRealtime.js:**
1. Add a third channel subscription for `user_verse_activity_events` table
2. On INSERT, call `onVerseInsert` callback (new prop)
3. `ProfileActivityBar` should pass this callback to trigger Card 1 refresh

**Lightweight Activity Endpoint:**
- New endpoint: `GET /rora/main/profile/:userId/activity`
- Returns: `{ activity: { verseActivity, connectorActivity, friendsActivity }, viewerRelation }`
- Use this for card-specific refreshes without reloading the full profile
- Same privacy + block gates as full profile endpoint

### What to Delete/Disable in Frontend
- **DELETE:** Nothing yet — keep all legacy fallbacks for one release
- **DISABLE (deprioritize):** The `pullUser` fetch in `enrichActor()` — gate it behind `if (!payload.actor?.username || payload.actor.username === "Unknown")`
- **KEEP:** Legacy key fallbacks (`friendsActivityLegacy`, `verseActivityLegacy`) until V2 cleanup

### Env Vars Codex Should NOT Touch
- `CONNECTOR_TOKEN_ENC_KEY`
- `SPOTIFY_CLIENT_SECRET`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_JWT_SECRET`
