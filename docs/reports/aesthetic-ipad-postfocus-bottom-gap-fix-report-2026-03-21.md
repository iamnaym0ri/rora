# Aesthetic iPad Post Focus Bottom Gap Fix Report

Date: 2026-03-21

## Scope

Targeted iPad-only fix for the Aesthetic post-focus layout:

- remove the visible gap between the related-posts section and the bottom edge of the post-focus view
- preserve the existing whole-page post-focus scroll behavior on iPad

No desktop post-focus layout or post data logic was changed.

## Fixed

### 1. Removed the extra bottom gap without changing scroll ownership

Updated:

- `rora-frontend/src/verse.css`

Changes:

- changed the iPad `.v-postFocus-scroll` container to:
  - `height: 100%`
  - `overflow: auto`
  - `padding: 10px 10px 0`
- set `.v-postFocus-related` on iPad to:
  - `height: auto`
  - `max-height: none`
  - `overflow: visible`
  - `border-bottom-left-radius: 0`
  - `border-bottom-right-radius: 0`
  - `border-bottom: 0`

Result:

- the small bottom gap below the related-posts area is removed by trimming the iPad bottom padding
- the full post-focus view remains the main vertical scroll container

## Partially Fixed

### 1. Earlier flex-fill attempt caused a scroll regression and was rolled back

Notes:

- an earlier version moved iPad post-focus toward a flex-fill layout for the related section
- that version interfered with the expected whole-page scroll behavior
- the final state reverts to the simpler, original scroll model and keeps only the bottom-gap-safe overrides above

## Deferred

- No restyling of the related-posts cards was included.
- No desktop post-focus spacing was changed.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- passed
