# Aesthetic iPad Tracker Rail Icon Swap Report

Date: 2026-03-21

## Scope

Targeted iPad-only visual update for the draggable Aesthetic tracker rail button:

- replace the star icon with the sparkle icon already defined in `svg.jsx`

No behavior, drag logic, or tracker-open interaction was changed.

## Fixed

### 1. Swapped the tracker rail button icon

Updated:

- `rora-frontend/src/verseNav.jsx`

Changes:

- removed the `StarI` import from `verseNav.jsx`
- replaced the previous singular sparkle usage with the plural `SparklesI` icon export from `svg.jsx`
- changed the draggable tracker rail button from:
  - `<StarI size={20} />`
- to:
  - `<SparklesI size={20} />`
- updated the iPad tracker rail button style to:
  - `display: inline-flex`
  - `align-items: center`
  - `align-content: center`
  - `justify-content: center`
  - `width: fit-content`
  - `height: fit-content`
  - `padding: 20px`
  - `border-radius: 50%`
- aligned the button SVG override to `20px`

Result:

- the draggable Aesthetic tracker button now uses the plural sparkles icon from `svg.jsx`
- the draggable tracker button now uses fit-content sizing with centered inline-flex layout
- the icon is rendered at `20px` while the padded circular button keeps the control visually prominent

## Deferred

- No tracker button sizing or positioning changes were included.
- No tablet widget behavior changes were made.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
