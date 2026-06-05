# Aesthetic Mobile Profile Sticky Header Opacity Followup - 2026-06-04

## Scope

Follow-up to the Aesthetic mobile profile sticky header behavior. The desired behavior is:

- Keep the profile section rail in its original inset/rounded shape.
- Remove the top gap when it becomes sticky.
- Make the header fully opaque so scrolling posts disappear behind it instead of showing through.

## Fixed

- Updated `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`.
- Restored the profile `Posts / Boards / Saved` rail to the original inset width and rounded shape after briefly testing a full-width treatment.
- Kept the sticky offset at `top: -16px` so the content-padding gap above the sticky rail is removed.
- Set the profile rail background to opaque `#050507`.
- Set the Aesthetic phone topbar background to opaque `#050507`.
- Set full-route/profile post viewer headers to opaque `#050507` so content scrolls behind solid chrome.

## Partially Fixed

None.

## Deferred

None.

## Audit Mismatch Items

- The requested change was not to make the profile rail full-width. That full-width treatment was removed.
- The remaining change is scoped to opacity and sticky top-gap behavior.

## Verification

- `npm run test:visual -- aesthetic-phone-phase8a-visual-polish.spec.ts --grep "profile social stats are flat and quick rail stays on one soft row"` passed.
- `npm run build` passed. Vite emitted the existing large chunk warning only.
