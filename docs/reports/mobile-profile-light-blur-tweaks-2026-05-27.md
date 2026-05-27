# Mobile Profile Light Blur Tweaks - 2026-05-27

## Scope

Adjusted only mobile profile blur styling in `rora-frontend/src/main/main.css`.

## Fixed

- Added a scoped phone profile blur token: `--main-profile-light-blur: 2.5px`.
- Reduced mobile profile stat tile blur from the heavier frost to the new light blur.
- Added the same light blur to the mobile profile activity deck container that holds the Verse, Connections, and Friends slide panels.
- Added the same light blur to the three mobile profile activity tab surfaces.
- Reduced the mobile activity slide card blur to the same light blur.
- Added the same light blur override to mobile profile tweet rows.
- Added the same light blur override to the mobile profile source pill, the other transparent profile surface with blur styling visible in the phone profile section.

## Partially Fixed

- None.

## Deferred

- No layout, color, spacing, or component logic changes were made.
- Desktop and tablet profile blur values were left unchanged because the request was specifically for mobile profile UI.

## Audit Mismatch Items

- None found.

## Verification

- Ran `npm run build` in `rora-frontend`.
- Result: passed. Vite emitted the existing large chunk size warning, but the production build completed successfully.
