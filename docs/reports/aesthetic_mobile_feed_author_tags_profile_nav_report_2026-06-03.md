# Aesthetic Mobile Feed Author Tags Profile Navigation Report

**Date:** 2026-06-03  
**Surface:** Aesthetic Verse phone Feed  
**Status:** Fixed

## Fixed

- Feed author `@` tags are back to compact chip sizing.
  - File: `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
  - The link variant no longer inherits the larger parent font.
  - The chip now has a fixed compact height, explicit small body font, and button reset styles that preserve the existing pill look.

- Feed author tags now receive taps reliably and navigate to the respective profile when a subaccount id is available.
  - Files:
    - `rora-frontend/src/verses/aestheticPhone/AestheticPhoneFeed.jsx`
    - `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
  - Author ids are now normalized from packet fields plus nested `author` / `user` id aliases.
  - The author pill explicitly opts back into pointer events so the media image cannot intercept the tap.
  - The existing `OPEN_PROFILE_EXPANDED` intent is reused; no route contract changes were made.

- Added regression coverage.
  - File: `rora-frontend/tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`
  - The test verifies compact chip metrics and that tapping the author tag opens `/verses/users/subacc/991`.
  - Adjacent feed card like/open/hide paths were also re-run to confirm pointer handling still works.

## Partially Fixed

- None.

## Deferred

- Editorial/seed rows still require a real author/subaccount id from the backend to navigate. Rows without an id remain non-navigable to avoid accidentally opening the viewer's own profile.

## Audit Mismatch Items

- None. This was a frontend normalization and CSS interaction issue only; no backend/API/Supabase changes were required.

## Verification

- `npx eslint src/verses/aestheticPhone/AestheticPhoneFeed.jsx tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`
  - Source passed; the spec file is ignored by the current ESLint config.
- `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts -g "feed author tags"`
- `npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts -g "feed like, open, view, and hide"`
- `git diff --check -- rora-frontend/src/verses/aestheticPhone/AestheticPhoneFeed.jsx rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css rora-frontend/tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts`
