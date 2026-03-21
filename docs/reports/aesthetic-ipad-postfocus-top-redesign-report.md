# Aesthetic iPad Post Focus Top Redesign Report

Date: 2026-03-20

## Summary

Implemented a tablet-only top-layout branch for Aesthetic Verse post focus.

The redesign changes only the top section of post focus on Aesthetic tablet/iPad:

- preserved the thin header with back, centered title, and exit
- replaced the collapsed desktop 3-panel top layout with a tablet-only 2-column composition
- moved the post presentation into the left column
- kept the breakdown column on the right with its existing save-to-board flow
- converted comments into a local tablet bottom sheet that reuses the existing comments logic

Desktop/laptop post focus was left on the original markup and CSS path.

## What Changed

### Component

In `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`:

- added `isAestheticTablet` gating from verse context
- added a tablet-only top branch above the unchanged related-posts section
- extracted the post presentation into reusable local render helpers
- extracted the breakdown content into a reusable local render helper
- kept the desktop left stats/comments/saves panel untouched for non-tablet
- kept the save-to-board trigger in the right breakdown column on tablet, per the resolved product decision
- added a local tablet comments-sheet state and drag-close behavior

### CSS

In `rora-frontend/src/verse.css`:

- added tablet-scoped `body.is-aesthetic-tablet-ui` post-focus styles
- avoided changing the desktop `v-postFocus-grid` rules and generic desktop breakpoints
- added a tablet-only 2-column top layout
- added tablet-only below-media action-row styling
- added tablet-only bottom-sheet comments styling and backdrop

## Explicitly Unchanged

- laptop/desktop post focus layout
- related posts markup
- related posts styling
- related posts masonry behavior
- breakdown card content/styling language
- save-to-board logic and dropdown flow

## Verification

Command run:

```bash
npm run build
```

Result:

- passed in `rora-frontend`

## Remaining Manual QA

- verify the tablet top section visually matches the requested 70/30-ish split
- verify the media area has no action/stat clutter overlaid on the image
- verify comments open as a bottom sheet around `60vh`
- verify swipe-down close feels clean on actual tablet touch input
- verify backdrop blocks background interaction while comments are open
- verify desktop post focus remains visually unchanged

## Known Risk

The comments sheet uses a local pointer-driven drag handle instead of a shared app-wide sheet system. Build validation passed, but touch feel still needs live tablet QA to confirm the close threshold and drag behavior feel right on device.
