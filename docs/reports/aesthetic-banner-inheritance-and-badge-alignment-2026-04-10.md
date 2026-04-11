# Aesthetic Banner Inheritance And Badge Alignment Report

Date: 2026-04-10

## Scope

Follow-up UI fixes for Overview and profile identity surfaces:

- keep new aesthetic subaccount banners black unless a real profile or main-profile banner exists
- increase badge sizing on the main profile and slot cards
- improve badge alignment against usernames

## Fixed

- Scoped the Overview banner fallback in [rora-frontend/src/main/sections/OverviewSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx) so the aesthetics subaccount viewer no longer falls back to verse hero artwork. It now uses:
  - a real subaccount banner when one exists
  - otherwise the main-profile banner when one exists
  - otherwise black
- Preserved verse metadata fallback for non-aesthetic Overview surfaces so undeveloped verse slots are not changed unintentionally in this pass.
- Increased the main profile badge size in [rora-frontend/src/main/sections/ProfileSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx) to `22` so the badge reads at the same scale as, or slightly larger than, the username text.
- Increased compact slot badge sizes in [rora-frontend/src/main/components/renderers/RendererFamilies.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx) to `15` for minimal, standard, and aesthetic slot renderers.
- Increased the shared default badge size in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) to `16` for non-overridden surfaces.
- Adjusted shared badge alignment in [rora-frontend/src/components/BackerBadge.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.css) with:
  - a slight upward transform on the SVG
  - a slightly wider gap
  - explicit single-line text metrics on the username span

## Deferred

- No live screenshot capture was taken in this pass.
- No additional changes were made to undeveloped non-aesthetic verse banner inheritance behavior.

## Verification

- `npm run build` in `rora-frontend`
  - Result: passed
