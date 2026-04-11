# Aesthetic Expanded Badge And Navbar Avatar Flow

Date: 2026-04-10

## Scope

Focused only on:

- aligning the backer badge in `AestheticProfileExpandedBlock`
- making the navbar profile trigger use the same inherited avatar flow as the rest of the verse

## Fixed

- In `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`, applied one shared badge prop set across the expanded aesthetic profile surfaces so the username badge uses the same size and vertical offset as the other tuned aesthetic profile surfaces.
- In `rora-frontend/src/verse.css`, updated the expanded-profile username containers to use explicit flex alignment and `line-height: 1` so the badge sits on the same y-axis as the username text instead of drifting by container baseline differences.
- In `rora-frontend/src/blocks/features/navBarBlock.jsx`, updated the profile trigger avatar source to resolve in this order:
  - explicit verse profile override (`verseSettings.profile.pfp`)
  - inherited main account profile photo from auth session
  - legacy subaccount row profile photo fallback
  - shared default avatar fallback
- In `rora-frontend/src/blocks/features/navBarBlock.jsx`, updated the image cards used in the navbar search/history rows to always resolve image URLs through the same media path handling so inherited or relative avatar URLs do not break when the fallback path is used.

## Partially Fixed

- This pass normalizes the navbar block’s avatar source and the expanded profile badge alignment, but it does not redesign other non-navbar avatar consumers in unrelated blocks.

## Deferred

- No backend changes were needed.
- No badge shape or color changes were made in this pass.

## Audit Mismatch

- The navbar profile trigger was previously reading `userSubAccount.profiledata.pfp` directly, which bypassed the newer inherited-data flow and made it possible for the navbar to disagree with the actual profile surfaces.

## Verification

- Ran `npm run build` in `rora-frontend` successfully after the changes.
- The build completed with only the existing large-chunk Vite warnings.
