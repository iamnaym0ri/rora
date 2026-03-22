# Aesthetic iPad Tracker People Card Banner + Styling Report

Date: 2026-03-21

## Scope

Targeted update for the full Aesthetic tracker `Meet Like-Minded People` cards:

- resolve each card banner from the matched user's sub-account profile data
- resolve each card avatar from the same sub-account profile payload
- increase avatar size and soften the avatar border
- switch the matched display name styling to `Playwrite IS, cursive`

No matching logic, ranking, or click-through behavior was changed.

## Fixed

### 1. Resolved People card media from sub-account profile data

Updated:

- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`

Changes:

- imported `pickBanner`, `pickPfp`, and `safeUrl` from the shared aesthetic profile helper module
- updated `PeopleProfileWidget` to resolve:
  - banner from `user.profiledata`, `user.profileData`, or `user.profile`, then fallback to the top-level user object
  - avatar from the same profile-data-first path
- normalized relative media paths through `safeUrl`

Result:

- each People card now prefers the matched user's sub-account banner and profile picture instead of relying on only `user.banner`

### 2. Prepared the match card for visual avatar/name updates

Updated:

- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`
- `rora-frontend/src/verse.css`

Changes:

- added a dedicated `.atrkV3ov__matchDisplayName` hook on the matched user's display name
- increased the match avatar block from `50px` to `62px`
- softened the avatar border from a hard `2px` ring to a lighter `1px` border with a subtle shadow
- expanded the match body grid to fit the larger avatar cleanly
- changed the display name font to `Playwrite IS, cursive`

Result:

- the People cards now show a larger avatar with a softer, less harsh ring
- matched display names now use the requested handwriting-style font without affecting other tracker text

## Partially Fixed

- Visual verification on an authenticated iPad runtime was not executed in this pass.

## Deferred

- CSS verification/result details will be finalized after the style layer is updated.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
