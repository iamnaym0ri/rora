# Desktop Settings Inner Scroll Shell Report

Date: 2026-04-11

## Scope
- Desktop-only layout pass for:
  - main settings page
  - verse settings page
- Keep the page itself fixed on desktop and move scrolling into the actual settings content area.
- Stretch the section rail to the same vertical span as the new settings content frame.

## Problem
- On desktop, reaching the lower settings sections required scrolling the entire page.
- That made the whole settings surface feel unstable instead of behaving like a fixed workspace with a dedicated content viewport.
- The section rail also stopped short instead of visually running the same depth as the main settings content area.

## Discovery
- The existing layouts already separated the page into:
  - top header
  - section rail
  - main settings content
  - status card on main settings
- But the content column itself was not a dedicated scroll container, so the browser page remained the thing that scrolled.
- The section highlighting logic used `IntersectionObserver` against the viewport, which also needed to be redirected once scrolling moved into an inner container.

## Likely Cause
- The original settings pages were built as long document surfaces rather than fixed-height desktop workspaces.
- Because of that:
  - the shell never locked to viewport height
  - the settings content never became its own scrolling region
  - the section observer followed page scroll instead of content-panel scroll

## Guesses And Outside-Analysis Context
- I treated the “options on the right” request as referring to the section rail that auto-scrolls to sections, even though in the current desktop main settings layout that rail is visually on the left and the status card is on the right.
- If you meant the status card instead, the current implementation still keeps the status card on the right and only stretches/rebalances the section rail.
- This pass is desktop-only and activates on the wide desktop layout, so tablet/mobile scrolling behavior was intentionally left alone.

## Fixed
- Added dedicated inner scroll wrappers for:
  - main settings layout
  - verse settings layout
- Desktop settings pages now:
  - lock the outer shell to the viewport height
  - stop page-level scrolling
  - scroll only inside the bordered settings content frame
- The new content frame has:
  - thin border
  - border radius
  - transparent background
  - equal padding
- Redirected section tracking observers to the new inner scrollers so the active rail state still follows the visible section.
- Stretched the desktop section rails to the same vertical span as the new content frame and distributed their button content with a space-around layout.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
