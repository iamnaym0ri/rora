# Aesthetic iPad Feed Header Clear Button Report

Date: 2026-03-21

## Scope

Targeted iPad-only Aesthetic feed header update:

- add an exit button in the feed header when the user is viewing a filtered or seeded aesthetic feed
- return the feed to the original mixed Aesthetic feed when that button is pressed

No desktop feed header behavior was changed.

## Fixed

### 1. Added a tablet header clear button for filtered or seeded feed views

Updated:

- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/verse.css`

Changes:

- added `showTabletClearButton` so the iPad feed header only shows the exit button when an `aestheticFilter` or `feedSeed` is active
- added `clearTabletFeed` to reset the current tablet feed view:
  - clears `aestheticFilter` back to `null` when the user is viewing a specific aesthetic filter
  - clears `feedSeed` when the user is viewing a seeded Explore/search feed
- rendered an `X` button in the far-right side of the iPad feed header
- added a dedicated `.af-btnClear` style so the header clear button reads as a compact exit control

Result:

- iPad users can now leave a specific aesthetic feed view directly from the header
- pressing the header `X` returns the feed to the mixed default Aesthetic feed

## Deferred

- No desktop feed header controls were changed.
- No feed request or routing contracts were changed.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- passed
