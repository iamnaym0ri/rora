# Main Messages Image Attachment Viewer Report - 2026-06-05

## Fixed

- Updated the shared-post verse deep-link prompt so the device-wide overlay is pure black, the card background is dark, the card/close borders are white, and only the primary action button uses the Rora accent color.
- Changed Main DM image attachments from external-link anchors to in-DM buttons that open a full-screen image viewer.
- Applied the same full-view image behavior to Look Into DM image attachments.
- Added a top-right circular back button to the image viewer and Escape-key close support.
- Locked body scroll while the image viewer is open so the conversation does not move behind the full-view layer.
- Adjusted the shared-post deep-link prompt primary button to use the pink Rora accent at lower opacity instead of a solid fill.

## Deferred

- File attachments still open/download through their existing link behavior.
- No database migration was needed.

## Verification

- `git diff --check -- rora-frontend/src/main/messages/MessagesSection.jsx rora-frontend/src/main/main.css`
  - Passed.
- `npm --prefix rora-frontend run build`
  - Passed. Vite emitted the existing chunk-size warning only.
- `npm --prefix rora-frontend run test:visual -- mobile-messages-phase3.spec.ts`
  - Passed: 7/7 tests.
- `git diff --check -- rora-frontend/src/main/main.css`
  - Passed after the button color/opacity follow-up.
- `npm --prefix rora-frontend run build`
  - Passed after the button color/opacity follow-up. Vite emitted the existing chunk-size warning only.
