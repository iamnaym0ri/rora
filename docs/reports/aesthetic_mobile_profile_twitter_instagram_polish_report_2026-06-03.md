# Aesthetic Mobile Profile Twitter / Instagram Polish Report

Date: 2026-06-03

## Scope

Adjusted the Aesthetic Verse mobile profile header and profile controls to better match the requested Twitter-style banner/avatar treatment and Instagram-style flat social stats.

Changed files:

- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
- `rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`

## Fixed

- Twitter-style banner / pfp composition:
  - Expanded `.av-phone-profile__hero` through the phone content padding so the banner reaches full width.
  - Removed banner side borders and radius for a cleaner edge-to-edge header.
  - Restored an intentional avatar overlap using `.av-phone-profile__identity { margin-top: -44px; }`.
  - Kept the avatar circular and positioned it over the banner's lower-left edge.
  - Offset the name block and profile actions downward so they sit below the banner instead of floating inside it.

- Instagram-style social stats:
  - Flattened profile stats so `followers` and `following` have no border and no background.
  - Kept `followers` and `following` emphasized with larger numbers.
  - Kept `posts` and `boards` below as quieter secondary stats.

- Quick rail polish:
  - Changed Tracker, Activity, Boards, and Settings back to a single row.
  - Softened the quick rail buttons with lighter borders and lower-opacity panel fills.

- Profile tab spacing:
  - Split profile tabs from the shared activity/settings tab layout.
  - Set Posts / Boards / Saved to `justify-content: space-around` so the labels breathe across the row.

- Regression coverage:
  - Updated the profile geometry test to expect an intentional Twitter-style avatar/banner overlap.
  - Added checks for full-width banner edges.
  - Updated stats/rail coverage to assert:
    - social stats are flat,
    - quick rail uses one four-column row,
    - profile tabs use `space-around`.

## Partially Fixed

- None.

## Deferred

- None.

## Audit Mismatch Items

- None found during this pass.

## Verification

Command run:

```bash
cd rora-frontend
npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts
```

Result:

- `17 passed (4.0m)`
