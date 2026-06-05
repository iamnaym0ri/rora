# Mobile Panel Rise Entrance Standardization

Date: 2026-05-31

## Scope

Standardized phone bottom-panel entrances so swipe-down style panels appear as if they were swiped up from the bottom instead of spawning in place.

## Fixed

- Updated shared mobile bottom sheet styling in `rora-frontend/src/main/main.css`.
- Moved the rise entrance from only `.main-mobile-sheet.is-swipeable` to all `.main-mobile-sheet.is-bottom` panels.
- Expanded the scrim fade to follow all bottom sheets, not only swipeable sheets.
- Preserved swipe-drag behavior by keeping `will-change: transform` on `.is-swipeable` sheets and keeping the closing transition on bottom sheets.
- Added the same rise entrance to the custom mobile composer sheet.
- Added the same rise entrance to the mobile share sheet.

## Already Covered

- Media comments already open from `translateY(100%)` to `translateY(0)`.
- Profile edit already uses a bottom-sheet rise keyframe.
- Verse preview drawer already sits offscreen at `translateY(102%)` and transitions up when opened.

## Partially Fixed

- None.

## Deferred

- Centered modals and top-position drawers were not converted to bottom-rise behavior because they are not bottom swipe-down panels.
- No browser screenshot pass was run in this turn.

## Audit Mismatch Items

- The working tree contains unrelated pre-existing frontend changes. This report covers only the mobile panel entrance standardization done in this turn.

## Verification

- Ran `npm run build` in `rora-frontend/`.
- Result: Passed. Vite still reports the existing large chunk size warnings.
