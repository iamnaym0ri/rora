# Aesthetic iPad Tracker Runtime Fix Report

Date: 2026-03-21

## Scope

Targeted runtime-fix pass after the tracker rail icon swap:

- fix the missing `SparkleIcon` reference in the Aesthetic iPad bottom dock
- keep the draggable tracker rail button on the plural `Sparkles` icon
- fix the React missing-key warning surfaced from `NavbarBlock`

No tracker behavior, routing, or dock interaction logic was changed.

## Fixed

### 1. Fixed the bottom dock icon reference after the sparkles swap

Updated:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/assets/svg.jsx`

Changes:

- changed the Aesthetic iPad bottom dock `Feed` icon from the removed `SparkleIcon` reference to `SparklesI`
- updated `SparklesI` to accept an optional `size` prop while preserving its `18px` default
- set the draggable tracker rail button to use `SparklesI size={24}`

Result:

- the Aesthetic iPad dock no longer throws `ReferenceError: SparkleIcon is not defined`
- the draggable tracker rail button keeps the plural sparkles icon and renders larger

### 2. Fixed the React key warning in NavbarBlock

Updated:

- `rora-frontend/src/blocks/features/navBarBlock.jsx`

Changes:

- removed the unkeyed fragment returned by `renderBtn`
- changed the profile-icon branch to return a keyed top-level `<span>`
- kept the normal button branch keyed at the top-level button element

Result:

- `NavbarBlock` no longer renders an unkeyed top-level child in mapped lists
- the React warning about unique `key` props should be resolved

## Deferred

- No visual redesign of the nav bar or bottom dock was included.
- No laptop-specific navbar behavior was changed.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
