# Phone Profile comments follow-up — 2026-09-04

## Fixed

- Restored a clearly visible send glyph in the phone Verse-comment composer by giving the SVG an explicit `18px` footprint and preserving visible disabled-state contrast.
- Removed the redundant `{N} comments` metadata from the expanded comment panel; the action-row comment count remains the single count source.
- Removed the unused `content` placeholder box from the edit-profile preview component and deleted its styling.
- Introduced a phone activity-deck-only `7px` blur token. The rest of the Profile glass contract remains at `11px`, while the Verse / Connections / Friends deck now reveals more of the banner.

## Partial

- None.

## Deferred

- None.

## Audit mismatches

- None within this follow-up scope.

## Verification

- `npx playwright test tests/visual/mobile-profile-phase5.spec.ts tests/visual/profile-preview-mutual-friends.spec.ts --grep "identity, stats, activity|edit profile sheet|phone Verse cards"` — 3 passed.
- `npm run build` — passed, including Command Panel contract/freeze checks and the private-data-plane bundle assertion.
- `git diff --check` — passed.
