# Mobile Verse Preview Nav Overlay Fix - 2026-05-31

## Summary
- Fixed: The Rora mobile bottom dock is hidden while the dedicated verse preview drawer is open.
- Fixed: The Rora mobile bottom dock is hidden while the Verse Hub detail or action bottom sheet is open.
- Fixed: Verse Hub mobile detail and action sheets now close each other before opening, preventing stacked sheet states.

## Files Changed
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/sections/VersesSection.jsx`

## Implementation Details
- Added phone-only `:has(...)` rules that move the global `.main-mobile-dock` offscreen and disable interaction when:
  - `.main-verse-preview-page.is-phone-preview.is-phone-drawer-open` is present.
  - `.main-verses-section.is-phone-verses .main-mobile-sheet-layer` is present.
- Updated mobile verse card handlers so opening the detail sheet clears `phoneActions`, and opening the actions sheet clears `phoneDetail`.

## Deferred
- No backend or Supabase changes were needed.
- No request/response contracts changed.

## Verification
- Passed: `npm run build` from `rora-frontend/`.
- Note: Vite reported existing large chunk warnings, but the build completed successfully.
