# Hybrid Routing Static Verification Report
**Date:** 2026-03-22
**Agent:** Claude Code
**Scope:** Static inspection of the hybrid routing implementation + fixes for low-severity findings
**Build status:** Clean (vite build passes, no errors)

---

## Summary

The hybrid routing implementation is **correct**. All 9 check groups from the
verification brief passed. The route structure, shell persistence, URL-derived
section state, profile resolution dual-path, and all navigation helpers are
properly wired. Three low-severity warnings were identified and resolved.

---

## Confirmed Correct

### 1. Route structure
`main.jsx:38-48` — `App` is the layout route parent for both `/main/*` children
and `/profile/:username`. Redirects from `/app` (line 33), `/main` index
(line 40), and catch-all `*` (line 48) all use `replace`. `<Outlet />` is placed
in `MainContent.jsx:57`, rendering the matched child inside the persistent shell.

### 2. Shell persistence
`MainShellInner` (`MainShell.jsx:159-1710`) has no early returns, no `key` props
keyed to location or section, and no conditional rendering of `<MainContent />`.
The Outlet is rendered unconditionally inside a stable `<main>` element
(lines 1666-1671). Shell never unmounts on route change.

### 3. activeSection derivation
`MainContext.jsx:33` derives `derivedSection` from `location.pathname` via
`resolveSectionFromPath`. `activeSection` syncs via `useEffect` (lines 49-51).
No `sessionStorage` reads for `main.activeSection` exist anywhere. The context's
`setActiveSection` is not called by any active code path in the shell or dock.

### 4. Profile route dual-path
`ProfileSection.jsx:901-914` — URL param (`useParams`) is checked first.
`targetUserId` comes from `routeProfileState.userId` (API-resolved) when
route-driven. `canLoadAggregatedProfile` (line 914) gates the aggregate loader:
false during resolution, for private profiles, and on errors. Canonical redirect
at line 1161 uses `{ replace: true }`. All status values handled: `resolving`,
`ready`, `private`, `not_found`, `unavailable`, `error`.

### 5. Profile open helpers
- `openProfileForUser` (`MainContext.jsx:83-113`) — awaits `/pullUser` before
  navigating; empty username returns false with toast
- `openOwnProfile` (`MainContext.jsx:116-133`) — reads from auth context with
  `openProfileForUser` fallback; returns false if neither username nor userId
- `openProfileByUsername` (`MainContext.jsx:68-81`) — validates non-empty before
  navigating

None can navigate to `/profile/undefined`.

### 6. returnFromProfile
`MainContext.jsx:135-148` — uses `navigate(-1)` when `profileReturn` exists,
with a new history-length guard and saved-path fallback. Falls back to
`/main/feed` for direct profile visits. `rememberProfileReturn` (lines 59-66)
skips when already on profile.

### 7. Navigation calls in MainShell
All dock buttons (`MainShell.jsx:1682-1688`) use `navigate('/main/${key}')` for
sections and `openOwnProfile()` for profile. `navigateInboxTarget`
(lines 356-482) uses `navigate()` and profile-open helpers exclusively. No
`setActiveSection` calls remain in shell navigation. The only
`window.location.href`/`assign` usages are for external OAuth redirects.

### 8. FeedSection profile opens
`FeedSection.jsx:1318-1322` — uses `openProfileByUsername` when username is
available, falls back to `openProfileForUser`. Post author clicks
(lines 1744, 1758) go through `openProfileForUser`. No direct navigation calls
bypass context helpers.

### 9. Edge cases
- Profile route is nested under `<Protect>` (main.jsx:38) — auth enforced
- `/pullUser` failure caught with toast, no `/profile/undefined` navigation
- `profileTargetUserId` is never set without a corresponding route update
- `MainContent`'s `<Outlet />` correctly renders `ProfileSection` on
  `/profile/:username`

---

## Findings & Fixes

### F1 — Dead code: MainNavigationDockAdapter.jsx (deleted)

- **Severity:** low
- **File:** `rora-frontend/src/main/components/MainNavigationDockAdapter.jsx`
- **Problem:** Legacy dock adapter from pre-hybrid era called `setActiveSection`,
  `profileOpen`, `setProfileOpen`, `clearSearch` — context properties that no
  longer exist. Would crash if imported.
- **Impact:** None at runtime — file was not imported anywhere.
- **Fix:** Deleted the file. No other references existed in the codebase.

### F2 — Profile resolution race on rapid switches (guarded)

- **Severity:** low
- **File:** `rora-frontend/src/main/sections/ProfileSection.jsx:874, 1134`
- **Problem:** `resolveRouteProfile` was async with no staleness guard. Rapid
  profile switches (e.g. `/profile/alice` → `/profile/bob`) would cause both
  resolutions to run concurrently, and the first resolution's state writes could
  briefly flash stale data before the second resolution completed.
- **Impact:** Cosmetic — a brief stale-data flash. State would eventually settle.
- **Fix:** Added `resolveGenerationRef` (a monotonically incrementing counter).
  Each resolution call captures a generation number before the async work begins.
  After the `await`, if the generation no longer matches (meaning a newer
  resolution was started), the stale call returns early without writing state.
  Applied in both the success and error branches.

### F3 — returnFromProfile history guard (hardened)

- **Severity:** low
- **File:** `rora-frontend/src/main/MainContext.jsx:135-148`
- **Problem:** `navigate(-1)` was called unconditionally when `profileReturn`
  existed, trusting that browser history had a prior entry. If the browser only
  had one history entry (edge case: profile opened in new tab, then user
  navigated within the app to another profile), `navigate(-1)` could attempt to
  leave the app.
- **Impact:** Edge case — would only occur when the app is entered directly on a
  profile URL and the user then navigates profile→profile before hitting the
  back button in the profile UI.
- **Fix:** Added a `window.history.length > 1` guard. When there is no browser
  history to go back to, falls back to `navigate(profileReturn.path, { replace: true })`
  which navigates to the remembered section path without breaking the history
  stack.

---

## Files Changed

| File | Change |
|------|--------|
| `rora-frontend/src/main/components/MainNavigationDockAdapter.jsx` | Deleted (dead code) |
| `rora-frontend/src/main/sections/ProfileSection.jsx` | Added `resolveGenerationRef` + staleness guard in `resolveRouteProfile` |
| `rora-frontend/src/main/MainContext.jsx` | Added `history.length` guard in `returnFromProfile` |

---

## Verdict

**PASS** — implementation is correct and ready for live testing. All three
low-severity findings have been resolved. Build is clean.
