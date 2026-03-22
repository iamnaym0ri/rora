# Rora Backend Fix Report
Date: 2026-03-22

## Fixes Completed

### Fix 1 — Paginate the main feed (P0)
- **Files:** `shared/sharedModels.js` (+95 lines), `roraArch/models/feedModel.js` (+4), `roraArch/services/feedService.js` (rewritten fetch)
- Added `allPostsWithUsersAndLikesPaginated()` with composite `created_at|id` cursor, default limit 20, max 50
- `fetchPosts()` now reads `cursor` and `limit` from `req.query`, returns `{ posts, nextCursor }`
- Old unbounded `allPostsWithUsersAndLikes()` preserved but no longer called from feed route

### Fix 2 — Health check endpoint (P0)
- **File:** `server.js` (+28 lines)
- `GET /health` mounted before session/auth middleware
- Checks Supabase connectivity, session store, Redis (if configured)
- Returns 200 `{status:'ok'}` or 503 `{status:'degraded'}` with per-service status
- Health check requests excluded from pino-http auto-logging

### Fix 3 — Request ID propagation (P0)
- **File:** `server.js` (+24 lines)
- `X-Request-ID` middleware added as first middleware (reads header or generates UUID)
- Echoes ID back via response header
- Integrated with `pinoHttp` via `customProps` and child logger on `req.log`

### Fix 4 — Stop leaking err.message to clients (P1)
- **Files:** `feedService.js` (2 catch blocks), `shellService.js` (3 catch blocks), `socialService.js` (1 catch block)
- All `error: err.message` responses replaced with `error: 'Something went wrong. Please try again.'`
- Full errors still logged server-side via existing logger

### Fix 5 — Zod schemas for 9 unvalidated endpoints (P1)
- **Files:** 9 new schema files in `roraArch/schemas/`, `mainController.js` wiring
- Schemas created: `pullUserSchema`, `notificationsSchema`, `updateTagSchema`, `removeSchema`, `cancelFriendRequestSchema`, `inboxReadSchema`, `inboxDismissSchema`, `inboxActionSchema`, `updateSettingsSchema`
- All wired into mainController.js using existing `validate()` middleware pattern

