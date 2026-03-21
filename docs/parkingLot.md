Do not debug backend settings APIs. The bug is in the Aesthetic iPad frontend route-state flow.

The current issue is most likely that the iPad faux-section sync logic in `verseNav.jsx` is still reapplying or preserving stale `regionOverride.center` state during transition to the dedicated `/verse/aesthetics/settings` route.

Treat settings as a hard dedicated-route boundary, not as another tablet section transition.

Investigate and fix in this order:

1. In `verseNav.jsx`, find the tablet/iPad faux-section sync effect that writes `routeState.regionOverride.center` (and left/right clear overrides) for Aesthetic tablet sections.
   - Add a hard guard so that if the current path is the settings path, that effect does NOTHING.
   - It must not write `regionOverride.center`
   - It must not write `regionOverride.left`
   - It must not write `regionOverride.right`
   - It must not rebuild faux-section shell state on `/settings`

2. In the `OPEN_VERSE_SETTINGS` intent handler, stop carrying forward stale faux-section state.
   - Do not navigate to settings with a mutated copy of the current fake-section-heavy `routeState`
   - Build a clean minimal settings state object instead
   - Preserve only what is truly needed for settings:
     - `settings.section`
     - `settingsReturnTo`
   - Do NOT carry:
     - `regionOverride`
     - `overlayOverride`
     - `overlay`
     - `postFocus`
     - `prevCenterOverrideBeforePostFocus`
     - `prevCenterOverrideBeforeExplore`
     - `tabletBoardSelection`
     - `tabletViewer`
     - or other faux-section view state

3. Strengthen the settings-path cleanup/normalization effect.
   - On `/settings`, sanitize route state so it cannot retain old faux-section overrides
   - Explicitly clear:
     - `regionOverride.center`
     - `regionOverride.left`
     - `regionOverride.right`
     - overlay/postFocus leftovers
     - tablet board/viewer leftovers if present

4. Do not change the stored settings payload or backend. The route exists and is correct.

5. Add temporary debug logging only if needed to prove order of writes:
   - `location.pathname`
   - `tabletSection`
   - `routeState.regionOverride`
   - `routeState.settings`
   - log before and after:
     - `OPEN_VERSE_SETTINGS`
     - tablet section sync effect
     - settings cleanup effect

Expected outcome:
- clicking settings from feed, explore, messages, board, or profile should always render the dedicated settings route
- old faux-section center content should never remain visible on `/settings`
- explore should not snap back
- settings should become the sole owner of the screen on its path
