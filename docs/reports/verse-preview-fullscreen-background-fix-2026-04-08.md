# Verse Preview Fullscreen Background Fix

Date: 2026-04-08

## Summary

The verse preview page background image was constrained to the inner `.main-verse-preview-showcaseWrap` container instead of filling the viewport. This made the preview image appear boxed into the content shell rather than occupying the full screen behind the preview experience.

## Root Cause

- The preview background image was being applied inline in `VersePreviewPage.jsx` on `.main-verse-preview-showcaseWrap`.
- `.main-verse-preview-showcaseWrap` sits inside the standard `.main-section` content shell, so the background could only ever render within that bounded area.
- The actual viewport-level layout remained black because there was no dedicated full-screen background layer for the preview route.

## Changes Made

### Fixed

- Added a dedicated viewport background element to the preview page in:
  - `rora-frontend/src/pages/VersePreviewPage.jsx`
- Styled that new background element as a fixed, full-screen layer with `background-size: cover` in:
  - `rora-frontend/src/main/main.css`
- Removed the old constrained background-image application from `.main-verse-preview-showcaseWrap` so the preview image is no longer boxed into the inner content wrapper.
- Kept the existing preview card structure intact so the fix stays limited to background behavior.

## Files Changed

- `rora-frontend/src/pages/VersePreviewPage.jsx`
- `rora-frontend/src/main/main.css`

## Verification

### Verified

- Ran `npm run build` in `rora-frontend`
- Result: success

### Build Notes

- Vite still reports the pre-existing large chunk size warning.
- No new build errors were introduced by this fix.

## Status

### Fixed

- Verse preview background image now renders as a viewport-level full-screen background instead of being constrained to the inner showcase wrapper.

### Deferred

- No additional visual restyling was performed beyond the fullscreen background fix requested in this pass.
