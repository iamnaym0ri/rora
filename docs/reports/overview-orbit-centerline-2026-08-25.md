# Overview orbit centerline refinement

Date: 2026-08-25

## Fixed

- Placed the main-account avatar and circular overflow button inside one core-sized positioning stack.
- The stack owns the orbit position; both children now resolve their horizontal center from the stack's exact `50%` centerline.
- Preserved the existing responsive core size, overflow-button size, vertical gap, interaction, and All Subaccounts behavior.
- Kept pointer events scoped to the avatar/button while the positioning wrapper remains non-interactive.

## Verification

- `npx playwright test tests/visual/overview-orbit-centerline.spec.ts --reporter=line` — 2 passed.
  - Desktop avatar/button center difference is at most 0.5 px.
  - Tablet avatar/button center difference is at most 0.5 px.
  - Both layouts retain at least 20 px of visible vertical separation.
- `npx eslint src/main/sections/OverviewSection.jsx` — passed.
- `npx vite build --mode recon --outDir dist-recon` — passed with the existing large-chunk warning only.
- `git diff --check` — passed.

## Deferred / unchanged

- No orbit slot placement, connector lines, overflow counting, payloads, or right-side membership widgets were changed.
- Phone Overview uses its dedicated mobile layout and does not render this desktop/tablet orbit.
