# Browse Exit And Quick Access Indicator Polish Report

Date: 2026-04-11

## Scope
- Keep the change limited to:
  - larger Verse Library `Exit` pill
  - removal of sticky open-state selector styling on quick-access toggles
  - thinner desktop quick-access scrollbar

## Problem
- The Verse Library `Exit` button still read smaller than the adjacent browse search field.
- Quick-access toggles on tablet and desktop kept a persistent selected/open visual state after opening, which read like a sticky selector rather than a transient click response.
- The desktop quick-access scrollbar was still thicker than desired.

## Discovery
- The `Exit` pill size was being limited by the browse-mode button sizing in [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css).
- The sticky open-state treatment was coming from explicit `.is-open` rules on the quick-access toggles, plus missing explicit outline suppression on those toggle controls.
- The desktop quick-access scrollbar thickness was set directly on `.main-top-quick-access-chips::-webkit-scrollbar`.

## Fixed
- Increased the browse `Exit` pill to a 52px control with more width and padding so it aligns with the browse search height more cleanly.
- Removed sticky open-state emphasis from:
  - desktop compact quick-access toggle
  - tablet quick-access toggle
- Replaced that persistent styling with transient press feedback only.
- Thinned the desktop quick-access scrollbar further in the desktop chip rail.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
