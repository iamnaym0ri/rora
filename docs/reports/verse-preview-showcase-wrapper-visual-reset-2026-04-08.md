# Verse Preview Showcase Wrapper Visual Reset

Date: 2026-04-08

## Summary

This follow-up makes the preview page container with class `main-verse-preview-showcaseWrap` explicitly UI-invisible while preserving its layout role.

## Fixed

- Set `.main-verse-preview-showcaseWrap` to:
  - `background: transparent`
  - `border: none`
  - `border-radius: 0`
  - `box-shadow: none`
  - `backdrop-filter: none`
  - `-webkit-backdrop-filter: none`

## Intentionally Preserved

- `flex: 1`
- `min-height: 0`
- All hero card styling
- All right-side stats card styling
- Existing preview behavior outside this wrapper

## Files Changed

- `rora-frontend/src/main/main.css`

## Verification

- Ran `npm run build` in `rora-frontend`
- Result: success

## Notes

- Existing Vite chunk-size warning remains unchanged
- This pass only hardened the wrapper against visible UI styling
