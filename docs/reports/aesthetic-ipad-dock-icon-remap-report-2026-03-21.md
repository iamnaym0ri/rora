# Aesthetic iPad Dock Icon Remap Report

Date: 2026-03-21

## Scope

Targeted iPad-only bottom dock icon remap:

- keep the draggable Aesthetic tracker button on the plural sparkles icon
- switch the dock `Feed` button to the previous boards/gallery icon
- switch the dock `Boards` button to the lucide image icon

No dock routing or tablet navigation behavior was changed.

## Fixed

### 1. Remapped the Aesthetic iPad dock icons

Updated:

- `rora-frontend/src/verseNav.jsx`

Changes:

- imported `ImageI` from `svg.jsx`
- changed the iPad dock `Feed` icon from `SparklesI` to `PersonalS`
- changed the iPad dock `Boards` icon from `PersonalS` to `ImageI`
- left the draggable tracker rail button on `SparklesI`

Result:

- only the draggable Aesthetic tracker button uses the plural sparkles icon
- the dock `Feed` button now matches the previous boards/gallery icon
- the dock `Boards` button now uses the lucide image icon

## Deferred

- No icon sizing changes were made to the bottom dock in this pass.
- No laptop dock/nav icons were changed.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- `npm run build` passed in `rora-frontend`
- existing Vite large-chunk warnings remained, but no compile errors were introduced by this pass
