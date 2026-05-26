# Mobile Feed UI Tweaks - 2026-05-26

## Scope

Targeted frontend-only Feed mobile polish.

No backend, API, Supabase, recipe, payload, contract, MainContext, Verse runtime, desktop, or tablet behavior changes were intentionally made.

## Fixed

- Removed the phone Feed `Load more` affordance from the mobile path.
- Extended the existing Feed near-bottom pagination behavior from tablet to phone so scrolling the packet list automatically loads older joined-verse packets through the existing `/rora/main/feed/joined-verses` cursor contract.
- Removed the descriptive paragraph under `Joined-Verse Feed`.
- Adjusted the phone Feed title to be larger and lighter-weight.
- Replaced the phone `Friends` text button with an icon-only Friends Corner trigger and retained the unread badge.
- Lifted the phone Friends Corner sheet layer above the mobile section dock/topbar layer and kept the existing dark/blur scrim behavior.
- Reduced the mobile bottom section dock footprint and visual weight.
- Increased the mobile `Rora.*` wordmark size in the topbar.
- Added Feed visual coverage proving the phone Feed has no `Load more` button and autoloads page 2 via the existing `before=feed-page-2` cursor.
- Reduced the `Joined-Verse Feed` title weight again for a lighter mobile header.
- Removed the mobile media single-tap isolate/zoom overlay path while preserving double-tap-to-like.
- Removed the `Search users` subtitle under the mobile `Rora.*` wordmark and increased the wordmark footprint.
- Added a lightweight heart burst / icon pop animation for post likes.
- Smoothed the phone comments sheet transition, comment composer focus state, and share sheet entrance for a more native-feeling overlay flow.
- Added Feed visual coverage proving phone media taps do not open the desktop isolate overlay and double-tap still fires the real like API.
- Increased phone Feed post author avatar/fallback size.
- Added a small horizontal inset to the phone Feed header row so `Joined-Verse Feed` and the Friends icon align symmetrically.
- Increased the mobile `Rora.*` wordmark slightly again and changed the title cluster to fit the text instead of clipping it.

## Partially Fixed

- None.

## Deferred

- Real-device iPhone Safari / Android Chrome feel testing remains deferred, matching the existing mobile QA notes.
- No desktop/tablet snapshot refresh was performed.

## Audit Mismatches / Existing Issues

- `npx eslint src/main/sections/FeedSection.jsx` still fails on pre-existing unused variables in `FeedSection.jsx`:
  - `shareTargetsError`
  - `sharingFriendId`
  - `loadShareTargets`
  - `sharePacketToFriend`
- The full `mobile-logic-parity-main.spec.ts` rerun produced one transient Settings failure once, then the same Settings test passed when rerun directly. Feed-related parity assertions passed.

## Verification

- `git diff --check -- rora-frontend/src/main/sections/FeedSection.jsx rora-frontend/src/main/main.css rora-frontend/tests/visual/mobile-feed-phase2.spec.ts docs/reports/mobile-feed-ui-tweaks-2026-05-26.md` - passed.
- `npx playwright test tests/visual/mobile-feed-phase2.spec.ts` - 7 passed.
- `npx playwright test tests/visual/mobile-stability-refinement.spec.ts` - 6 passed.
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts -g "feed:"` - 2 passed.
- `npx playwright test tests/visual/mobile-feed-phase2.spec.ts -g "feed-phone-390x844|feed actions comments"` - 2 passed.
- `npx playwright test tests/visual/mobile-stability-refinement.spec.ts -g "main topbar search opens"` - 1 passed.
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts` - 6 passed, 1 Settings test failed once.
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts -g "settings: a privacy control toggles"` - 1 passed.
