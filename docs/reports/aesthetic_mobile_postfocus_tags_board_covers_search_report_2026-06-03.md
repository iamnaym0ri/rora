# Aesthetic Mobile Post Focus Tags, Board Covers, And Feed Search Width Report

**Date:** 2026-06-03  
**Surface:** Aesthetic Verse phone UI  
**Status:** Fixed

## Fixed

- Post Focus now renders post hashtags under the action/comment row when a post has tags.
  - File: `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`
  - Regression: `aesthetic-phone-post-focus-phase3.spec.ts` now asserts the tag rail follows the action row in DOM order.

- Board cards now prioritize the display picture set at board creation.
  - File: `rora-frontend/src/verses/aestheticPhone/aestheticPhoneUtils.js`
  - API fields recognized include `displayImageUrl`, `display_image_url`, `coverImageUrl`, `cover_image_url`, `coverUrl`, and related display-picture aliases.

- Board cards now use the requested fallback display rules across Profile Boards and the full Boards screen.
  - New shared renderer: `rora-frontend/src/verses/aestheticPhone/AestheticPhoneBoardCover.jsx`
  - Consumers: `AestheticPhoneProfile.jsx`, `AestheticPhoneBoards.jsx`
  - CSS: `verse-aesthetic-phone.css`
  - Behavior:
    - Explicit board display picture: one full-cover image.
    - Four or fewer saved item images: grid using only the available images.
    - One saved item image: one full-cover image.
    - No saved item images: image icon on a black background.

- The Feed "Find a vibe" search affordance is slightly wider and centered.
  - CSS: `verse-aesthetic-phone.css`
  - Regression: `aesthetic-phone-feed-explore-phase2.spec.ts` asserts the pill stays at least 112px wide.

- Profile grid post activation now opens a consistent full-screen vertical post viewer from every tile.
  - File: `rora-frontend/src/verses/aestheticPhone/AestheticPhoneProfile.jsx`
  - The viewer is portaled to the phone shell and positioned as a shell-level route layer, so it no longer inherits tab-content padding, route transforms, or grid offsets.
  - The clicked post becomes the first vertical item, and the remaining posts keep the original profile tab order underneath it.
  - The back button and right-swipe gesture both exit the vertical viewer.
  - Regression: `aesthetic-phone-phase8a-visual-polish.spec.ts` asserts the viewer is outside the tab content/route pane, spans the full phone width, opens correctly from a later grid tile, preserves the requested order, and closes on right swipe.

## Partially Fixed

- None.

## Deferred

- None.

## Audit Mismatch Items

- None found. The board creation backend already persists uploaded display pictures through the existing `coverImage` form field and exposes them as board display image URLs, so no backend contract or Supabase change was needed.

## Verification

- `npx eslint src/verses/aestheticPhone/AestheticPhoneBoardCover.jsx src/verses/aestheticPhone/AestheticPhoneFeed.jsx src/verses/aestheticPhone/AestheticPhonePostFocus.jsx src/verses/aestheticPhone/AestheticPhoneProfile.jsx src/verses/aestheticPhone/AestheticPhoneBoards.jsx src/verses/aestheticPhone/aestheticPhoneUtils.js`
- `npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts -g "post page renders author/caption/tags/action bar and masonry related posts"`
- `npx playwright test tests/visual/aesthetic-phone-you-phase6.spec.ts -g "Boards quick rail"`
- `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts -g "feed and explore render real Phase 2 surfaces"`
- `npx playwright test tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts -g "profile post tabs show counts and grid opens vertical native post feed"`
