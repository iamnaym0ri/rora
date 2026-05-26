# Mobile Stability + Native Feel Refinement Report

Date: 2026-05-25

## Scope

Frontend-only mobile refinement pass for the post-Phase-7 phone rollout. No backend, API, Supabase, recipe, payload, block registry, region, MainContext, VerseNav, desktop, or tablet behavior was intentionally changed.

Scoped roots used:
- Main: `.main-shell-root.is-phone` plus `@media (max-width: 599.98px)`
- Verse runtime: `.rora-verse-runtime.is-phone` plus `@media (max-width: 599.98px)`
- Auth/settings/share outside Main: route-specific phone roots/selectors plus `@media (max-width: 599.98px)`

## Fixed

- Stopped mobile focus zoom across Main form controls by adding a phone-scoped 16px control font guard for inputs, textareas, selects, and editable controls.
- Added matching no-zoom coverage for Settings route controls, logged-out login/register controls, Verse runtime controls, and Channel Hub sheet/command inputs.
- Moved Main mobile search from a bottom sheet to a top sheet using a placement variant on `MobileBottomSheet`.
- Kept search focus stable with 16px input sizing and keyboard-aware top-sheet max-height.
- Reduced the Main mobile topbar token from 58px to 48px, reduced action button size, and tightened spacing.
- Restored the Main mobile wordmark/title to Pacifico.
- Added a compact Main mobile Settings button next to Search/Inbox-style controls.
- Forced phone profile shell backgrounds to `cover` so profile background/banner imagery fills the intended shell background.
- Enabled phone profile posts to open into the existing focused-post PC/tablet expansion flow inline, instead of only relying on the tablet sidebar mode.
- Expanded mobile body scroll locking for profile action/friends/share/edit/auth overlays.
- Added internal scroll behavior to mobile sheets, profile edit/share overlays, and Channel Hub action/command sheets.
- Adjusted `/main/feed` phone layout to use a flex column chain so the packet list owns the available vertical space.
- Added a compact horizontal slot rail near the top of `/main/overview`, before the primary card, for faster subaccount access.

## Tests Added

Added `rora-frontend/tests/visual/mobile-stability-refinement.spec.ts` covering:
- Top-anchored Main search, Pacifico wordmark, smaller topbar token, Settings reachability, and 16px search input.
- Feed full content-area height and internal packet-list scroll.
- Profile shell background cover and inline focused-post expansion.
- Overview slot rail near the top and drill-in behavior.
- Settings control no-zoom font sizing.
- Logged-out login/register no-zoom font sizing.

## Verification

Passed:
- `npx eslint src/main/MainShell.jsx src/main/mobile/MobileOverlayPrimitives.jsx src/main/sections/OverviewSection.jsx`
- `npx playwright test tests/visual/mobile-stability-refinement.spec.ts`  
  Result: 6 passed.
- `npx playwright test tests/visual/mobile-shell-phase1.spec.ts tests/visual/mobile-feed-phase2.spec.ts tests/visual/mobile-messages-phase3.spec.ts tests/visual/mobile-verses-phase4.spec.ts tests/visual/mobile-profile-phase5.spec.ts tests/visual/mobile-settings-phase5.spec.ts tests/visual/mobile-share-phase5.spec.ts tests/visual/mobile-overview-phase6.spec.ts tests/visual/mobile-verse-runtime-phase7.spec.ts tests/visual/mobile-channel-hub-phase7.spec.ts tests/visual/mobile-final-qa-phase7.spec.ts tests/visual/mobile-stability-refinement.spec.ts`  
  Result: 84 passed.

Blocked by pre-existing unrelated dirty-worktree issues:
- `git diff --check -- ...` reports trailing whitespace already present in `rora-frontend/src/main/main.css` at lines 6038, 6040, and 12953.
- A broader targeted ESLint run including `ProfileSection.jsx` reports existing unused variables at `ProfileSection.jsx:1198` and `ProfileSection.jsx:1586`. I did not remove them because they were outside this mobile refinement scope.

## Partial / Deferred

- Real-device iPhone Safari and Android Chrome keyboard testing is still deferred; verification used Playwright mobile viewports and injected/runtime keyboard inset coverage.
- No logic-parity audit was performed. That was explicitly out of scope for this pass.

## Audit Mismatch

No backend/API/recipe/runtime-contract changes were made or required. No known mobile blueprint mismatch remains from this pass.
