# Aesthetic Verse Entry Fix - 2026-05-04

## Scope
- Investigated a failure where users could not enter the predefined Aesthetic verse.
- Code changes cover the backend verse slug resolver and frontend verse-key normalization.
- No database schema changes or Supabase migrations were required.

## Root Cause
- The live predefined Aesthetic row is active, public, and uses slug `aesthetics`.
- Singular route/key values like `aesthetic` were still possible in frontend navigation and old links.
- `GET /verses/resolve/aesthetic` returned 404, which left the verse shell without a resolved `verseId` and prevented entry from completing.
- The backend entry handler also validates `verseName` through the same resolver, so singular `aesthetic` needed to resolve to the canonical `aesthetics` row.

## Fixed
- Added backend resolver aliasing so `aesthetic` resolves to the canonical `aesthetics` verse.
- Canonicalized frontend verse keys so `aesthetic` becomes `aesthetics` before route authorization, entry requests, hub navigation, feed packet routing, and verse settings flows.
- Verified singular `aesthetic` can enter through the backend handler against the live database.

## Partially Fixed
- None.

## Deferred
- During the live entry probe, the background Aesthetic tracker emitted a non-blocking tripwire insert warning because a numeric user id was passed to a UUID-typed tripwire field. Entry still returned 200; this is outside the route-entry blocker and should be handled separately.

## Audit Mismatches
- Initial invite-only suspicion did not match production data. The live Aesthetic row is `visibility = public`, `status = active`, `slug = aesthetics`, and `verse_id = 1`.

## Verification
- `node --check backend-logic/verseArch/verseService.js`
- `node --check backend-logic/verseArch/verseModel.js`
- Live read probe: `aesthetic` resolver alias returned `verseId = 1`
- Live entry-handler probe: `POST /verses/enter/1` shape with `verseName = aesthetic` returned 200 and Aesthetic routes
- `npm run check:syntax` in `backend-logic`
- `npm test` in `backend-logic`: 9 passed
- `npm run test:privilege:routes` in `backend-logic`: 100 passed
- `npm run build` in `rora-frontend`: passed with the existing large chunk warning
