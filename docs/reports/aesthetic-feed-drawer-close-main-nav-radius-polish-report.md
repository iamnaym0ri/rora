# Aesthetic Feed Drawer Close / Main Nav Radius Polish

Date: 2026-03-21

## Scope

Requested polish only:

- make the Aesthetic Feed drawer close button transparent while keeping blur
- apply the same pill border radius used by the Aesthetic Verse section nav to the Rora main section nav

## Files Changed

- `rora-frontend/src/verse.css`
- `rora-frontend/src/main/main.css`

## Fixed

### 1. Aesthetic Feed drawer close button fill removed

File:

- `rora-frontend/src/verse.css`

Change:

- updated `body.is-aesthetic-tablet-ui .aest-tablet-drawer-close`
- changed `background: rgba(255,255,255,.08);` to `background: transparent;`

Result:

- the drawer close control now keeps the existing blur and border treatment
- the tinted fill is removed so the button reads as transparent instead of frosted with a color wash

### 2. Rora main section nav radius aligned to the Aesthetic Verse dock

File:

- `rora-frontend/src/main/main.css`

Change:

- updated the responsive override for `.main-bottom-dock-inner`
- changed `border-radius: 14px;` to `border-radius: 999px;`

Result:

- the main bottom dock no longer flattens into the shallower rounded rectangle on the tighter layout
- it now keeps the same pill radius shape used by the Aesthetic Verse tablet dock

## Confirmed Context

- the Aesthetic Verse dock already uses `border-radius: 999px` in `rora-frontend/src/verse.css`
- the mismatch came from a separate responsive override in `rora-frontend/src/main/main.css`, not from the base main dock rule
- the Aesthetic Feed drawer close button is rendered from `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`, but only CSS changes were needed for this request

## Not Changed

- no JSX structure changes
- no routing or interaction logic changes
- no icon changes
- no backend changes

## Verification

Command run:

```bash
npm run build
```

Location:

- `rora-frontend`

Result:

- passed

## Deferred / Manual QA

- visual runtime QA in the browser was not run in this pass
- remaining validation is visual:
  - confirm the Aesthetic Feed drawer close button has blur with no tinted fill
  - confirm the Rora main bottom dock now matches the pill radius used by the Aesthetic Verse dock
