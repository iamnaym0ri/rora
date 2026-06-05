# Mobile Profile Saved Swipe State Fix - 2026-05-31

## Summary
- Fixed: Mobile profile focused-post view now switches its post source when the user switches between content and saved.
- Fixed: The Saved tab no longer leaves the focused viewer rendering the user's content posts on phone.
- Added: Phone profile stream supports horizontal swipe navigation: swipe left from content to saved, swipe right from saved to content.

## Files Changed
- `rora-frontend/src/main/sections/ProfileSection.jsx`

## Implementation Details
- Expanded the existing focused-post source sync from tablet-only to tablet and phone.
- Added `selectProfileMode()` so tab clicks update both `mode` and focused-post source state in one path.
- Added phone-only swipe start/end handlers on `.main-profile-stream-shell`, using the same horizontal-dominant threshold style as mobile messages.

## Deferred
- No backend or Supabase changes were needed.
- No request/response contracts changed.

## Verification
- Passed: `npm run build` from `rora-frontend/`.
- Note: Vite reported existing large chunk warnings, but the build completed successfully.
