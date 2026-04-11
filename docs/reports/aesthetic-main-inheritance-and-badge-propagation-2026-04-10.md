# Aesthetic Main Inheritance And Badge Propagation

Date: 2026-04-10

## Scope

Focused only on the two behaviors requested for the Aesthetic Verse:

- self-owned aesthetic subaccounts should inherit main-account profile defaults by default
- backer badges should follow the main-account entitlement and verse-specific visibility state anywhere the aesthetic profile identity is rendered

## Fixed

- In `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`, added `buildAestheticSelfIdentity(...)` as the shared identity builder for self-owned aesthetic surfaces. It now resolves profile data in the intended order:
  - explicit component props
  - explicit verse/profile overrides
  - main authenticated account data from `useAuth()`
  - existing subaccount profile data only as a last-resort fallback
- In `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`, switched the self profile card to use the shared identity builder so the right-side profile panel inherits the main account’s `username`, `name`, `bio`, `pfp`, and `banner` by default instead of treating the subaccount seed row as the primary source.
- In `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`, switched the expanded/self profile identity to the same main-first inheritance model and added a self-identity guard so a stale passed-in identity payload no longer suppresses the latest inherited main-account data or badge state.
- In `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx` and `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`, kept the existing `/rora/main/cockpit` lookup as the verse-specific source of `showBackerBadge` / `shouldShowBackerBadge` for the current subaccount, then merged that with the main account’s backer entitlement from the auth session.
- In `rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx` and `rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx`, updated the self fallback identity path to use the same inherited main-account profile model and the same cockpit-derived badge visibility so tablet/profile-adjacent aesthetic flows no longer fall back to stale copied subaccount data or ignore verse-specific badge hiding.
- In `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`, `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`, and `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`, switched self-profile avatar rendering to the same normalized avatar fallback path used by Rora Main so missing profile photos render through the shared default avatar behavior instead of a blank/fallback letter treatment.
- In `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`, wired connection/profile username lines to `UsernameWithBadge` when badge state is present on those identity payloads so aesthetic profile surfaces no longer hardcode plain `@username` text there.

## Partially Fixed

- Remote aesthetic subaccount views still depend on the backend `/verses/users/subacc/:id` payload they receive. This pass intentionally changed the self-owned aesthetic identity path only, because that is where the inheritance rule applies directly and where the reported regression was happening.

## Deferred

- No backend schema or session contract changes were made.
- No non-aesthetic verse identity builders were changed.
- No broader comment/thread username badge rollout was applied outside the identity-driven aesthetic profile surfaces touched here.

## Audit Mismatch

- The original subaccount UI was effectively treating `userSubAccount.profiledata` as the primary source of truth for self-owned aesthetic profiles, even though subaccount creation seeds that data from the main account. That meant later main-account defaults were not inheriting forward on self-owned aesthetic surfaces unless an explicit verse override already existed.

## Verification

- Ran `npm run build` in `rora-frontend` successfully after the changes.
- Confirmed the build completed without compile errors; only the pre-existing large-chunk Vite warnings remain.
