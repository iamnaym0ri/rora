# Badge Final Proportion And Baseline Tweak Report

Date: 2026-04-10

## Scope

Final micro-adjustments for the backer badge:

- enlarge the badge body without making the white check feel larger
- soften the grooves further
- reduce check thickness slightly
- align the badge more closely with username baselines

## Fixed

- Softened the scalloped badge outline in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) with a rounder 8-lobe path.
- Reduced the white check size and thickness in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) so the red badge grows proportionally more than the check.
- Increased the shared default badge size from `17` to `18` in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx).
- Nudged badge baseline alignment upward in [rora-frontend/src/components/BackerBadge.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.css) and kept the username gap tight.
- Increased surface-specific badge sizes:
  - main profile `25` in [rora-frontend/src/main/sections/ProfileSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx)
  - Overview identity and native aesthetic profile `21` in [rora-frontend/src/main/sections/OverviewSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx)
  - slot cards `18` in [rora-frontend/src/main/components/renderers/RendererFamilies.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx)

## Verification

- `npm run build` in `rora-frontend`
  - Result: passed
