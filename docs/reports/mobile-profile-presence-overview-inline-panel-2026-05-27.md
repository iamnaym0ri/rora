# Mobile Profile Presence + Overview Inline Panel - 2026-05-27

## Fixed

- Repositioned the viewed-profile online indicator on the main profile picture so it sits cleaner on the circular top-right edge.
- Converted the phone Overview subaccount panel from a modal bottom sheet into an inline scroll panel that is always present below the selected subaccount card.
- Updated phone Overview panel opening so slot taps and the Open panel action smoothly scroll the inline panel into full view.
- Kept the search, stats, and slot rail reachable by normal downward scrolling from the panel.
- Added a lightweight panel grip/header and refined phone Overview tap transitions for slot chips, primary card, panel tabs, and the panel enter control.
- Removed the Overview-specific `MobileBottomSheet` dependency and body-scroll locking for the old panel overlay.

## Partially Fixed

- The inline panel now peeks below the selected subaccount card on normal phone heights. Very short phone viewports may only show the handle/edge until the user scrolls slightly because the selected-card content still needs room for avatar, metrics, bio, and actions.

## Deferred

- No visual screenshot pass was run in this environment. The production build verifies the component and CSS compile successfully.

## Audit Mismatch

- None found for this change.

## Verification

- Ran `npm run build` in `rora-frontend`; build completed successfully.
- Vite still reports the existing large chunk size warning.
