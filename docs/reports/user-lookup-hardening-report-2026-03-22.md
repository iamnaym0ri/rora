# User Lookup Hardening Report

Date: 2026-03-22

## Summary

The main user lookup path was fragile in two separate ways:

1. The shared backend identifier resolver was using a brittle interpolated OR query instead of the repo's existing case-insensitive username/email helpers.
2. The active Main shell search flow had no stale-response guard, so older async search responses could still overwrite newer search state.

I hardened both paths and added a safe fallback for users who exist in `rora` but do not currently have a `user_profiles` row.

## Fixed

### 1. Shared identifier lookup is now deterministic and case-insensitive

File:
- `backend-logic/roraArch/models/identityModel.js`

Changes:
- Removed the interpolated PostgREST OR lookup from `findUserByIdentifier(...)`.
- Replaced it with a deterministic sequence:
  - exact numeric ID lookup
  - case-insensitive username lookup
  - case-insensitive email lookup

Why this mattered:
- The previous lookup path was stricter and more brittle than the repo's existing `findUserByUsername` and `findUserByEmail` helpers.
- It could miss valid identifiers that should have resolved normally.

Result:
- User lookup is now aligned with the rest of the identity model and no longer depends on the fragile interpolated OR query.

### 2. Missing profile rows no longer break user lookup

File:
- `backend-logic/roraArch/services/identityService.js`

Changes:
- `getFullUserByIdentifier(...)` now tolerates a missing `user_profiles` row and falls back to safe defaults instead of failing the whole lookup.

Result:
- A user can still be returned from lookup even if their profile row is absent or not yet materialized.

### 3. Main shell user search now ignores stale async responses

File:
- `rora-frontend/src/main/MainShell.jsx`

Changes:
- Added a search run id ref to invalidate older outstanding search requests.
- `clearSearchUi()` now invalidates prior runs.
- The active search request now updates state only if it is still the latest run.

Result:
- Rapid successive searches no longer let an older response overwrite the latest lookup state.

## Partially Fixed

### 1. Main shell user search is still an exact user lookup, not a fuzzy multi-user search

The current main-shell user search still calls `/rora/main/pullUser` and expects a direct user hit. This task hardens that exact lookup path, but it does not turn the surface into a ranked partial-match user search endpoint.

## Deferred

### 1. No live database-backed lookup smoke test was run

I verified the changed files with syntax/lint checks, but I did not run a signed-in end-to-end lookup flow against live data in this pass.

## Audit Mismatch

### 1. The search UI looks like a result surface, but the backend path behind it is still `pullUser`

`MainShell` can render multiple user cards, but its active user search path still performs a single exact-user lookup rather than a dedicated multi-result search. That is a product/architecture mismatch, even after the hardening in this task.

## Verification

Commands run:

```powershell
node --check backend-logic/roraArch/models/identityModel.js
node --check backend-logic/roraArch/services/identityService.js
npx eslint src/main/MainShell.jsx
```

Observed results:
- `identityModel.js` syntax check: pass
- `identityService.js` syntax check: pass
- `MainShell.jsx` lint: pass
