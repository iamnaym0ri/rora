# Aesthetic iPad Post Focus Top Repair Report

Date: 2026-03-20

## 1. Root Causes Found

### Left column hidden

The left tablet post column was still mounted through the desktop panel container chain in [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):

- `v-postFocus-tabletPost` was using `v-postFocus-panel`
- its content wrapper was using `v-postFocus-panelScroll`

Those inherited desktop clipping and scroll behavior from [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):

- `.v-postFocus-panel { overflow:hidden; display:flex; flex-direction:column; }`
- `body.is-aesthetic-tablet-ui .v-postFocus-tabletGrid { height: clamp(520px, 64dvh, 780px); min-height: 520px; }`
- `body.is-aesthetic-tablet-ui .v-postFocus-tabletPost, .v-postFocus-tabletBreakdown { height:100%; min-height:0; }`
- `body.is-aesthetic-tablet-ui .v-postFocus-tabletPostScroll { overflow:auto; }`

That made the left side a fixed-height clipped pane instead of a normal vertical content flow. Since `PostMediaCarousel` computes an explicit media frame height from the available width, the media subtree was being rendered inside a container chain that clipped it instead of letting it size naturally within the tablet top section.

### Right breakdown clipped

The right breakdown column was clipped by the same tablet fixed-height container model:

- fixed-height `v-postFocus-tabletGrid`
- forced `height:100%` on the tablet breakdown item
- panel-level clipping from `.v-postFocus-panel`
- inner scroll responsibility placed on `.v-postFocus-panelScroll`

That combination trapped the breakdown/save flow inside a height-constrained panel shell and forced the inner scroll area to fight the outer clipped height.

## 2. Files Changed

- [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx)
- [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css)

## 3. Left Column Repair

The tablet top branch in [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx) was simplified:

- replaced the tablet left branch wrapper from:
  - `v-postFocus-panel`
  - `v-postFocus-panelScroll`
- to:
  - `v-postFocus-tabletPost`
  - `v-postFocus-tabletPostInner`

The new tablet-only CSS in [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css) makes the left column content-driven:

- `display:flex`
- `flex-direction:column`
- `overflow:visible`
- `min-height:0`

This lets the author row, media, caption, hashtags, and actions row render as a normal vertical flow instead of a clipped desktop-style panel.

## 4. Right Breakdown Repair

The tablet top grid in [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css) was changed from fixed-height to content-driven:

- removed the tablet `height: clamp(520px, 64dvh, 780px)`
- removed the tablet `height:100%` dependency on both columns
- changed the tablet grid to `align-items:start`

The breakdown shell remains on the right and still uses the existing breakdown styling language, but scroll responsibility now lives on a tablet-specific inner scroller:

- `v-postFocus-tabletBreakdown`
- `v-postFocus-tabletBreakdownScroll`

The inner breakdown scroller now uses a tablet-only `max-height` instead of forcing the entire right column into the old fixed-height trap.

## 5. Related Posts Untouched Confirmation

The related-posts block was not changed:

- no related-post markup changes
- no related-post CSS changes
- no related-post spacing, title, masonry, or behavior changes

The existing related-posts section in [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx) remains in the same position below the repaired top section.

## 6. Desktop Safety Check

The desktop/laptop post-focus branch was left on the existing code path:

- same desktop `v-postFocus-grid`
- same desktop left stats/comments/saves panel
- same desktop center post/media panel
- same desktop right breakdown panel

No desktop-specific selectors were modified in this repair.

## 7. Verification

Command run:

```bash
npm run build
```

Result:

- passed in `rora-frontend`

Remaining runtime validation:

- confirm the tablet top section now visibly shows a left post column and right breakdown column at runtime
- confirm the right breakdown is no longer clipped
- confirm related posts still look exactly the same
- confirm desktop/laptop post focus remains visually unchanged
