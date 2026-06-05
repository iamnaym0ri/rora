# Mobile Profile Tabs Inset Fix - 2026-05-31

## Summary
- Fixed: The active mobile profile tab no longer reaches the segmented control edge.

## Files Changed
- `rora-frontend/src/main/main.css`

## Implementation Details
- Located the phone-only profile segmented control styles under `.main-profile-section.is-phone-profile .main-profile-tabs`.
- Restored horizontal inset on the tab rail with `padding: 10px 12px`.
- Added `box-sizing: border-box` and `min-width: 0` so the tab labels continue to truncate cleanly inside the reduced available width.

## Deferred
- No backend or Supabase changes were needed.
- No request/response contracts changed.

## Verification
- Passed: `npm run build` from `rora-frontend/`.
- Note: Vite reported existing large chunk warnings, but the build completed successfully.
