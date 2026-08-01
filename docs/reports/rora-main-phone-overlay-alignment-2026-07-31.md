# Rora Main phone overlay alignment — implementation report

Date: 2026-07-31

## Outcome

Fixed the shared Rora Main phone bottom-sheet system so active sheets:

- resolve against the full phone viewport instead of the padded section stage;
- sit flush against the physical viewport bottom with no dock-sized gap;
- paint above Main content, segmented tabs, top chrome, and the bottom dock;
- retain the existing bottom-up entrance animation and swipe behavior;
- use a slightly darker full-screen scrim.

The shared fix covers the `MobileBottomSheet` and `MobileActionSheet` consumers in MainShell search, Overview, Feed Friends Corner, Verse Hub detail/actions, Messages details, and Profile actions/friends. `MobileDrawer` uses the same corrected portal path.

## Root cause verified

Phone sections are intentionally isolated with `contain: layout paint` for section view transitions. Several bottom sheets were rendered as descendants of those sections. That made their absolute/fixed overlay layer resolve inside the stage's safe-area and dock padding, and it trapped the sheet in the section stacking context. In Verse Hub, a later route-specific rule also placed the sheet below the segmented tabs.

The visible bottom gap was therefore the shell stage's reserved dock space, not sheet margin or safe-area padding.

## Implementation

### Shared overlay primitive

`rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`

- Added a shared React portal path to the uncontained `.main-shell-root.is-phone` node.
- Routed shared bottom sheets and drawers through that path.
- Preserved component props, callbacks, accessibility roles, swipe-to-close behavior, body scroll locking, and existing entrance animation contracts.
- Falls back to inline rendering if no phone shell root exists, preserving isolated/non-Main rendering behavior.

### Phone overlay tokens and scrim

`rora-frontend/src/main/main.css`

- Raised the canonical phone modal token to `2147483000`, leaving safe room for the existing `+20`/`+24` overlay offsets while staying below the signed 32-bit ceiling.
- Darkened the shared scrim from `rgba(0, 0, 0, 0.62)` to `rgba(0, 0, 0, 0.70)`.
- Kept the sheet's existing `translateY(100%)` to `translateY(0)` bottom-up animation and zero bottom margin.

### Regression coverage

`rora-frontend/tests/visual/mobile-verses-phase4.spec.ts`

The Verse detail-sheet test now asserts that:

- the animation settles with the sheet bottom equal to `window.innerHeight`;
- the overlay layer spans from viewport top to viewport bottom;
- the layer is portaled directly beneath the phone shell root;
- its computed z-index exceeds both topbar and dock z-indexes;
- the scrim resolves to the darker background color.

## Verification

Passed:

- `npx eslint src/main/mobile/MobileOverlayPrimitives.jsx tests/visual/mobile-verses-phase4.spec.ts`
  - Source lint passed. The Playwright TypeScript file is outside the ESLint configuration and produced the existing ignored-file warning only.
- `npm run build`
- `npx playwright test tests/visual/mobile-verses-phase4.spec.ts --grep "verse detail sheet opens and closes|verse action sheet opens and closes"` — 2 passed.
- `npx playwright test tests/visual/mobile-shell-phase1.spec.ts --grep "phone overlay stack hosts search inbox and composer"` — 1 passed.
- Cross-consumer focused checks passed for Overview panel drill-in, Messages details, and Profile friends/action sheets — 3 passed.
- `git diff --check` on the changed implementation and test files.

## Status classification

### Fixed

- Shared phone bottom sheets leaving a dock-height gap.
- Shared phone sheets being trapped below section chrome/tabs.
- Scrim not covering/darkening the complete phone shell.
- Shared sheet/drawer stacking consistency across Main sections.

### Partially fixed

- None for the shared `MobileBottomSheet` / `MobileActionSheet` contract.

### Deferred

- Separate full-screen overlay families (composer, inbox, media viewer, legal gate, and share flow) were not converted to bottom sheets because they have distinct interaction contracts and are outside the defect shown here.

### Audit mismatch / unrelated failure

- The combined Feed interaction test timed out before reaching its Friends Corner sheet assertion because the opened comments fixture exposes no accessible `Close comments` button. This occurs in the comments step, which does not use the changed overlay primitive. The shared Feed sheet remains covered by the common primitive fix; the unrelated comments control mismatch is deferred.

