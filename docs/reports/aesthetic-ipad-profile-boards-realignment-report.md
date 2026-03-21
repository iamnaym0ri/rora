# Aesthetic iPad Profile + Boards Realignment Report

## Summary
- Replaced the tablet Aesthetic Profile section route from the expanded desktop split-view block to the real `AestheticProfileBlock`.
- Kept the centered search-result profile overlay on `AestheticProfileExpandedBlock`.
- Reused the expanded profile's board pane and post viewer in shared form for the tablet Boards section and tablet viewers.
- Replaced the old tablet masonry viewer with a profile-origin one-column vertical stream.

## Main Changes
- `rora-frontend/src/verseNav.jsx`
  - tablet `/profile` and `/profile/:id` now mount `aestheticProfile`
  - added `OPEN_AESTHETIC_TABLET_BOARD_SECTION`
  - extended tablet board/viewer route-state payloads with `identity`, `readOnly`, and `fromBoardId`
- `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
  - now supports self or remote `subAccId`
  - added remote identity/privacy fetch path
  - hides expand/close in tablet section mode
  - profile posts now open tablet vertical viewer
  - board cards now route to tablet Boards
  - `View all` now routes to the tablet Boards placeholder state
- `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`
  - new shared board/post renderer module
  - contains shared `BoardFocusPane` and `PostViewerPane`
  - preserves existing board-item comments/reply/like/save flows
- `rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx`
  - now renders the shared board pane instead of tablet masonry feed
  - keeps placeholder for manual Boards nav with no selection
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx`
  - profile source now renders a one-column stacked post stream
  - board source now renders the shared single-post board viewer
  - added tablet double-tap-like for the profile-origin vertical stream
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
  - now routes tablet-origin board/post intents with shared identity/read-only context
- `rora-frontend/src/verse.css`
  - added small tablet viewer stream styles
  - added missing `aprof` empty-state text styles used by remote/read-only profile mode

## Verification
- `npm run build` in `rora-frontend` passed.

## Manual QA Still Needed
- Tablet `/verse/aesthetics/profile` should now show the real profile block instead of the expanded split layout.
- Tablet `/verse/aesthetics/profile/:id` should load remote profile data in the same real-profile visual language.
- Profile post click should open the one-column stream with clicked post first.
- Board card click should route to Boards and render the shared board pane.
- Board item click should open the shared single-post board viewer, not the vertical stream.
- Manual dock click on Boards and `View all` from Profile should still show the placeholder.
- Centered search-result overlay should remain on the expanded profile UI.
