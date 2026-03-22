# Aesthetic iPad Safari Blue Text Investigation

Date: 2026-03-21

## Summary

Investigated reports of white text rendering as blue on a real iPad 9th generation in Safari within the Aesthetic iPad UI.

The issue was not random font rendering. The affected strings in the screenshots were all inside interactive button-based cards and rows:

- Explore hero cards and trending cards
- Profile create-board tile
- Messages / Global chat thread rows

## Root Cause

The shared frontend reset in `rora-frontend/src/index.css` styled `button` but did not assign a text color.

Relevant evidence:

- `:root` already sets the app text color to white-ish: `color: rgba(255, 255, 255, 0.92);`
- Affected Aesthetic iPad UI surfaces render their labels inside `<button>` elements:
  - `rora-frontend/src/blocks/features/exploreBlock.jsx`
  - `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
  - `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- Several child text classes in those surfaces do not set `color` explicitly, so they rely on button inheritance.

Desktop Chromium tolerated that. iPad Safari applied its default action/button blue to those button labels instead of inheriting the verse text color.

## Fix Applied

Updated the shared button reset in `rora-frontend/src/index.css`:

- Added `color: inherit;` to the global `button` rule

This makes button-based UI labels inherit the intended surrounding white text color instead of Safari's default button blue.

## Why This Fix

This is the smallest fix that matches the actual failure mode:

- It preserves existing component markup.
- It avoids scattering one-off color overrides across every affected card class.
- It should correct the blue text not only for the reported Explore / Profile / Messages cases, but also for other button-based verse UI labels that rely on inherited text color.

## Fixed

- Safari/iPad button text should now inherit the verse text color instead of rendering blue by default.

## Partially Fixed / Needs Runtime Confirmation

- This was verified by code inspection and build verification.
- Live confirmation on the actual iPad Safari session is still needed to confirm there are no separate anchor/data-detector blue cases.

## Deferred

- No anchor-specific Safari override was added because the screenshots pointed to button-based UI, not `a` tags or iOS data detectors.

## Verification

Ran:

- `npm run build` in `rora-frontend`
