# Badge Global Size And Scarlet Consistency

Date: 2026-04-10

## Scope

Applied a narrow badge-only pass to:

- increase badge size anywhere badges currently render
- thin the white check mark inside the badge globally
- ensure aesthetic-surface badges keep the same deep scarlet red as the other badge surfaces

## Fixed

- In [`rora-frontend/src/components/BackerBadge.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx), increased the shared default badge size and reduced the default white check stroke width so the thinner-check treatment applies everywhere unless a surface overrides it.
- In [`rora-frontend/src/main/sections/ProfileSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx), increased the explicit main-profile badge size.
- In [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx), increased the explicit overview badge sizes for both the right panel and the native aesthetic header variant.
- In [`rora-frontend/src/main/components/renderers/RendererFamilies.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx), increased slot badge sizes across the current slot renderers.
- In [`rora-frontend/src/main/verseSettings/components/VerseJoinedManager.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/verseSettings/components/VerseJoinedManager.jsx), increased the settings preview badge size so it stays visually consistent with the larger badge system.
- In [`rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx), increased the aesthetic profile header badge size.
- In [`rora-frontend/src/verse.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verse.css), replaced opacity-based dimming on badge-bearing aesthetic username rows with text color so the badge itself keeps its full deep scarlet red instead of getting washed out by parent opacity.

## Partially Fixed

- The color consistency issue is corrected in code for the aesthetic username surfaces that were dimming the badge through parent opacity, but final visual judgment is still best confirmed in-browser because this is a presentation-level tweak.

## Deferred

- No badge shape redesign was done in this pass.
- No non-badge UI elements were adjusted.

## Audit Mismatch

- None found during this pass.

## Verification

- Ran `npm run build` in [`rora-frontend`](/home/iamnaym0ri/projects/rora/rora-frontend) successfully after the changes.
- Existing Vite large-chunk warnings remain, but there were no new compile or bundle errors from this badge-only pass.
