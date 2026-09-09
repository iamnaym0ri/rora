# Phone Overview cockpit redesign — 2026-09-04

## Scope

This pass redesigns only the phone Overview surface and its subaccount drill-in. Desktop and tablet retain their established orbit, edit-slot, and Verse membership-widget flows.

## Fixed

### Fixed-height Overview without section scrolling

- Removed the phone Overview stage's internal vertical scrolling and dock-compensation padding.
- Kept both the phone section and its content stage height-constrained with hidden overflow.
- Replaced the four separate stat cards with one four-column status rail. Total, Active, Off, and Unread retain distinct Lucide icons and use internal separators inside one outer surface.
- Added short-height refinements for 360×740 screens so the Verse selector and compact selected-subaccount widget remain fully visible above the dock.
- Verified that `scrollHeight <= clientHeight` at 360×740, 390×844, and 430×932 rather than only hiding a still-oversized surface.

### Header hierarchy

- Phone Overview now presents `Overview` as the title.
- Replaced the old `Cockpit` eyebrow with `View all your subaccounts` beneath the title.
- Removed `Edit Slots` and its phone overlay entry point. Desktop/tablet edit-slot controls remain unchanged.

### Verse-origin subaccount selector

- Rebuilt selector items as horizontal Verse-origin cards painted with the Verse's banner/hero asset.
- Placed the Verse title in its native title presentation at the lower-left.
- Added upper-left overlay tags for Default, Pinned, Favourite, Liked, and unread state. The tags use translucent blurred surfaces and thin light borders.
- Search now considers only the Verse-of-origin title, updates live, and ranks exact, prefix, word-prefix, then contains matches.
- Favourite state resolves from both the settings arrays and joined-row state; liked state resolves from embedded viewer state or `/rora/main/verses/likes`.

### Compact selection and canonical full panel

- Selecting a Verse-origin card now updates an at-a-glance phone membership summary instead of opening the previous large profile-style panel.
- The compact summary contains the identity, Verse origin, one-line bio, core counts, `Open panel`, `Enter verse`, and the existing subaccount action menu.
- Only `Open panel` opens the detailed overlay.
- The detailed overlay renders the same `VerseMembershipWidget` component used by the desktop/tablet Overview path. A compatibility payload keeps sparse or rolling-backend responses in that canonical widget instead of falling back to the retired phone design.
- The sheet initially opens at half height, expands toward the top on an upward handle/header swipe, and closes through either its X button or a downward swipe.
- Added height/max-height transitions so both snap states settle smoothly.

### Shared mobile-sheet primitive

- Added opt-in expandable-sheet support to `MobileBottomSheet` without changing the behavior of existing non-expandable sheets.
- The new props are controlled (`expandable`, `expanded`, `onExpandedChange`), and upward expansion is restricted to bottom sheets.

## Partially fixed

- None.

## Deferred

- None within the requested phone Overview scope.

## Audit mismatch found and resolved

- The visual-test helper registered a broad `**/verses/**` route after the Main API fixture. For `/rora/main/verses/joined-list`, it called Playwright `continue()`, which bypassed the earlier mocked Main route and leaked a request to the real API. That made favourite/settings data disappear in tests and produced a false server-outage toast.
- Changed that branch to `fallback()` so Main Verse URLs reach the intended earlier fixture while true `/verses/**` runtime URLs retain their dedicated mock.

## Verification

- `npx eslint src/main/sections/OverviewSection.jsx src/main/mobile/MobileOverlayPrimitives.jsx`
- `npx playwright test tests/visual/mobile-overview-phase6.spec.ts` — 9 passed
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts --grep "overview: Verse-origin"` — 1 passed
- `npx playwright test tests/visual/mobile-stability-refinement.spec.ts --grep "overview exposes compact"` — 1 passed
- `npx playwright test tests/visual/overview-orbit-centerline.spec.ts tests/visual/overview-invite.spec.ts` — 4 passed
- `npm run build` — production build and private-data-plane postbuild assertion passed
- `git diff --check`

The production build still reports its pre-existing large-chunk advisory; it is not caused by this phone Overview pass and does not fail the build.
