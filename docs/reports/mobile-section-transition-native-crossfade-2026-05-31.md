# Mobile Section Transition — Native Cross-fade

Date: 2026-05-31

## Scope

Replaced the "jagged" mobile section swap (Feed ↔ Messages ↔ Verse Hub ↔
Overview ↔ Profile) with a native-feeling cross-fade plus a cleaner CSS
fallback. Follow-up to the deferred "true two-pane cross-slide" item in
`docs/reports/mobile-section-transition-polish-2026-05-31.md`.

## Root cause of the jaggedness

1. The previous mobile keyframe animated `filter: blur(7px) → blur(0)`.
   Animating CSS blur on phone GPUs is the single biggest known cause of
   stutter — it forces a per-frame composite pass over the whole section.
2. There was no outgoing animation at all. React Router unmounts the old
   section synchronously, so the user saw "instant blank → busy entry
   animation" instead of a real cross-fade between the two screens.

## Fixed

- `rora-frontend/src/main/MainShell.jsx`:
  - Imported `flushSync` from `react-dom`.
  - Added `runSectionViewTransition(updater)` which wraps the React
    state/route update in `document.startViewTransition` (with `flushSync`
    inside the callback so the browser captures a real "after" snapshot)
    when supported. Falls through when the browser lacks support, when
    `prefers-reduced-motion: reduce`, or when not on a phone.
  - Wired the four non-profile dock buttons (Feed, Messages, Verse Hub,
    Overview) through it. Profile keeps the CSS-only path because
    `openOwnProfile` is async and routes via multiple branches.
- `rora-frontend/src/main/main.css`:
  - Rewrote `@keyframes main-phone-section-enter` to drop the blur and the
    scale, keeping a small horizontal nudge + opacity only.
  - Shortened the entry animation from `.34s` to `.26s` and swapped the
    easing to the Apple-style `cubic-bezier(0.32, 0.72, 0, 1)` (the curve
    iOS uses for tab swaps).
  - Tightened the directional offset from 18 px to 12 px so the motion
    reads as a confirmation, not a hop.
  - Added `view-transition-name` declarations:
    - `main-section-stage` on the phone section root, so the View
      Transitions API targets only the swapping content.
    - `main-shell-topbar` on `.main-mobile-topbar` and `main-shell-dock`
      on `.main-mobile-dock`, so the persistent chrome stays anchored
      during the native cross-fade.
  - Added `::view-transition-old(main-section-stage)` and
    `::view-transition-new(main-section-stage)` keyframes for the cross-
    fade (outgoing slides slightly opposite to the incoming direction).
  - Disabled view-transition animation under `prefers-reduced-motion`.

## Verification

- Ran `npm run build` in `rora-frontend/`. Result: passed. Only the pre-
  existing large-chunk warnings remain.
- No browser screenshot pass this turn.

## Notes for next turn

- Browser support for the View Transitions API: Chrome 111+, Safari 18+
  (late 2024), modern Android WebView. Older targets fall through to the
  improved CSS-only animation, which already feels noticeably cleaner
  thanks to dropping the blur.
- Profile dock button intentionally uses the CSS-only path because
  `openOwnProfile` may run async work (lookup → toast on failure). If we
  want the cross-fade there too, refactor `openOwnProfile` to return the
  sync navigation target so we can wrap the `navigate` call.
