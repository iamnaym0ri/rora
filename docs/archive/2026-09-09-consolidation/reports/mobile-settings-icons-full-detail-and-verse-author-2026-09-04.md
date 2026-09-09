# Mobile Settings icons, full-detail layout, and Verse author polish

Date: 2026-09-04

## Scope

- Give every option in the phone Settings and Verse Settings indexes a relevant icon.
- Make an opened phone settings section replace the index and occupy the full remaining content area without the inherited rounded outer frame.
- Refine the phone Verse Preview author row so it is centered between dividers, uses the profile display-name typography, and has a doubled avatar.

## Fixed

### Main Settings index

- Replaced the generic decorative circles with Lucide icons mapped to every registered section:
  - Account: user
  - Privacy: shield
  - Notifications: bell
  - Social & Feed: newspaper
  - Platform: monitor controls
  - Verses: book
  - Platform Intelligence: brain circuit
  - Backer Badge: award
  - Backer Privileges: crown
  - Support: life buoy
  - Legal: scales
  - Connected Accounts: link
  - Sessions & Password: key
  - Account Lifecycle: removed-user state
- Kept a Settings icon fallback for any future registry entry without an explicit mapping.

### Main Settings phone detail layout

- Retained the existing index-to-detail navigation contract.
- Removed the tablet scroller's inherited border, inset padding, and border radius in phone detail mode.
- Made the detail body, content shell, scroller, content stack, and selected section span the full remaining width and height.
- Kept the internal grouped rows intact while making the selected section's outer wrapper square and transparent.

### Verse Settings phone navigation and detail layout

- Added a phone index-to-detail navigation state equivalent to Main Settings.
- A rail selection now renders only that Verse Settings section on phone.
- The back button returns from a selected section to the Verse Settings index before leaving the page.
- Added section-specific icons for Data & Learning, Recommendations, Your Verses, Rora Support Access, Join Manager, and Blocked Users.
- Removed the inherited rounded content-scroller frame and expanded the selected section to the full remaining content area.
- Reset the detail scroller to the top on each phone section change.
- Desktop and tablet retain their multi-section scrolling behavior.

### Verse Preview author identity row

- Scoped the visual change to phone preview sheets so desktop layout remains unchanged.
- Doubled the author avatar from 38px to 76px.
- Added balanced 16px vertical padding and explicit top/bottom dividers, preventing the avatar or copy from touching either rule.
- Vertically centered the avatar and author copy.
- Applied the same light script family used for profile display names to the displayed author name.
- Removed the duplicate border on the following Product Posture block so the lower divider remains a single hairline.

### Regression coverage

- Expanded `mobile-settings-phase5.spec.ts` to assert:
  - every Settings and Verse Settings rail option renders an SVG icon;
  - both detail layouts match their body width and height;
  - selected cards fill the scroller;
  - outer scroller borders and radii are zero;
  - back navigation restores the Verse Settings index.
- Updated the older mobile Settings card assertion to enter the new phone detail state first and validate the transparent square wrapper plus dark grouped body.
- Added a phone Verse Preview assertion for the 76px avatar, divider clearance, and display-name font treatment.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- A combined run of `mobile-batch2-quality.spec.ts` exposed two pre-existing profile-fixture assertions outside this task: the stats test still expects a `Content` label, and the empty activity fixture still expects an activity row. The Settings assertion in that file was updated and passes; the unrelated profile assertions were not changed here.

## Verification

- `npm run build` — passed, including Command Panel prebuild contracts and private-data-plane postbuild assertion.
- `npx eslint src/main/settings/components/SettingsRail.jsx src/main/verseSettings/components/VerseSettingsRail.jsx src/main/verseSettings/components/VerseSettingsLayout.jsx src/main/verseSettings/VerseSettingsPage.jsx src/pages/VersePreviewPage.jsx tests/visual/mobile-settings-phase5.spec.ts tests/visual/mobile-batch2-quality.spec.ts tests/visual/verses.spec.ts` — passed with no source errors; the three Playwright files are ignored by the current ESLint configuration.
- `npx playwright test tests/visual/mobile-settings-phase5.spec.ts` — 8/8 passed, including all three phone widths and the new Verse Settings geometry test.
- Focused Playwright run — Verse Settings icon/full-detail test and phone Verse author treatment test passed.
- `npx playwright test tests/visual/mobile-batch2-quality.spec.ts --grep "settings cards expose"` — 1/1 passed.
- `git diff --check` — passed.
