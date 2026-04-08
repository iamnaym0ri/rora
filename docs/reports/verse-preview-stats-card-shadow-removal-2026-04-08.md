# Verse Preview Stats Card Shadow Removal

Date: 2026-04-08

## Summary

Investigated the faint shadow visible under the right-side stats card on the verse preview page.

## Root Cause

- The preview stats card uses `.main-myverses-showcaseInfoCard`
- That shared selector includes `box-shadow: 0 18px 42px rgba(0,0,0,.22);`
- On the preview page, that inherited shadow was producing the faint bottom haze visible beneath the card

## Fixed

- Added a preview-only override:
  - `.main-myverses-showcaseInfoCard.is-preview-page { box-shadow: none; }`

## Files Changed

- `rora-frontend/src/main/main.css`

## Verification

- Ran `npm run build` in `rora-frontend`
- Result: success

## Notes

- Existing Vite chunk-size warning remains unchanged
- This fix is scoped to the preview page only and does not remove the shared card shadow elsewhere
