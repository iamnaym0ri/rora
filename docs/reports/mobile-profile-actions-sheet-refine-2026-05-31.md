# Mobile Profile Actions Sheet Refinement

Date: 2026-05-31

## Scope

Refined the phone-only profile actions sheet so the grab bar is thinner, the content sits closer to the bottom with only a small inset, and swipe-down-to-close resolves with a visible closing transition.

## Fixed

- Located the styling in `rora-frontend/src/main/main.css` under the phone profile sheet overrides.
- Added an action-sheet-specific selector using `.main-mobile-sheet:has(.main-mobile-action-list)` so the tighter spacing applies to the profile actions sheet without shrinking the friends sheet.
- Reduced the profile actions sheet top padding and bottom padding while preserving safe-area support.
- Reduced the visible handle from the profile default `5px` height to a thinner `3px` action-sheet handle, while keeping padded touch area for swipe usability.
- Updated swipeable mobile sheets in `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx` to animate down briefly before calling `onClose` after a successful swipe threshold.
- Added `.is-closing` CSS for the sheet transform and scrim fade so the downward gesture does not pop out immediately.

## Partially Fixed

- None.

## Deferred

- No browser screenshot pass was run in this turn. The change was verified with a production frontend build.

## Audit Mismatch Items

- The worktree already contains unrelated local changes in several frontend files. This report only covers the profile actions sheet refinement and shared swipe-close polish made for this task.

## Verification

- Ran `npm run build` in `rora-frontend/`.
- Result: Passed. Vite still reports the existing large chunk size warnings after build.
