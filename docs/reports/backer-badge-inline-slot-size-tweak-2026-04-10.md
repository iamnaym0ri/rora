# Backer Badge Inline Slot Size Tweak Report

Date: 2026-04-10

## Scope

Follow-up polish for the early-backer badge after the scarlet badge update:

- increase badge size slightly
- keep the badge appended inline with usernames inside Overview slot cards

## Fixed

- Increased the shared default badge size in [rora-frontend/src/components/BackerBadge.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.jsx) from `13` to `15` so the badge reads more clearly beside usernames on larger profile surfaces.
- Added stronger inline constraints in [rora-frontend/src/components/BackerBadge.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/components/BackerBadge.css) so the username text and badge stay on the same line:
  - `max-width: 100%` on the wrapper
  - explicit `display: inline-block` and `margin-top: 0` on the inner username span
- Increased compact slot badge sizing in [rora-frontend/src/main/components/renderers/RendererFamilies.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/components/renderers/RendererFamilies.jsx) from `12` to `13` for the minimal, standard, and aesthetic slot widgets.
- Narrowed the slot metadata selector in [rora-frontend/src/main/main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css) from a broad nested `span` rule to a direct-child rule:
  - `.vf-cockpit-copy > span`
  - `.vf-cockpit-slot-aesthetic .vf-cockpit-copy > span`

This prevents slot styling from leaking into the inner username span inside `UsernameWithBadge`, which was the cause of the badge dropping onto a separate line under the username.

## Deferred

- No additional badge shape or color changes were made in this follow-up pass.
- No live screenshot capture was taken in this follow-up pass.

## Verification

- `npm run build` in `rora-frontend`
  - Result: passed
