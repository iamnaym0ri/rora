# Aesthetic iPad Tracker Timeline Overflow Fix Report

Date: 2026-03-21

## Scope

Targeted iPad-only fix for the full Aesthetic tracker `Timeline` section:

- stop the full overlay body from horizontally and vertically scrolling because of timeline layout overflow
- keep the two timeline cards contained to the modal width
- allow horizontal scrolling only on the actual timeline lane scroller

No tracker data logic, timeline selection logic, or non-timeline tracker sections were changed.

## Fixed

### 1. Added section-state class for tracker overlay

Updated:

- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`

Change:

- the full tracker overlay root now includes `is-section-${activeSection}`

Result:

- iPad timeline fixes can be scoped to the Timeline tab only instead of affecting the Aesthetic, People, or Recommendations sections

### 2. Contained the iPad timeline section inside the modal

Updated:

- `rora-frontend/src/verse.css`

Changes:

- added iPad modal `min-width: 0` guards on:
  - tracker body
  - panel stage
  - section grid host
- added Timeline-tab-only overflow containment on:
  - `.atrkOverlay__body`
  - `.atrkV3ov__body`
  - `.atrkV3ov__panelStage`
- forced the iPad timeline section to a single-column, two-row grid using:
  - `grid-template-columns: 1fr`
  - `grid-template-rows: repeat(2, minmax(0, 1fr))`
- forced each timeline card to:
  - `width: 100%`
  - `max-width: 100%`
  - `min-width: 0`
  - `overflow: hidden`

Result:

- the Core Timeline and Lately Timeline cards now stay inside the modal width on iPad
- the outer overlay body should no longer create the horizontal scrollbar from these cards
- the outer overlay body should no longer vertically scroll because of the timeline card layout itself

### 3. Left scrolling only on the actual timeline lane

Updated:

- `rora-frontend/src/verse.css`

Changes:

- kept horizontal overflow on `.atrkV3ov__laneScroller`
- explicitly blocked vertical overflow on that scroller
- kept the lane wrapper/detail constrained to the card width

Result:

- only the timeline lane itself should scroll horizontally on iPad
- the selected detail panel below each lane should remain inside the card instead of widening the overlay

### 4. Increased the iPad timeline card height and modal height

Updated:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse.css`

Changes:

- increased the iPad full tracker modal shell from:
  - `height: min(920px, calc(100dvh - 48px))`
  - `maxHeight: calc(100dvh - 48px)`
- to:
  - `height: min(1040px, calc(100dvh - 16px))`
  - `maxHeight: calc(100dvh - 16px)`
- increased the Timeline tab row floor from:
  - `grid-template-rows: repeat(2, minmax(0, 1fr))`
- to:
  - `grid-template-rows: repeat(2, minmax(360px, 1fr))`
- increased each iPad timeline card minimum height to:
  - `min-height: 360px`

Result:

- the Core Timeline and Lately Timeline cards have more vertical room for the detail tiles and prediction copy
- the iPad full tracker modal grows with them instead of clipping the bottom edge
- the timeline lane remains the only intended horizontal scroller

## Partially Fixed

- Manual authenticated iPad runtime confirmation was not executed in this pass.

## Deferred

- No visual restyling of timeline cards was included.
- No timing/animation changes were made to timeline nodes.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
