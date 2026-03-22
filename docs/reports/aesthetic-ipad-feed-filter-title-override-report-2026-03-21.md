# Aesthetic iPad Feed Filter Title Override Report

Date: 2026-03-21

## Scope

Targeted iPad-only feed title fix for the Aesthetic verse:

- when the feed is filtered by an aesthetic through the Aesthetic filter UI, the feed title should override to that aesthetic name
- preserve the existing filter fetch behavior and avoid changing the backend query contract

No desktop title behavior was changed.

## Fixed

### 1. Reused the tablet title formatter for active aesthetic filters

Updated:

- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`

Changes:

- added a local `tabletTitleSeed` fallback that is built from `routeState.aestheticFilter` when no `feedSeed` is active
- kept the existing `feedSeed` route state semantics untouched so filter clicks still fetch by `aestheticFilter` rather than by search/explore seed
- routed the iPad feed title through `resolveTabletFeedTitle(tabletTitleSeed)` instead of only `resolveTabletFeedTitle(feedSeed)`

Result:

- tapping an aesthetic filter on iPad now updates the feed title to that aesthetic, for example `Goth Aesthetic`
- Explore/search seed titles still work the same way they did before

## Deferred

- No desktop feed title behavior was changed.
- No changes were made to the feed request payload or filter intent contract.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- passed
