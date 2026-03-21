# iPad Messages Global Chat Title Size Report

Date: 2026-03-21

## Scope

Apply a single visual adjustment in the iPad Aesthetic Messages thread list:

- increase the pinned `Global chat` thread title font size by 10% relative to the standard thread title size

No thread logic, routing, unread handling, avatar behavior, or other typography rules were changed in this pass.

## Fixed

Updated `rora-frontend/src/verse.css` to add a scoped override for the pinned global-chat row:

- `.v-dmThread--global .v-dmThread-title { font-size: 1.1rem; }`

Base thread titles remain at `1rem`, so the pinned `Global chat` row now renders 10% larger than the rest.

## Partially Fixed

None in this pass.

## Deferred

None in this pass.

## Audit Mismatch

None found for the requested scope.

## Verification

Concrete verification performed:

- ran `npm run build` in `rora-frontend`
- build completed successfully with no compile errors

Not performed in this pass:

- authenticated live iPad runtime QA

## Files Changed

- `rora-frontend/src/verse.css`
