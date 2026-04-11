# Badge Smooth Curve And Main Overview Alignment Report

Date: 2026-04-10

## Scope

Final polish pass for the backer badge after the previous rosette revision:

- make the badge silhouette smoother and closer to the verified-style reference
- fix alignment on Rora Main and Overview surfaces
- enlarge the main profile and Overview badges

## Fixed

- Replaced the sharper rosette path in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) with a softer scalloped outline using a smoother 8-lobe path.
- Increased the shared default badge size in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) from `16` to `17`.
- Tightened shared spacing and eased the vertical offset in [rora-frontend/src/components/BackerBadge.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.css):
  - smaller gap between username and badge
  - lighter drop shadow
  - less aggressive Y-axis translation
- Increased the main profile badge size in [rora-frontend/src/main/sections/ProfileSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx) to `24`.
- Increased the Overview right-panel and native aesthetic profile badge sizes in [rora-frontend/src/main/sections/OverviewSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx) to `20`.
- Increased compact slot badge sizes in [rora-frontend/src/main/components/renderers/RendererFamilies.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx) to `17`.
- Added small surface-specific alignment support in [rora-frontend/src/main/main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css) for:
  - `.main-profile-username`
  - `.main-cockpit-identity-main > div > span`

## Deferred

- No additional color changes were made in this pass.
- No live screenshot capture was taken in this pass.

## Verification

- `npm run build` in `rora-frontend`
  - Result: passed
