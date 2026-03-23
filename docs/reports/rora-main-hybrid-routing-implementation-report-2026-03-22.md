# Rora Main Hybrid Routing Implementation Report

## Phase 1 — Route Structure

### What was done
- Replaced the old `/app -> <App />` direct mount with a protected persistent shell layout route.
- Added the routed Main surfaces:
  - `/main/feed`
  - `/main/messages`
  - `/main/verses`
  - `/main/overview`
  - `/profile/:username`
- Added redirects:
  - `/app` -> `/main/feed`
  - `/main` -> `/main/feed`
  - catch-all -> `/main/feed`
- Kept `MainShell.jsx` as the persistent shell and changed `MainContent.jsx` into outlet-backed section wrappers instead of an `activeSection` switch.

### Files changed
- `rora-frontend/src/main.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- `rora-frontend/src/main/MainShell.jsx`

## Phase 2 — URL As Main Section Source Of Truth

### What was done
- Removed `sessionStorage` persistence for `main.activeSection`.
- Made `MainContext.jsx` derive `activeSection` from `location.pathname` instead of treating section state as the router.
- Kept the context `activeSection` value as a mirror for shell/provider consumers, but moved top-level section navigation onto real routes.
- Converted Main dock and shell-level page navigation in `MainShell.jsx` to `navigate(...)`.
- Kept transient UI state local/context-based:
  - composer
  - verse settings overlay
  - inbox overlay
  - shell background state
  - focus intents

### Files changed
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`

## Phase 3 — Canonical Profile Routing

### What was done
- Added route-param handling in `ProfileSection.jsx` via `useParams`.
- Implemented username-first route bootstrap with `GET /rora/main/profile/resolve/:username`.
- Added canonical redirect handling when the resolved `canonicalUsername` differs from the current URL.
- Added explicit route-state handling for:
  - resolving
  - ready
  - private
  - not found
  - unavailable
  - generic resolver error
- Reused the existing aggregate loader `GET /rora/main/profile/:userId` only after route resolution succeeds for a public/friend/self profile.
- Skipped the aggregate loader when the resolver returns a private limited payload and rendered a locked/private state from that limited payload.
- Centralized profile opens in `MainContext.jsx`:
  - `openProfileByUsername(username)` navigates directly to `/profile/:username`
  - `openOwnProfile()` navigates directly to the signed-in user route
  - `openProfileForUser(userId)` now resolves the username through `/rora/main/pullUser` and then navigates to `/profile/:username`
- Updated high-value direct-username callers to avoid the extra user-id lookup hop:
  - Main shell search results
  - composer profile callback
  - profile mention clicks
  - feed comment author/avatar clicks when the username is already present

### Files changed
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/sections/FeedSection.jsx`

## Phase 4 — Route-Aware Profile Return And Cleanup

### What was done
- Reworked `returnFromProfile()` to use browser history when the profile was opened from inside Main and to fall back to `/main/feed` for direct profile visits.
- Updated the Main top-right profile back control to use the route-aware return helper.
- Removed the remaining `setActiveSection("messages")` path from `ProfileSection.jsx`; DM bootstrap now lands on `/main/messages`.
- Left the old unreferenced `MainNavigationDockAdapter.jsx` and `MainTopBar.jsx` untouched, per the brief.

### Files changed
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`

## Fixed
- Main now uses a routed persistent shell instead of a state-only pseudo-router.
- Main section URLs are refresh-stable and browser-history-aware.
- Profile opens now canonically end on `/profile/:username`.
- The implementation intentionally does not add a `/main/profile` compatibility route.
- Route-param profile loads now honor canonical casing, not-found, unavailable, and private-profile states.
- `MainContent.jsx` now preserves the existing section components as route wrappers without a Phase 1 rewrite of the section files.
- Comment-author profile opens in Main feed now prefer username routing when the username is already present.

## Partially Fixed
- `setActiveSection` still exists in `MainContext.jsx` for compatibility, but Main chrome no longer relies on it for major-surface navigation.
- Profile-local back UI still exists in `ProfileSection.jsx` during the transition, but it now delegates to the route-aware return helper.

## Deferred / Not Completed
- No `/main/notifications` route was added because the repo still does not have a separate `NotificationsSection`.
- Standalone settings pages were not refactored to preserve the exact originating Main route when their back buttons return through `/app`; they continue to rely on the existing settings-page flow.
- Legacy audit-only files were not migrated:
  - `rora-frontend/src/main/components/MainNavigationDockAdapter.jsx`
  - `rora-frontend/src/main/components/MainTopBar.jsx`
- No Playwright/browser automation smoke suite was added in this pass.

## Audit Mismatch Items
- The original state-driven Main architecture still leaves some compatibility scaffolding in `MainContext.jsx`, but the live user-facing Main navigation path is now route-driven.

## New Issues Found
- None blocking from the hybrid-routing implementation itself.
- Existing repo lint warnings remain outside this change set.

## Verification Results
- Targeted lint:
  - `npx eslint src/main.jsx src/main/MainContent.jsx src/main/MainContext.jsx src/main/MainShell.jsx src/main/sections/ProfileSection.jsx src/main/sections/FeedSection.jsx`
  - Result: pass, 0 errors, 1 existing Fast Refresh warning in `MainContext.jsx`
- Full lint:
  - `npm run lint`
  - Result: pass, 0 errors, 32 existing warnings
- Production build:
  - `npm run build`
  - Result: pass on Vite `6.4.1`
  - Bundle warning remains for large chunks

## Canonical Navigation Note
- This implementation uses canonical route navigation for all profile opens.
- No `/main/profile` compatibility route was added.
