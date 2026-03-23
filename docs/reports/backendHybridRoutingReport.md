# Rora Backend Hybrid Routing Support Report
Date: 2026-03-22

## Fixes Completed

### Fix 1 — Canonical profile resolver endpoint
- **Endpoint:** `GET /rora/main/profile/resolve/:username`
- **File:** `roraArch/mainController.js` (new route, placed before `/profile/:userId` so Express matches `resolve` as literal)
- **Behaviour:**
  - Case-insensitive username resolution via `resolveCanonicalUsername()`
  - Returns `canonicalUsername` (exact DB casing) so frontend can redirect if URL casing differs
  - Block check: returns `403 { error: 'Profile unavailable' }`
  - Privacy check: returns `200` with `isPrivate: true` and limited core profile data (pfp + username only)
  - Full profile: builds via `buildAggregatedProfile()` — same contract as existing `/profile/:userId`
  - Includes verse list and `isOwnProfile` flag
- **Auth:** `requireAuth` middleware
- **Rate limit:** 10 req/min per user (matches existing profile endpoint)
- **Sanitization:** Username param sanitized via `sanitizePostgrestValue()` before DB query

### Fix 2 — Username canonicalization helper
- **Function:** `resolveCanonicalUsername(username)` in `roraArch/models/identityModel.js`
- **Returns:** `{ userId, canonicalUsername }` or `null`
- **Uses:** Case-insensitive `.ilike()` lookup on `rora` table, returns only `id` and `username`

### Fix 3 — Documented /pullUser separation
- **File:** `roraArch/mainController.js` line 282
- **Added comment:** `/pullUser is for internal search lookups. The canonical profile resolver is GET /profile/resolve/:username.`
- No code changes to `/pullUser` — it continues to work as-is

### Fix 4 — Username resolution index
- **File:** `migrations/039_username_resolution_index.sql`
- **Index:** `CREATE INDEX IF NOT EXISTS idx_rora_username_lower ON rora (LOWER(username))`
- **Rationale:** Every profile page load via `/profile/:username` hits this lookup; without an index, it's a full table scan on `rora`

## Fixes Skipped (with reason)
None — all 4 fixes implemented.

## New Issues Found
None.

## Verification Results
- [x] `node --check` passes on `mainController.js` and `identityModel.js`
- [x] All 7 existing confidence tests pass (7/7)
- [x] `/profile/resolve/:username` route registered before `/profile/:userId` (correct Express ordering)
- [x] `resolveCanonicalUsername()` uses case-insensitive lookup
- [x] Private profiles return limited data with `isPrivate: true`
- [x] Blocked users return `403`
- [x] Migration file created for username index
- [ ] Migration not yet run against database (file ready for Supabase SQL editor)

## Files Changed
- `backend-logic/roraArch/mainController.js` — new resolver endpoint, imports, pullUser comment
- `backend-logic/roraArch/models/identityModel.js` — `resolveCanonicalUsername()` helper
- `backend-logic/migrations/039_username_resolution_index.sql` — new migration
- `docs/reports/backendHybridRoutingReport.md` — this report
