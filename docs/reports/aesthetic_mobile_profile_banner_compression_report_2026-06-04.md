# Aesthetic Mobile Profile Banner Compression Report - 2026-06-04

## Scope

Investigated why the Aesthetic mobile subaccount profile banner rendered in the DOM but disappeared or compressed for the `rora.Aesthetic` account while default and other accounts still showed their banners.

## Finding

The banner wrapper was present and the profile identity could resolve a banner, but `.av-phone-profile__hero` lived inside a fixed-height column flex scroller. Because the hero was a normal flex item, it inherited the default `flex-shrink: 1`.

Profiles with a small amount of content did not pressure the flex column enough to expose the issue. A content-heavy profile like `rora.Aesthetic`, which owns most verse posts, could force the hero flex item to shrink until the banner appeared hidden/compressed even though inspect element still showed it in the DOM.

## Fixed

- Updated `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`.
- Locked `.av-phone-profile__hero` to the intended 148px profile banner size with `min-height: 148px` and `flex: 0 0 148px`.
- Set the hero image to `display: block` so the media fills the locked banner box cleanly.
- Added a regression in `rora-frontend/tests/visual/aesthetic-phone-phase7-edge-states.spec.ts` that opens the full-screen profile stack from a feed author, loads a 24-post profile payload, and verifies the collage banner remains expanded and non-shrinking.
- Updated the Phase 7 media-heavy mock in `rora-frontend/tests/visual/aestheticPhonePhase7Mock.ts` so its prolific feed author is a non-self subaccount, allowing the regression to exercise the profile stack path from the screenshots.

## Partially Fixed

None.

## Deferred

None for this issue. Broader cleanup of the untracked Aesthetic mobile surface is outside this fix.

## Audit Mismatch Items

- The issue was not a missing backend banner URL or failed image render.
- The DOM/banner element existing in inspect element matches the root cause: CSS flex shrink compressed the visible box under high content pressure.

## Verification

- `npm run test:visual -- aesthetic-phone-phase7-edge-states.spec.ts --grep "Content-heavy profile stack keeps the collage banner expanded"` passed.
- `npm run test:visual -- aesthetic-phone-phase8a-visual-polish.spec.ts --grep "profile banner is full-width and avatar overlaps its lower-left edge"` passed.
- `npm run build` passed. Vite emitted the existing large chunk warning only.
