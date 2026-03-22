# Aesthetic iPad Tracker Recommendations Overflow Fix Report

Date: 2026-03-21

## Scope

Targeted iPad-only fix for the full Aesthetic tracker `Stuff You Might Be Into` section:

- remove unintended horizontal overflow from the recommendations section
- keep recommendation cards and categories constrained to the modal width
- preserve horizontal scrolling only on the Boards and Content rails
- move Creators overflow into a vertical list scroller

No recommendation ranking, grouping, or open-intent behavior was changed.

## Fixed

### 1. Added recommendation-section hooks for scoped iPad layout control

Updated:

- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`

Changes:

- added `atrkV3ov__sectionGrid--recs` to the recommendations section
- added category modifiers:
  - `atrkV3ov__recCategory--boards`
  - `atrkV3ov__recCategory--content`
  - `atrkV3ov__recCategory--creators`

Result:

- the iPad overflow rules can target recommendation lanes precisely without affecting other tracker sections

### 2. Contained the iPad recommendations section to the modal width

Updated:

- `rora-frontend/src/verse.css`

Changes:

- added iPad-only `min-width: 0` and `overflow-x: hidden` guards on:
  - `.atrkOverlay__body`
  - `.atrkV3ov__body`
  - `.atrkV3ov__panelStage`
  - `.atrkV3ov__sectionGrid--recs`
- forced the recommendations section into a single vertical stack with:
  - `display: flex`
  - `flex-direction: column`
  - `width: 100%`
- constrained recommendation cards and categories to:
  - `width: 100%`
  - `max-width: 100%`
  - `min-width: 0`

Result:

- the recommendations section should no longer create unintended horizontal overflow across the tracker modal on iPad
- cards and categories now size against the modal padding instead of widening beyond it

### 3. Kept overflow only on the intended rails/lists

Updated:

- `rora-frontend/src/verse.css`

Changes:

- preserved horizontal scrolling on Boards and Content rails by constraining `.atrkV3ov__mediaTrack` and keeping:
  - `overflow-x: auto`
  - `overflow-y: hidden`
- converted the Creators lane into a bounded vertical scroller with:
  - `max-height: 304px`
  - `overflow-y: auto`
  - `overflow-x: hidden`
- added `min-width: 0` guards on creator, board, and post cards inside the recommendations section

Result:

- Boards and Content keep horizontal scrolling when they overflow
- Creators now scroll vertically when they overflow
- recommendation items are less likely to force width bleed through the modal

### 4. Moved vertical scrolling to each recommendation block

Updated:

- `rora-frontend/src/verse.css`

Changes:

- changed the iPad recommendations section from a simple vertical stack to a two-row grid:
  - `grid-template-rows: repeat(2, minmax(0, 1fr))`
- made each recommendation block (`Core Recommendations` / `Lately Recommendations`) the vertical scroll owner with:
  - `overflow-y: auto`
  - `overflow-x: hidden`
  - `scrollbar-width: thin`
- removed the creators-only `max-height: 304px` clamp and its inner vertical scroller
- restored recommendation category sections to their normal content height inside the block scroller

Result:

- each recommendation block now scrolls vertically on iPad when its sections overflow
- Boards, Content, and Creators can return to their normal section height inside the block
- Boards and Content still keep their own horizontal rails inside the vertically scrolling block

### 5. Restored creators-only inner vertical scrolling

Updated:

- `rora-frontend/src/verse.css`

Changes:

- kept the two main recommendation blocks as the primary vertical scroll owners
- restored a dedicated inner y-scroll only on the Creators section by setting:
  - `display: flex`
  - `flex-direction: column`
  - `max-height: 304px` on `.atrkV3ov__peopleList`
  - `overflow-y: auto`
  - `overflow-x: hidden`
- left Boards and Content without inner y-scroll so they continue to use only their horizontal rails

Result:

- the `Core Recommendations` and `Lately Recommendations` blocks still scroll vertically as blocks
- only the Creators section inside each block gets its own vertical scroller
- Boards and Content remain x-scroll only

### 6. Fixed the iPad recommendation block height chain

Updated:

- `rora-frontend/src/verse.css`

Changes:

- forced the iPad recommendations height chain to use real constrained heights by applying `height: 100%` and `overflow: hidden` on:
  - `.atrkOverlay__body`
  - `.atrkV3ov__body`
  - `.atrkV3ov__panelStage`
  - `.atrkV3ov__sectionGrid--recs`
- set the recommendations grid to:
  - `align-content: stretch`
  - `align-items: stretch`
  - `height: 100%`
- set each recommendation block to:
  - `height: 100%`
  - `max-height: 100%`

Result:

- the `Core Recommendations` and `Lately Recommendations` blocks are now actually height-constrained on iPad
- their `overflow-y: auto` behavior can activate instead of letting the blocks expand to content height
- the previous “no visible change” failure mode should be addressed by this stronger sizing path

### 7. Removed section-level vertical scrolling on iPad recommendations

Updated:

- `rora-frontend/src/verse.css`

Changes:

- removed effective section-level vertical scrolling from:
  - `.atrkV3ov__recCategory`
  - `.atrkV3ov__mediaRail`
  - `.atrkV3ov__mediaRail--grouped`
  - `.atrkV3ov__mediaGroup`
  - `.atrkV3ov__peopleList`
- replaced the previous mixed overflow settings with `overflow: visible` on recommendation section containers
- removed the creators list inner y-scroll by resetting:
  - `max-height: none`
  - `overflow: visible`
  - `padding-right: 0`

Result:

- the individual recommendation sections inside `Core Recommendations` and `Lately Recommendations` should no longer show y-axis scrollbars on iPad
- section content can now flow naturally, leaving block-level scrolling as the next layer to tune

### 8. Restored creators-only y-scroll inside its own section

Updated:

- `rora-frontend/src/verse.css`

Changes:

- constrained the iPad `Creators` recommendation section with:
  - `min-height: 220px`
  - `height: 220px`
  - `max-height: 220px`
  - `overflow: hidden`
- restored vertical scrolling only inside the creators list by setting:
  - `height: 100%`
  - `flex: 1 1 0`
  - `overflow-y: auto`
  - `overflow-x: hidden`
  - `scrollbar-width: thin`

Result:

- the `Creators` section now keeps its cards inside its own bounds on iPad
- only the creators list regains a y-axis scrollbar
- `Boards` and `Content` remain free of y-axis section scrolling

### 9. Fixed the collapsed creators section height

Updated:

- `rora-frontend/src/verse.css`

Changes:

- replaced the previous creators-only height cap with an explicit visible section height
- made the creators list fill that section height directly
- increased that explicit creators section height from `220px` to `252px` so the third creator entry is visible on iPad without changing the scroll model

Result:

- the `Creators` section should no longer collapse or appear missing on iPad
- it now keeps a stable visible height while the inner list handles y-axis scrolling

## Deferred

- No recommendation card visual redesign was included.
- No changes were made to recommendation data, sorting, or matching heuristics.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
