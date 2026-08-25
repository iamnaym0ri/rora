# Create Verse Scene Preview Refinement

**Date:** 2026-08-25  
**Scope:** Create Verse modal → form hierarchy and Set the scene preview

## Fixed

- Increased the desktop preview from the previous shallow composition to a
  16:7.2 frame with a 280px minimum height.
- Increased the hero frame to `min(52%, 445px)` wide and 76% of the preview's
  height.
- Shifted the hero frame 14 pixels below the preview's vertical center for a
  subtle lower-set composition without weakening its containment.
- Moved the live Verse name into the hero frame as a bottom-left overlay.
- Changed the Verse name to the shared Rora Verse-title typeface.
- Added a bottom-weighted scrim inside the hero so the title remains readable
  over light or visually busy images.
- Preserved pointer and keyboard image repositioning; the overlay does not
  intercept drag interactions.
- Updated the narrow-screen composition to a taller 16:10 preview and a wider
  hero proportion.
- Separated identity, permissions, and scene setup into three clearly bordered,
  numbered form sections with their own concise context labels.
- Darkened the modal, scrolling body, preview, and backdrop to opaque near-black
  charcoal surfaces. This removes the underlying page bleed-through without
  collapsing the hierarchy into pure black.
- Increased the desktop description field to a 290px minimum height and the
  narrow-screen field to 250px.
- Updated the scene guidance and final description heading to match the revised
  creation sequence.

## Visual verification

At a 1440×1100 viewport:

- identity section: 920×193px;
- permissions section: 920×147px;
- scene section: 920×487px;
- preview: 878×395px inside the scene section;
- hero: 428×259px, centered 14 pixels below the preview midpoint;
- description field: 920×290px;
- modal/body surface: `rgb(6, 7, 8)`;
- title containment: passed;
- live title update: passed (`Night Archive`);
- [captured preview](create-verse-preview-refinement-2026-08-25.png).

## Verification

- Targeted ESLint: passed.
- `git diff --check`: passed.
- Vite recon build: passed, 2,425 modules transformed.
- No migration required.
