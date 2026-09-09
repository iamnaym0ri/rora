# Main feed phone/tablet UI refinement — 2026-09-03

## Scope

Responsive Main feed title and bundle navigation, shared phone half-sheet behavior, phone search/inbox geometry, search history, and phone/tablet self-Verse focus presentation.

## Fixed

- Changed the shared feed heading from `Joined-Verse Feed` to `Joined Verse Feed`; the same component supplies desktop, tablet, and phone layouts.
- Centered the compact bundle navigation icon by removing the hidden label's residual flex gap and giving the mobile control an explicit square geometry.
- Made swipe-down dismissal the default for every shared bottom sheet and action sheet.
- Added a retained closing phase so swipe, X, scrim, action selection, Escape, and controlled close paths animate out before unmounting.
- Unified bottom-sheet rise/fall and scrim fade timing. The top search sheet enters from and exits toward the top.
- Made the phone search sheet span the full viewport width with the same 24px corner radius used by the bottom half-sheets.
- Added compact, recent-history, and result-bearing search states with animated height changes.
- Capped the search results region to exactly three visible options, with a small clearance allowance so the third card's border is never clipped. One- and two-result states contract to their content height, while additional results scroll internally without moving the input.
- Kept the search panel content-sized instead of extending it to the bottom of the viewport.
- Removed the phone search result `Users` group label.
- Added per-account local search history, deduplicated and capped at three entries. History is recorded on explicit submit or result selection and shown when the search sheet is reopened with an empty query.
- Restored a 1px `rgba(..., .1)` rounded outer border to phone self-Verse focus overlays.
- Made the self-Verse focus `Enter Verse` action content-width instead of stretched.
- Portaled feed focus overlays out of the feed's contained scrolling surface so fixed positioning resolves against the viewport on phone and tablet.
- Centered long self-Verse overlays, capped their height inside the safe viewport, and made the content frame scroll internally so the footer never clips.
- Darkened active overlay backdrops while retaining a restrained blur.
- Converted the phone inbox to a full-width top panel that animates in/out, caps at 60dvh, and contracts when its content is shorter.
- Added bottom-edge grab indicators and upward-swipe dismissal to the top search and inbox panels.
- Added a retained, darkened inbox scrim so click-out dismissal fades and slides the panel away instead of removing it immediately.
- Compacted phone inbox filters and row actions and disabled wrapping so their buttons stay on one line.

## Tablet applicability

- The heading change is global.
- Standard tablet Main currently uses side drawers/centered focus overlays rather than shared bottom half-sheets, so swipe-down behavior is not attached where the gesture would conflict with the tablet presentation.
- Existing tablet self-Verse focus borders were retained; the missing-border override existed only in phone CSS.
- Feed focus overlays now share viewport-centered mounting and long-content height constraints on tablet as well as phone.
- Inbox conversion remains phone-only; tablet retains its established anchored inbox treatment.

## Verification

- `npx eslint src/main/MainShell.jsx src/main/mobile/MobileOverlayPrimitives.jsx`
- `npx vite build`
- `npx playwright test tests/visual/mobile-feed-ui-refinement.spec.ts` — 4 passed
- `npx playwright test tests/visual/joined-verse-recipe-feed.spec.ts --grep "without flattening"` — 1 passed
- Existing targeted Friends Corner regression from `mobile-feed-phase2.spec.ts` passed during development.

## Audit notes

- A broader targeted run exposed two pre-existing test/harness mismatches unrelated to this change: a strict role query matches both `Settings` and `Verse Settings`, and one no-feed fixture does not render the `Create on Main` control its test expects. Neither product path was changed as part of this scope.
- Full-file lint of `FeedSection.jsx` remains blocked by four pre-existing unused share-flow variables. The changed heading line itself introduces no lint finding.

## Deferred

- No unrelated custom full-screen overlays or tablet side drawers were converted into bottom sheets.
