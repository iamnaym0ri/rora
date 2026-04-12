# Self-Verse iPad Overlay And Verse Library Layout Report

Date: 2026-04-11

## Scope
- Fix the owned self-verse iPad layout so the hero image is no longer compressed by the right-side stats rail.
- Make the owned self-verse tablet presentation follow the same floating-overlay pattern already used by the joined/browse verse hero.
- Change Verse Library shelves from wrapping grids to horizontal scrollers.
- Tighten the Verse Library top chrome alignment without changing the visual theme.

## Problem
- In the owned self-verse flow on tablet, the hero image and the desktop stats rail were still participating in the same two-column showcase layout.
- On iPad this caused the right-side stats panel to steal width from the hero, which made the hero feel compressed instead of behaving like the joined verse hero.
- In Verse Library, each shelf row still wrapped cards into multiple lines because it used a responsive grid instead of a horizontally scrolling rail.
- The Verse Library header also had a few layout mismatches relative to the requested tablet treatment:
  - title felt too large
  - search field was too wide and not centered strongly enough
  - browse close control was still acting like the older browse toggle instead of a simple circular `X`
  - placeholder alignment in the library search field was not tuned for the empty state

## Discovery
- The owned self-verse view already had tablet sizing constraints, but it did not have a tablet-specific content-placement model for the owned showcase itself.
- The owned showcase hero was still rendering the desktop rail as a sibling panel, which meant tablet height constraints alone could not stop the hero from being visually narrowed.
- The joined/browse verse hero already had the correct tablet pattern in place:
  - a title/action overlay anchored on one side
  - a floating description/stats card anchored on the other side
- Verse Library shelf rows were implemented with:
  - `grid-template-columns: repeat(auto-fit, minmax(240px, 1fr))`
- That grid is good for auto-wrapping desktop tiles, but it directly conflicts with the requested shelf behavior where extra verses should continue on the x-axis instead of dropping to a new line.
- The Verse Library top chrome also had layered breakpoint overrides, so even when the right pieces existed, alignment could drift because different ranges were pushing the same row between different layout models.

## Likely Cause
- Highest-confidence cause for the self-verse issue:
  - the owned self-verse showcase was added after the earlier iPad pass and never inherited the same overlay composition that the joined verse hero already uses.
- Highest-confidence cause for the library shelf issue:
  - the shelf row was still authored as a grid layout, so wrapping was expected behavior rather than a bug in overflow itself.
- Likely cause for the browse-header misalignment:
  - the row had accumulated desktop/grid and tablet/flex rules over time, which made it easy for the title, centered search, and exit button to look acceptable in one viewport but not feel intentionally centered in another.

## Guesses And Outside-Analysis Context
- If a future iPad retest still shows self-verse overlay issues, the next thing to inspect is not the old right rail anymore; it will more likely be overlay crowding from real WebKit viewport math:
  - effective hero height after browser chrome collapse/expand
  - safe-area inset behavior
  - the exact rendered width of the floating stats card versus hero width
- If the Verse Library header still looks slightly off on a real device, the next likely source is responsive rounding at the actual tablet viewport width rather than missing structure:
  - `window.innerWidth`
  - `document.documentElement.clientWidth`
  - the computed width of `.main-top-search-wrap.is-verse-browse`
  - whether the title and close button occupy more real width than they do in desktop emulation
- If shelf scrolling feels wrong on-device, check:
  - whether momentum scrolling is smooth in Safari
  - whether the visible scrollbar thickness is acceptable on iPad
  - whether card min-width should be reduced slightly for 840px portrait widths
- This pass intentionally stayed layout-only:
  - no new color direction
  - no typography family changes
  - no new visual treatment beyond reusing existing overlay/card structures

## Fixed
- Updated the owned self-verse tablet hero in [`rora-frontend/src/main/sections/VersesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/VersesSection.jsx) so tablet mode now uses:
  - a left anchored hero title + enter button overlay
  - a floating hero stats/description card overlay
  - no separate right-side stats rail on tablet
- Preserved the desktop owned showcase rail for non-tablet layouts.
- Added tablet-specific owned-self-verse overlay hooks in [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css) so the overlayed stats card and title block sit inside the hero instead of compressing it.
- Changed Verse Library shelf rows in [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css) from a wrapping grid to a horizontal scroll rail with:
  - x-axis overflow
  - thin scrollbar styling
  - snap-friendly fixed card widths
- Updated Verse Library top chrome in [`rora-frontend/src/main/MainShell.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/MainShell.jsx) and [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css) to:
  - use the requested circular `X` close control in browse mode
  - reduce the library title size
  - narrow and center the search field more intentionally
  - center the empty-state search placeholder/icon grouping
- Corrected visible “Liblary” copy to “Library” in the top chrome and related browse labels while touching the same surface.

## Partially Fixed
- The implementation now matches the requested structural behavior in code:
  - self-verse stats are moved off the tablet side rail and onto the hero overlay
  - library shelves scroll horizontally instead of wrapping
  - browse chrome uses the requested close control and tighter alignment
- I could not validate against a physical iPad from this environment, so final confirmation of spacing and feel on real Safari hardware is still pending.

## Deferred
- I did not retune desktop self-verse layout behavior beyond the minimum conditional needed to keep the tablet rail from rendering.
- I did not introduce new device telemetry or a dedicated debug mode for measuring real iPad overlay dimensions.
- I did not make visual-theme changes, per request.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
- No additional browser/device automation was run in this pass, so the remaining validation step is a manual iPad check of:
  - owned self-verse hero width
  - overlay placement and readability
  - Verse Library shelf scrolling behavior
  - Verse Library top chrome alignment and close button behavior
