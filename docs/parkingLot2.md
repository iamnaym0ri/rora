# Rora Backend — Hybrid Routing Support Brief
**Agent:** Claude Code (Backend)
**Scope:** Add backend support for the new hybrid routing system on Rora Main.
**Context:** Read `docs/reports/main-hybrid-routing-architecture-report-2026-03-22.md` before starting.

---

## Why the backend is involved

The frontend is introducing real URL routes for Major Main surfaces including
`/profile/:username`. For this to work, the backend needs a clean, public,
username-first profile resolution endpoint. The current `/rora/main/pullUser`
endpoint exists but is not suitable as the canonical resolver — it was built
for internal search lookups, not as a durable public route resolver.

Everything else in this migration is frontend-only. Do not touch anything
outside what is described below.

---

## Fix 1 — Add a canonical profile resolver endpoint (Required)

**New endpoint:** `GET /rora/main/profile/resolve/:username`

This endpoint is the backbone of the new `/profile/:username` frontend route.
When the frontend navigates to `/profile/naym0ri`, it calls this endpoint to
resolve the username into a full profile payload.

**Behaviour:**
- Accept `:username` as a case-insensitive path param
- Look up the user by username in the database
- If found: return the canonical profile data needed to render ProfileSection
- If not found: return `404 { error: 'Profile not found' }`
- If the user is blocked by the requesting user: return `403 { error: 'Profile unavailable' }`
- If the profile is private and the requesting user is not a friend: return
  the profile with a `{ isPrivate: true }` flag and limited data — same
  behaviour as the current privacy gating in `buildAggregatedProfile()`

**Response shape:**
```json
{
  "userId": "uuid",
  "username": "naym0ri",
  "canonicalUsername": "naym0ri",
  "isPrivate": false,
  "profile": { ... },
  "verses": [ ... ],
  "isOwnProfile": false
}
```

Include `canonicalUsername` in the response — this is the exact casing stored
in the database. If the requested username casing differs from canonical
(e.g. `/profile/NAYM0RI` → resolves to `naym0ri`), the frontend will redirect
to the canonical URL.

**Auth:** Require auth (`requireAuth` middleware). Unauthenticated profile
browsing is not in scope for this migration.

**Rate limit:** Apply the same 10/min per user limit already on the profile
aggregation endpoint.

**Reuse existing logic:** Do not rewrite profile fetching from scratch. Import
and call the existing `buildAggregatedProfile()` and `getViewerRelation()`
functions from `identityService.js` or equivalent. This endpoint is a
username-first entry point into logic that already exists.

**Input sanitization:** Apply `sanitizePostgrestValue()` to the username param
before any database query — imported from `shared/sanitizePostgrest.js`.

---

## Fix 2 — Add username canonicalization check (Required)

Add a helper function (in `shared/` or `identityService.js`) that given a
username string returns the canonical stored version:

```js
export async function resolveCanonicalUsername(username) {
  // Case-insensitive lookup, returns { userId, canonicalUsername } or null
}
```

This is used by the resolver endpoint in Fix 1 and can be reused elsewhere
(search, mentions, inbox deep links) as the frontend migrates those flows.

---

## Fix 3 — Verify /pullUser is not the only resolution path (Audit)

Read `roraArch/services/identityService.js` and `mainController.js` and confirm:
- `/rora/main/pullUser` still works as-is for internal search (do not change it)
- The new `/rora/main/profile/resolve/:username` is a separate clean endpoint
- Document in a comment on `/pullUser` that it is for search lookup and the
  canonical profile resolver is the new endpoint

No code change required if the endpoints are already separate. Just add the comment.

---

## Fix 4 — Add migration for username index if missing (Optional but recommended)

Check whether the `users` or `rora` table (whichever stores usernames) has a
case-insensitive index on the username column. A `/profile/:username` route will
hit this lookup on every profile page load.

If no index exists:
```sql
CREATE INDEX IF NOT EXISTS idx_rora_username_lower
  ON rora (LOWER(username));
```

Add this to a new migration file `migrations/039_username_resolution_index.sql`.
Run it after creating the file.

If the index already exists, document that in the report and skip.

---

## What NOT to do

- Do not change any existing endpoints
- Do not change how verses work
- Do not change the feed
- Do not touch `MainShell`, `MainContext`, or any frontend file
- Do not implement section-level routing on the backend — sections have no
  backend representation, they are purely frontend concerns

---

## Verification checklist

- [ ] `GET /rora/main/profile/resolve/testusername` returns correct profile data
- [ ] `GET /rora/main/profile/resolve/TESTUSERNAME` returns same data with canonical username
- [ ] `GET /rora/main/profile/resolve/nonexistent` returns 404
- [ ] Rate limit fires after 10 requests/min
- [ ] `node --check` passes on all new/modified files
- [ ] Existing confidence tests still pass (7/7)

## Output — write a report

```
# Rora Backend Hybrid Routing Support Report

## Fixes Completed
## Fixes Skipped (with reason)
## New Issues Found
## Verification Results
## Files Changed
```