### Fix 6 — Rate limit missing endpoints (P1)
- **File:** `mainController.js` (~20 routes updated)
- DoS vectors: profile (10/min), verses/join (5/min), verses/event (120/min)
- Secondary (30/min): inbox/*, saved/toggle, friends-corner/seen, presence/*, connectors/link, cockpit/*

### Fix 7 — computeDailyStats transaction safety (P1)
- **File:** `scripts/computeDailyStats.js` (rewritten aggregation)
- Replaced delete+insert with `.upsert()` using `onConflict` — crash-safe
- Added 50K cap warning when event count hits limit

### Fix 8 — purgeVerseSubaccounts missing table cleanup (P1)
- **File:** `scripts/purgeVerseSubaccounts.js` (+48 lines)
- Added cleanup of: `verse_feed_events`, `verse_feed_user_profiles`, `verse_chat_messages`, `verse_activity_events`, `verse_board_items`
- Per-table error handling, continues on failure

### Fix 9 — Create missing operational scripts (P1)
- **New file:** `scripts/cleanupInboxRetention.js` — 30-day dismissed/archived, 90-day all, batch 5000
- **New file:** `scripts/reapStaleEmbedJobs.js` — resets stale locked jobs to pending, batch 100
- Both follow `cleanupActivityRetention.js` pattern (dotenv, arg parsing, dry run, exit codes)

### Fix 10 — Fix reque_embed_jobs.js (P1)
- **File:** `scripts/reque_embed_jobs.js`
- Default LIMIT changed from 0 (unlimited) to 500 with safety comment
- Stray `1` on line 309 removed

### Fix 11 — Sanitize PostgREST filter inputs (P1)
- **New file:** `shared/sanitizePostgrest.js` — strips `(),.:`  from strings
- Applied to `identityModel.js` (critical — user input in `.or()`), `mainContentModel.js` (cursor values), `contentDeliveryService.js` (cursor values)

### Fix 12 — Fix rate limiter fail-open behavior (P1)
- **File:** `shared/rateLimit.js` (+36 lines rewritten)
- Both Redis failure paths now fall back to `memoryRateLimit()` instead of allowing all requests
- Throttled warning log (once per 60s) to avoid log spam

### Fix 13 — Fix realtimeTokenService config leak (Low)
- **File:** `roraArch/services/realtimeTokenService.js`
- Client error message changed to generic `'Realtime token service is not configured correctly'`
- Config detail logged server-side via `logger.error()`

### Fix 14 — Database indexes (P0)
- **New file:** `migrations/038_add_indexes_and_unique_constraints.sql`
- 10 indexes: inbox_events (user+status+created, idempotency), friends (user_id), post_likes (post+user), dm_messages (thread+created), verse_feed_events (sub+verse), comments (post+created), verse_chat_messages (verse+channel+created), verse_activity_events (recipient+verse), friend_activity_events (friend+created)

### Fix 15 — UNIQUE constraint for post likes (Low)
- **File:** Same migration as Fix 14
- `UNIQUE (post_id, user_id)` on `rora_post_likes` to prevent duplicate likes at DB level

### Fix 16 — Replace pollSpotifyActivity duplicate crypto helpers (Low)
- **File:** `scripts/pollSpotifyActivity.js` (-33 lines)
- Removed duplicated `getEncryptionKey()`, `decryptToken()`, `encryptToken()`
- Replaced with import from canonical `spotifyConnectorService.js`

## Fixes Partially Completed
None — all 16 fixes fully implemented.

## Fixes Skipped
None — all fixes in the brief were addressed.

## New Issues Found During Implementation
- `socialService.js` line ~341 (`removeFr`) also had an `err.message` leak not called out in the brief — fixed alongside Fix 4.

## Verification Results
- [x] All modified files pass `node --check` syntax validation
- [x] All 7 existing confidence tests pass (7/7)
- [x] 9 new schema files exist and are wired into mainController.js
- [x] 2 new operational scripts exist (`cleanupInboxRetention.js`, `reapStaleEmbedJobs.js`)
- [x] Migration file `038_add_indexes_and_unique_constraints.sql` exists with 10 indexes + UNIQUE constraint
- [x] `GET /health` endpoint added to server.js before auth middleware
- [x] No `err.message` returned to clients in feedService, shellService, or socialService
- [ ] Migration not yet run against database (migration file ready for Supabase SQL editor)
- [ ] Feed pagination integration test not yet run (needs running server)

## Files Changed
**Modified (18 files):**
1. `backend-logic/server.js`
2. `backend-logic/roraArch/mainController.js`
3. `backend-logic/roraArch/models/feedModel.js`
4. `backend-logic/roraArch/models/identityModel.js`
5. `backend-logic/roraArch/models/mainContentModel.js`
6. `backend-logic/roraArch/services/contentDeliveryService.js`
7. `backend-logic/roraArch/services/feedService.js`
8. `backend-logic/roraArch/services/mainContentService.js`
9. `backend-logic/roraArch/services/realtimeTokenService.js`
10. `backend-logic/roraArch/services/socialService.js`
11. `backend-logic/roraShell/shellService.js`
12. `backend-logic/scripts/computeDailyStats.js`
13. `backend-logic/scripts/purgeVerseSubaccounts.js`
14. `backend-logic/scripts/reque_embed_jobs.js`
15. `backend-logic/shared/rateLimit.js`
16. `backend-logic/shared/sharedModels.js`
17. `backend-logic/tests/confidence.mjs`
18. `scripts/pollSpotifyActivity.js`

**Created (14 files):**
1. `backend-logic/roraArch/schemas/pullUserSchema.js`
2. `backend-logic/roraArch/schemas/notificationsSchema.js`
3. `backend-logic/roraArch/schemas/updateTagSchema.js`
4. `backend-logic/roraArch/schemas/removeSchema.js`
5. `backend-logic/roraArch/schemas/cancelFriendRequestSchema.js`
6. `backend-logic/roraArch/schemas/inboxReadSchema.js`
7. `backend-logic/roraArch/schemas/inboxDismissSchema.js`
8. `backend-logic/roraArch/schemas/inboxActionSchema.js`
9. `backend-logic/roraArch/schemas/updateSettingsSchema.js`
10. `backend-logic/scripts/cleanupInboxRetention.js`
11. `backend-logic/scripts/reapStaleEmbedJobs.js`
12. `backend-logic/shared/sanitizePostgrest.js`
13. `backend-logic/migrations/038_add_indexes_and_unique_constraints.sql`
14. `docs/reports/backendFixReport.md`
