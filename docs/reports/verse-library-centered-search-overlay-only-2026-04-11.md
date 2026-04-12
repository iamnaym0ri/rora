# Verse Library Centered Search And Overlay-Only Search Report

Date: 2026-04-11

## Scope
- Narrow Verse Library search behavior follow-up only.
- Keep the search bar visually centered while empty and while typing.
- Prevent the underlying Verse Library shelves from changing during search.

## Problem
- The library search bar only used its centered layout while empty, then reverted to the old left-starting style once text was entered.
- The input width behavior left visible dead space on the right side, which made the placeholder/text feel off-center.
- Typing in the library search also changed the underlying Verse Library shelves into a search-results layout, even though the dropdown was already acting as the intended search overlay.

## Discovery
- The centered search styling was only applied when the field was empty.
- The library shelves were still bound to `verseBrowseSearch`, which caused:
  - `/verses/discover` browse reloads while typing
  - `buildDiscoverShelves()` to switch the page body into `Search results`

## Fixed
- Made the Verse Library search bar keep its centered search layout for both:
  - placeholder state
  - typed query state
- Switched the centered library search input to content-sized behavior so the visible text block no longer reserves unnecessary right-side width.
- Kept the search icon on the left side of the centered search group.
- Removed the query coupling from the underlying Verse Library shelves so searching now behaves as overlay-only:
  - the dropdown results update
  - the library rows underneath stay in their normal layout

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
