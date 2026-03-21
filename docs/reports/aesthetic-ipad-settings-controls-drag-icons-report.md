# iPad Settings Controls Drawer Drag + Icons Report

Date: 2026-03-21

## Scope

Polish the iPad Aesthetic settings drawer only:

- make the left overlay trigger draggable on the Y axis like the aesthetic tracker trigger
- add icons to every drawer section option
- render the missing close `X` glyph in the drawer close button
- rename the drawer title from `Settings` to `Controls`

No settings data contracts, save/reset behavior, route behavior, or desktop/laptop settings UI were changed in this pass.

## Fixed

### 1. Draggable overlay trigger

Updated `rora-frontend/src/blocks/features/settingsBlock.jsx` so the iPad-only drawer trigger now:

- initializes around the vertical midpoint of the viewport
- clamps within safe top/bottom bounds
- tracks pointer drag state through `pointermove` / `pointerup`
- suppresses accidental open-on-drag clicks
- keeps the existing tap-to-open behavior when the user does not drag

Updated `rora-frontend/src/verse.css` so the trigger now behaves as a fixed-position overlay control with:

- `touch-action: none`
- grab / grabbing cursor states
- explicit icon sizing
- stable transform behavior while dragging

### 2. Section icons in the drawer

Added per-section icon rendering in `rora-frontend/src/blocks/features/settingsBlock.jsx`.

Icon sourcing:

- reused existing lucide-backed wrappers from `rora-frontend/src/assets/svg.jsx` where already available:
  - `Settings`
  - `UserI`
  - `SparklesI`
  - `BellI`
  - `PrivateI`
- imported lucide icons directly only where no existing local wrapper already existed for this drawer:
  - `GalleryVertical` for `Feed`
  - `Compass` for `Discovery`

Updated drawer row styling in `rora-frontend/src/verse.css` so icon + label rows align cleanly and keep the existing active state treatment.

### 3. Drawer title and close button

Updated the iPad drawer header in `rora-frontend/src/blocks/features/settingsBlock.jsx`:

- title changed from `Settings` to `Controls`
- close button now wraps the existing `XI` icon in a dedicated glyph span
- aria labels were updated to match the visible drawer language

Updated `rora-frontend/src/verse.css` so the close button icon has explicit sizing and line-height handling. This addresses the prior blank-circle appearance where the button shell rendered but the glyph did not present clearly.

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
- visual verification in Firefox of the drag behavior and icon rendering

## Files Changed

- `rora-frontend/src/blocks/features/settingsBlock.jsx`
- `rora-frontend/src/verse.css`
