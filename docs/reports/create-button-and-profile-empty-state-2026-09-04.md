# Create button and profile Verse-library empty state

Date: 2026-09-04

## Scope

- Match the Create Verse “Assemble my Verse” action to the solid pink Edit Profile action.
- On phone profiles, halve the empty Verse-library container height and keep its message centered.

## Fixed

### Assemble action

- Added a dedicated Create Verse primary-action token with the exact `#ff4f73` profile-action pink.
- Applied the token to both the button background and border.
- Matched the dark ink color used by the phone Edit Profile button.

### Empty Verse library

- Added a specific class to the no-Verse-card state so unrelated empty and Saved states are not resized.
- On phone, the profile stream detects that state and uses exactly 50% of its normally measured active height.
- Removed the unused empty-shell padding and reserved scrollbar gutter.
- Made the stream, pane, and empty state share the shortened height so the message is centered vertically and horizontally.
- The selector continues to work if the last visible Verse card is removed during the session.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- None found in the affected surfaces.

## Verification

- `npx playwright test tests/visual/verse-assembly-overlay.spec.ts --grep "stacks the form on phone"` — passed and confirmed the button background/border resolve to `rgb(255, 79, 115)`.
- `npx playwright test tests/visual/profile-preview-mutual-friends.spec.ts --grep "phone empty Verse library"` — passed; the stream measured 50% of its full calculated height and the message center matched the shell center on both axes.
- `npx eslint src/main/profileLibrary/ProfileVerseLibrary.jsx src/pages/VerseGenerateFlow.jsx` — passed.
- `git diff --check` — passed.
- `npm run build` — passed, including Command Panel prebuild contracts and the private-data-plane postbuild assertion.
