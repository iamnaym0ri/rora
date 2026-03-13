# Desktop Visual Consistency Report

Date: March 13, 2026

## Scope

This pass implemented the desktop visual consistency instructions from `docs/parkingLot.md` with the following non-negotiable constraint:

- Baseline desktop styling was treated as sacred.
- No background, color, blur, opacity, shadow, gradient, or translucency values were changed.
- No desktop layout restructuring was introduced.
- The work was limited to desktop-class scaling behavior, safe sizing primitive conversions, and visual regression coverage.

## Source of Truth Used

I re-read `docs/parkingLot.md` and used it as the active instruction set for this pass.

I explicitly did **not** follow the earlier direction in `docs/visual-consistency-plan.md`, because that document described tokenization and blur/surface normalization work that conflicts with the current baseline-preservation requirement.

## What Was Changed

### 1. Desktop-only root font scaling

Added root `html { font-size: ... }` breakpoints in `rora-frontend/src/index.css`.

Implemented breakpoints:

- `1024px - 1365px` -> `15px`
- `1366px - 2239px` -> `16px`
- `2240px - 2879px` -> `17px`
- `2880px - 3439px` -> `18px`
- `3440px - 3839px` -> `19px`
- `3840px+` -> `20px`

Reasoning:

- This keeps the laptop baseline stable through normal desktop widths.
- Large desktop and TV screens scale up from the same baseline instead of receiving a redesign.
- Mobile/tablet widths were left out of this scaling override.

### 2. Safe `px -> rem` conversions in shared sizing primitives

Converted only sizing primitives in rules that do **not** contain forbidden visual properties.

Files changed:

- `rora-frontend/src/main/main.css`
- `rora-frontend/src/verse.css`

Examples of converted properties:

- `padding`
- `gap`
- `margin`
- `border-radius`
- `font-size`

Examples of affected shared zones:

- Main shell stage spacing
- Main top chrome spacing
- Shared section head spacing
- Search/modal card padding
- Verse settings list spacing
- Recommendation list spacing
- Browse side panel spacing
- Verse layout container fallback padding/gap values
- Shared verse block title/action sizing

Important constraint followed:

- If a rule contained background/color/blur/opacity/shadow values, I did not alter those visual declarations.

## What Was Not Changed

The following were intentionally left alone:

- `backdrop-filter`
- `filter`
- `opacity`
- all `background` / `background-color`
- all `color`
- all rgba / hex visual values
- shadows
- gradients
- desktop layout structure

This was verified by inspecting the diffs before finalizing.

## Playwright / Visual Regression Work

### Existing coverage reused

The repo already had Playwright visual coverage and desktop snapshots in `rora-frontend/tests/visual`.

### Added route coverage

Extended `rora-frontend/tests/visual/auth.spec.ts` to add:

- `/register`
- `/register/complete`

For `/register/complete`, the test captures the safe empty-state flow when no signup token is present.

### Added helpers

Updated `rora-frontend/tests/visual/helpers.ts` with:

- `mockUnauthenticatedApi(page)`
- `expectBackdropBlur(page, selector | selector[])`

### Added blur tripwires

Blur tripwire assertions were added to confirm that blurred surfaces still report a computed blur value.

Tripwire coverage now checks stable blurred surfaces such as:

- main top chrome
- main bottom dock
- verse settings drawer
- profile route fallback blurred surfaces
- verse hub route fallback blurred surfaces

These assertions use computed style checks against `backdropFilter` / `webkitBackdropFilter`.

### Snapshot generation

Generated the new auth snapshots required for:

- register
- register-complete empty state

The existing laptop baseline snapshots remained green during validation.

## Files Updated

### CSS

- `rora-frontend/src/index.css`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/verse.css`

### Playwright tests

- `rora-frontend/tests/visual/helpers.ts`
- `rora-frontend/tests/visual/auth.spec.ts`
- `rora-frontend/tests/visual/main-shell.spec.ts`
- `rora-frontend/tests/visual/profile.spec.ts`
- `rora-frontend/tests/visual/verses.spec.ts`

### Snapshots added

Added auth snapshots under:

- `rora-frontend/tests/visual/auth.spec.ts-snapshots/`

## Verification Performed

### Build

Ran:

```bash
npm run build
```

Result:

- Passed

### Targeted visual verification

Ran:

```bash
npx playwright test tests/visual/profile.spec.ts tests/visual/verses.spec.ts
```

Result:

- Passed after making blur tripwires resilient to mocked UI state fallbacks

### Auth snapshot generation

Ran:

```bash
npx playwright test tests/visual/auth.spec.ts --update-snapshots
```

Result:

- Passed
- Missing auth snapshots were generated

### Full visual suite

Ran:

```bash
npm run test:visual
```

Result:

- Passed
- `49` visual tests green

## Outcome

The current desktop styling was preserved while scaling behavior was made safer for larger screens.

The main result of this pass is:

- laptop baseline preserved
- large-screen scaling handled through root sizing instead of restyling
- no blur or color simplification introduced
- visual coverage expanded to include register flows and blur tripwires
- build and full visual regression suite passing

## Notes

- The Playwright test tree was already present but untracked in the current worktree before this pass.
- This report covers the work completed in this desktop visual consistency pass only.
