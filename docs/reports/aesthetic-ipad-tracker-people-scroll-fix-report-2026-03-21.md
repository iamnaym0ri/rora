# Aesthetic iPad Tracker People Scroll Fix Report

Date: 2026-03-21

## Scope

Targeted iPad-only fix for the full Aesthetic tracker `Meet Like-Minded People` section:

- stop the outer People tab layout from spilling through the tracker modal
- keep each `Core Matches` and `Lately Matches` card clipped to its own bounds
- move vertical scrolling into each match list instead of letting the section body overflow

No people recommendation logic, ranking, or profile-open behavior was changed.

## Fixed

### 1. Contained the iPad People tab inside the tracker modal

Updated:

- `rora-frontend/src/verse.css`

Changes:

- added iPad-only `min-height: 0` and `overflow: hidden` guards on:
  - `.atrkOverlay__body`
  - `.atrkV3ov__body`
  - `.atrkV3ov__panelStage`
  - `.atrkV3ov__sectionGrid--people`

Result:

- the People tab no longer lets its section layout overflow through the modal on iPad

### 2. Gave each match block its own contained scroll area

Updated:

- `rora-frontend/src/verse.css`

Changes:

- forced each `.atrkV3ov__peopleCard` to clip overflow
- made each `.atrkV3ov__matchGrid` the vertical scroll owner with:
  - `overflow-y: auto`
  - `overflow-x: hidden`
  - `overscroll-behavior: contain`
  - `scrollbar-width: thin`
  - `align-content: start`

Result:

- `Core Matches` and `Lately Matches` now keep their own content inside the card
- long match lists scroll inside the individual card instead of bleeding into the next block

### 3. Added width guards for the iPad match widgets

Updated:

- `rora-frontend/src/verse.css`

Changes:

- added `min-width: 0` guards on:
  - `.atrkV3ov__matchWidget`
  - `.atrkV3ov__matchBody`
  - `.atrkV3ov__matchMain`

Result:

- match card content is less likely to force unintended width overflow inside the People panels

### 4. Added explicit vertical gaps between people cards

Updated:

- `rora-frontend/src/verse.css`

Changes:

- changed the iPad People-tab match list from the generic grid flow to a vertical stack using:
  - `display: flex`
  - `flex-direction: column`
  - `gap: 14px`
- forced each match widget to behave as a fixed list item with:
  - `display: block`
  - `flex: 0 0 auto`
- added a small bottom padding inside the list scroller

Result:

- each person card now has a clear gap below it on iPad
- the list can grow longer without cards visually collapsing into each other because the per-card scroll area now handles the extra length

## Partially Fixed

- Manual authenticated iPad runtime confirmation was not executed in this pass.

## Deferred

- No visual redesign of the People cards was included.
- No changes were made to people matching logic or recommendation ordering.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
