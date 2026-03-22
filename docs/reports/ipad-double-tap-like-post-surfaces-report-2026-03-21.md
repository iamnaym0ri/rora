# iPad Double Tap Like Post Surfaces Report

Date: 2026-03-21

## Scope

Added double-tap-to-like behavior for post media on iPad-targeted surfaces in:

- Aesthetic verse post focus
- Rora Main feed tablet post tiles
- Rora Main profile tablet focused-post views

The request was scoped to post-like surfaces on iPad UI. Existing like endpoints and optimistic update flows were preserved.

## Fixed

### 1. Added a shared double-tap action helper

Updated:

- `rora-frontend/src/utils/useDoubleTapAction.js`

Changes:

- added a shared touch/click double-tap helper with:
  - touch start / move / end tracking
  - tap distance and timing thresholds
  - delayed single-tap fallback support
  - double-click support for non-touch pointer use
- designed the helper so single-tap actions can be delayed and cancelled when a second tap becomes a double tap

Result:

- post media surfaces can now share one gesture model instead of duplicating touch timing logic

### 2. Added double-tap like to Aesthetic post focus media

Updated:

- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`

Changes:

- wired the new helper into the post-focus media carousel viewport
- limited the gesture to the aesthetic tablet path
- made the gesture one-way for liking:
  - double tap likes an unliked post
  - double tap does not unlike an already liked post

Result:

- users can double tap the post media in Aesthetic iPad post focus to like the post

### 3. Added tablet double-tap like to Main feed post media

Updated:

- `rora-frontend/src/main/sections/FeedSection.jsx`

Changes:

- added `enableDoubleTapLike` support to `JoinedVerseMediaTile`
- attached the gesture only to the actual media hit areas:
  - `.main-media-carousel-viewport`
  - `.main-media-single`
- delayed single-tap overlay opening on tablet so a second tap can turn into a like instead of immediately opening the media overlay
- kept keyboard open behavior unchanged
- kept the existing like button behavior and backend endpoint unchanged

Result:

- on Main iPad feed tiles, a single tap still opens media
- a double tap on the post media now likes the post

### 4. Added tablet double-tap like to Main profile focused-post media

Updated:

- `rora-frontend/src/main/sections/ProfileSection.jsx`

Changes:

- added focused-post tap refs and generated handlers at the section level
- wired double-tap like onto both focused-post media viewport render paths
- kept the gesture one-way for liking only

Result:

- on Main iPad profile post viewers, double tapping the post media likes the post

## Partially Fixed

### 1. Main profile tweet viewers were not changed

Reason:

- the request was for post-like surfaces
- the focused tweet media paths use separate interaction flows and were left untouched to keep the diff narrow

## Deferred

- No new heart-burst or tap-like animation was added.
- No desktop-only post surfaces were changed.
- Existing Aesthetic profile shared-view double-tap behavior was left as-is because it already supported double-tap like.

## Audit Mismatch

- None found during this pass.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- passed
