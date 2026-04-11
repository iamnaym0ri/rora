# Aesthetic Profile Avatar And Badge Fix

Date: 2026-04-10

## Scope

Fixed two issues on the actual aesthetic verse profile surfaces:

- missing default avatar image in the profile card when no profile photo is set
- missing backer badge on self-owned aesthetic verse profile pages unless the badge had already been carried in local verse state

## Fixed

- In [`rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx), replaced the empty avatar placeholder with the shared default profile image so the right-panel aesthetic profile card no longer renders a blank circle when the subaccount has no custom profile photo.
- In [`rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx), added a self-profile backer-badge lookup that loads the current user’s subaccount badge visibility from the existing `/rora/main/cockpit` payload and merges that into the profile identity.
- In [`rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx), applied the same self-profile badge lookup so expanded aesthetic profile views stay consistent with the main profile panel.
- In [`rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx), added a small shared helper that resolves a specific subaccount’s badge state from the existing cockpit payload rows.

## Partially Fixed

- The self-profile badge now uses the same verse-specific visibility state as the settings UI, but a final in-browser confirmation is still the right last check because this behavior depends on the live `/rora/main/cockpit` response for the current account.

## Deferred

- No broader aesthetic avatar fallback redesign was applied outside the affected profile surfaces.
- No backend changes were needed for this pass.

## Audit Mismatch

- None found during this pass.

## Verification

- Ran `npm run build` in [`rora-frontend`](/home/iamnaym0ri/projects/rora/rora-frontend) successfully after the changes.
- Existing Vite large-chunk warnings remain, but there were no new compile or bundling errors from this pass.
