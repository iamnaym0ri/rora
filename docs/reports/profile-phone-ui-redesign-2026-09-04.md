# Phone Profile UI redesign — 2026-09-04

## Fixed

- Rebuilt the phone identity header as a true left/right composition: avatar on the left; enlarged display name, username, bio, and the action rail on the right.
- Moved the phone action rail into the identity column in the component tree. Edit/Message, Share, and More now share a pill-shaped row; More is circular and neutral action borders use `rgba(255,255,255,.2)`.
- Consolidated the four account stats into one horizontal glass rail with interior separators and a `.2` outer border.
- Standardized Profile glass blur to the desktop/Verse-preview strength of `11px`, including phone identity actions, stats, activity deck, focused content glass, Verse-card management, post-viewer controls, and the edit-profile scrim.
- Raised the phone activity deck's external border to `.2`. Existing borders inside the deck now use `.15`; semantic state borders keep their original hue while using the same `.15` opacity.
- Reduced the phone sticky library selector from its former tall control to a 30px-button compact rail, raised its external border to `.2`, and changed the label to `{username}’s verses`.
- Raised the phone content stream shell border to `.2`.
- Redesigned phone Profile Verse cards:
  - removed the owner metadata chips;
  - enlarged the owner avatar and placed the display name directly beside it;
  - pinned Verse name, description/tagline, and metadata to the bottom of the hero;
  - placed Like, Comment, and Share together at the far left;
  - placed the fit-content Preview Verse action opposite them on the same row.
- Removed the open-state highlight class from the comment button.
- Removed the phone “About this Verse” copy block while retaining comment count/status, and made the aligned send control circular.
- Updated the phone edit-overlay visual test to close through its actual phone Cancel control; the phone sheet intentionally has no desktop-style close button.

## Partial

- None for the requested phone Profile scope.

## Deferred

- None.

## Audit mismatches

- The broader `profile-preview-mutual-friends.spec.ts` run still contains an unrelated desktop-only assertion for the collapsed mutual-friends empty-state font (`<= 10px`) while the existing rendered value is `14.72px`. This task did not alter the desktop friends rail. The Profile phone tests and the touched phone Verse-card/touch-switcher tests pass.

## Verification

- `npx playwright test tests/visual/mobile-profile-phase5.spec.ts tests/visual/profile-preview-mutual-friends.spec.ts --grep "mobile-profile-phase5|phone Verse cards|phone activates the clipped post viewport"` — 16 passed.
- `npm run build` — passed, including Command Panel contract/freeze checks and the private-data-plane bundle assertion.
- `git diff --check` — passed for the working tree.

## Files changed for this pass

- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/mobile-profile-phase5.spec.ts`
- `rora-frontend/tests/visual/profile-preview-mutual-friends.spec.ts`
