# Aesthetic Mobile Profile + Dark Theme Polish Report

Date: 2026-06-03

## Scope

Polished the Aesthetic Verse mobile UI profile header and neutralized remaining brown/sepia surface fills in the phone-specific stylesheet.

Changed files:

- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
- `rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`

## Fixed

- Profile avatar shape:
  - Changed `.av-phone-profile__avatar` from an 18px rounded rectangle to a true circular avatar using `border-radius: 999px`.
  - Kept `overflow: hidden` so uploaded avatar images clip to the circle.
  - Replaced the avatar fallback fill from warm brown `#17100e` to neutral near-black `#0c0c0e`.

- Profile banner / avatar overlap:
  - Removed the `margin-top: -44px` pull on `.av-phone-profile__identity`.
  - The identity row now sits below the banner in normal document flow.
  - Updated alignment from `end` to `center` so the circular avatar, name block, and edit/follow actions align cleanly without covering the banner.

- Mobile UI default dark tone:
  - Added neutral near-black panel tokens:
    - `--av-panel: rgba(12, 12, 14, 0.90)`
    - `--av-panel-strong: rgba(8, 8, 10, 0.96)`
  - Replaced visible warm brown fills on feed cards, search/history panels, post focus surfaces, composer sheets, message rows, full-screen routes, and action sheets with neutral near-black fills.
  - Reduced the peach/gold root and composer vignette alphas so warmth remains an accent, not the default background cast.
  - Reworked the profile banner fallback gradient to sit on `--av-bg-soft` with only a subtle coral accent.

- Regression coverage:
  - Extended the Phase 8A visual polish spec to assert the new neutral panel tokens.
  - Added a profile geometry check proving:
    - the banner and avatar are visible,
    - the avatar top sits below the banner bottom,
    - the avatar is square in layout and circular by border radius.

## Partially Fixed

- None.

## Deferred

- The bone/coral/gold accent palette remains intentionally present for selected buttons, badges, and verse identity accents. This pass only changed default backgrounds and panel chrome to neutral near-black.

## Audit Mismatch Items

- None found during this pass.

## Verification

Command run:

```bash
cd rora-frontend
npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts
```

Result:

- `16 passed (4.2m)`
