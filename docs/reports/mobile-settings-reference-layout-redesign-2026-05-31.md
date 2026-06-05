# Mobile Settings Reference Layout Redesign

Date: 2026-05-31

## Scope

Restyled the phone versions of Rora Main settings and Verse settings toward the provided reference: pure black background, stacked settings index, compact dark grouped panels, Rora pink toggles, and quieter control typography.

## Fixed

- Updated `rora-frontend/src/main/main.css` phone settings rules only.
- Converted Main Settings mobile rail from horizontal pills into a stacked settings index with dark rows, pink circular markers, and trailing chevrons.
- Converted Verse Settings mobile rail to the same stacked index treatment.
- Kept the overall settings shell pure black.
- Restyled grouped settings cards into compact control panels with dark `#0b0b0f` surfaces and tighter row spacing.
- Changed active phone toggles to the Rora pink accent `#ff4f9a`, including a smaller mobile switch size and white thumb.
- Updated enforced badges to a subdued gold treatment matching the reference direction.
- Applied the same title, panel, row, and toggle visual language across Main Settings and Verse Settings.

## Partially Fixed

- The current mobile implementation still renders the stacked index and settings content in one scroll flow. It matches the visual language, but it does not yet split index and section detail into separate navigation screens.

## Deferred

- No screenshot/browser visual pass was run in this turn.
- A future interaction pass could make tapping an index row open a dedicated section screen with a back-to-index action.

## Audit Mismatch Items

- The repository had unrelated pending frontend changes before this task. This report covers only the mobile settings visual redesign.

## Verification

- Ran `npm run build` in `rora-frontend/`.
- Result: Passed. Vite still reports the existing large chunk size warnings.
