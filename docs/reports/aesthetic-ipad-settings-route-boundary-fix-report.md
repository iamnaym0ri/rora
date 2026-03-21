# iPad Aesthetic Settings Route Boundary Fix Report

Date: 2026-03-20
Scope: `rora-frontend/src/verseNav.jsx`

## Summary

This pass tightened the Aesthetic iPad settings transition so `/verse/aesthetics/settings` behaves like a dedicated route boundary instead of inheriting faux-section tablet state from `feed` / `explore` / `messages` / `board` / `profile`.

No backend changes were made.

## Fixed

### 1. Settings navigation now uses a clean dedicated settings state

In [verseNav.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/verseNav.jsx), `OPEN_VERSE_SETTINGS` no longer navigates with a mutated copy of the current tablet section state.

It now builds a minimal settings-only route state:

- `settings.section`
- `settingsReturnTo`

It no longer carries forward faux-section state such as:

- `regionOverride`
- overlays
- post-focus leftovers
- board/viewer tablet detail state

This removes the main path for stale center overrides to leak into `/settings`.

### 2. The settings click no longer pre-writes local section state before route change

`OPEN_VERSE_SETTINGS` now updates `routeStateRef` and navigates directly to `/settings` without first calling `setRouteState(...)` on the current faux-section route.

That matters because the iPad faux-section sync uses `useLayoutEffect` on the current tablet route. Pre-writing local state while still on `/explore`, `/board`, etc. could let that effect reconstruct section overrides before the settings route fully took over.

### 3. The settings-path cleanup now canonicalizes route state

On `/settings`, the cleanup effect now normalizes route state to the dedicated settings shape instead of only clearing a subset of overlay keys.

This means settings-path state can no longer retain:

- `regionOverride.center`
- `regionOverride.left`
- `regionOverride.right`
- overlay leftovers
- post-focus leftovers
- tablet board/viewer leftovers
- any other unrelated faux-section route state

### 4. The tablet faux-section sync effect now hard-bails on settings paths

The Aesthetic iPad `useLayoutEffect(...)` that writes faux tablet shell overrides now explicitly does nothing on `/settings`.

That effect will not write:

- `regionOverride.center`
- `regionOverride.left`
- `regionOverride.right`

when the current path is the settings path.

## Files Changed

- [verseNav.jsx](/c:/Users/Joshua/projects/rora/rora-frontend/src/verseNav.jsx)

## Verification

Build verification completed:

- `npm run build` in `rora-frontend`

Result:

- passed

## Not Verified In This Pass

Manual authenticated runtime QA was not completed in this pass.

The specific flows still needing live click-through verification are:

- `feed -> settings`
- `explore -> settings`
- `messages -> settings`
- `board -> settings`
- `profile -> settings`

## Residual Risk

The strongest static route-state issue has been addressed, but final confirmation still depends on live iPad runtime verification with an authenticated browser session.

If anything still fails after this pass, the next investigation target should be a competing runtime write outside the settings handler itself, but this change removes the main stale-state carryover path identified in the trace.
