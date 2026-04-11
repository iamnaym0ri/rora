# Badge Surface-Specific Final Tuning

Date: 2026-04-10

## Scope

Final visual tuning pass for the red backer badge across:

- Rora Main profile username
- Overview subaccount slots
- Overview right-side identity panel
- Embedded aesthetic native profile username row

This pass also fixed clipping on the aesthetic/native username line so the `@` glyph is no longer cut off.

## Fixed

- Reworked the shared badge body in [`rora-frontend/src/components/BackerBadge.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) from a harder-edged rosette path to a smoother overlapping-circle scallop shape so the outer badge reads as one continuous piece.
- Added surface-level tuning props to the shared badge component:
  - `badgeBodyScale`
  - `badgeCheckScale`
  - `badgeCheckStrokeWidth`
  - `badgeYOffsetEm`
- Tuned the Rora Main badge in [`rora-frontend/src/main/sections/ProfileSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx) so the red badge body is larger while the white check stays visually restrained, and lowered the badge slightly on the baseline.
- Tuned slot badges in [`rora-frontend/src/main/components/renderers/RendererFamilies.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx) so the red badge body is fuller without oversizing the white check.
- Tuned the overview right-panel username badge in [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx) so the white check is slightly thinner while keeping the badge visually consistent.
- Tuned the embedded aesthetic native profile username badge in [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx) so it sits lower on the baseline and matches the surrounding overview badge treatment more closely.
- Fixed username-line clipping in [`rora-frontend/src/verse.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verse.css) by giving `.aprof__user` a proper flex row, visible overflow, and a slightly roomier line height for the username/badge pair.
- Updated [`rora-frontend/src/components/BackerBadge.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.css) so the badge vertical offset is controlled per surface through a CSS custom property instead of one hardcoded transform.

## Partially Fixed

- Badge sizing/alignment is now adjusted per surface in code, but the final visual judgement is still best confirmed in the browser with your live account data because these layouts are font-sensitive and can shift a little depending on the exact username length and banner context.

## Deferred

- No new screenshot-based regression harness was added in this pass.
- No global badge-size change was applied to every grunge/aesthetic profile surface outside the targeted overview/main/slot areas, to avoid unintended UI drift in unrelated profile contexts.

## Audit Mismatch

- None found during this pass.

## Verification

- Ran `npm run build` in [`rora-frontend`](/home/iamnaym0ri/projects/rora/rora-frontend) and the production build completed successfully.
- Build output still includes the pre-existing Vite large-chunk warning, but there were no new compilation or bundling errors from these changes.
