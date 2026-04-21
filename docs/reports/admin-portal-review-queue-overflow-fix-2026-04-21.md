# Admin Portal Review Queue Overflow Fix - 2026-04-21

## Scope

Fixed document-level horizontal overflow that could appear when reviewing image media from the admin portal review queue/content detail flow.

Also tightened shared heading/subtitle spacing so panel eyebrows, titles, and short explanatory text do not sit too close together across representative admin portal screens.

## Changes

- `rora-admin-portal/src/index.css`
  - constrained portal root, main content, panels, detail columns, media grids, JSON/content blocks, overlays, and lightbox containers with `min-width: 0`, `max-width: 100%`, and contained overflow where appropriate
  - kept intentional table overflow inside `.table-scroll`
  - added document-level `overflow-x: hidden` as a final guard against page-level x-axis scroll
  - added small existing-style spacing between eyebrow/title and title/subtitle pairs
  - did not add new colors, gradients, shadows, or decorative styling

- `rora-admin-portal/tests/visual/portal.spec.ts`
  - added a review-queue image preview regression test with a wide image and long metadata token
  - asserts `documentElement` and `body` do not exceed viewport width before or after opening the image preview
  - asserts the lightbox image remains contained within the lightbox
  - added header/subtitle spacing checks on dashboard and system control panels

- `backend-logic/priv-portal-dist/`
  - rebuilt generated admin portal bundle after the CSS/test changes

## Verification

- `npm run test:visual -- -g "review queue image preview|admin panel headers"`
  - 2 passed
- `npm run test:visual`
  - 15 passed
- `npm run build`
  - passed
- `git diff --check`
  - passed
- CSS diff scan for new gradients, decorative shadows, backdrop filters, new hex colors, or purple/fancy palette drift
  - no matches

## Notes

The fix preserves the existing deep-black admin portal styling. It changes containment and spacing only; it does not introduce a new visual system or new color treatment.
