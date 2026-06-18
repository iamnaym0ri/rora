# Verse Preview Rail Carousel

Date: 2026-06-18

## Fixed

- Removed the four product-detail cards from below the desktop Verse Preview hero, where the shell clipped them.
- Added a second slide to the existing right-side preview rail.
- Added an icon control that switches between `Verse details` and `Structure & controls`, with a return control on slide two.
- Locked the carousel switch control to a circular 44px by 44px footprint.
- Kept slide two inside the rail's existing dimensions and gave only its content an internal vertical scroll.
- Reset the rail to `Verse details` whenever the previewed verse changes.
- Preserved the existing mobile and tablet presentation of the product-detail cards.

## Isolation Proof

The Playwright regression captures the hero bounds, right-rail bounds, and preview scroll dimensions before switching slides. It asserts those values are unchanged after the switch. It also verifies that the second slide scrolls independently to `Owner controls later` while the preview page remains at `scrollTop = 0`.

## Files

- `rora-frontend/src/pages/VersePreviewPage.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/verses.spec.ts`

## Verification

- `npx eslint src/pages/VersePreviewPage.jsx`
- `npx playwright test tests/visual/verses.spec.ts --grep "embedded verse preview moves"`
- `git diff --check -- rora-frontend/src/main/main.css rora-frontend/src/pages/VersePreviewPage.jsx rora-frontend/tests/visual/verses.spec.ts docs/reports/verse-preview-rail-carousel-2026-06-18.md`

## Partially Fixed

- None.

## Deferred

- None.

## Audit Mismatch

- The circular mid-right arrow visible outside the details content is the global Rora support rail control, not a Verse Preview carousel control. The new carousel control is placed inside the preview rail header so the two controls do not intercept each other.
