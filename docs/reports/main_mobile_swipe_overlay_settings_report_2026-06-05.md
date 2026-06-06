# Main Mobile Swipe, Overlay, And Settings Report - 2026-06-05

## Fixed

- Profile carousel versus Saved swipe:
  - Added a profile swipe exclusion guard in `rora-frontend/src/main/sections/ProfileSection.jsx` so the phone `content <-> saved` gesture does not run when the touch starts inside focused post media, carousel slides, video/audio, buttons, inputs, or the full-screen post strip.
  - Marked focused post carousel viewports with `data-profile-carousel="true"` and added phone CSS `touch-action: pan-x pinch-zoom` plus x overscroll containment in `rora-frontend/src/main/main.css`.
  - Result: carousel swipes stay local to the slideshow; switching to Saved still works from non-carousel profile space.

- Overview overlays x-axis scroll:
  - Clamped phone overview modal/slot/enter-verse overlays to viewport width.
  - Added `overflow-x: hidden` and `max-width: calc(100vw - 32px)` to the overlay cards/panels and constrained form controls.
  - Result: overview overlays scroll vertically only on phone.

- Create/enter Verse overlay close affordance:
  - Added a visible close button to the overview enter-verse prompt.
  - Reinforced the existing `VerseCreatorFlow` close button on phone by pinning it inside the safe area.
  - Result: the create/enter verse overlay can be closed by visible button or backdrop click where the existing flow supports backdrop close.

- DM board share confirmation:
  - Added a board-send confirmation step in `rora-frontend/src/main/components/ShareSheetModal.jsx`.
  - Friend taps for board shares now open a confirmation panel; only "Send board" calls `/rora/main/feed/share`.
  - Result: boards are guarded before sending, while regular direct sends keep their current behavior.

- DM shared post carousel swipe UX:
  - Added gesture-axis detection and click suppression to `SharedPostCard.jsx`.
  - Added matching horizontal-swipe gating to `SharedPostOverlay.jsx`.
  - Added a messages phone-swipe exclusion guard in `MessagesSection.jsx` so the thread/list navigation gesture ignores carousel/media/composer zones.
  - Result: carousel swipes in DMs no longer compete with "back to conversations" swipes.

- Mobile Settings list/detail UX:
  - Changed `SettingsPage.jsx` so phone settings has an index screen first, then renders exactly one selected settings section.
  - Back on a detail screen returns to the settings index; desktop/tablet keeps the existing scroll-spy behavior.
  - Added a phone scroll reset when moving between index/detail so a long detail page cannot leave the index scrolled out of view.
  - Added `is-phone-settings-detail` CSS to hide the unused rail/content side per mode.
  - Result: phone settings now behaves like an iPhone-style settings list instead of scrolling down to hidden sections.

## Partially Fixed

- The create verse flow already had a close button and backdrop close in markup. The mobile issue was treated as a visibility/fitment problem, so the close button is now fixed in the phone safe area.

## Deferred

- No backend or production data-delivery changes were made. These issues were UI event handling, overlay geometry, and mobile rendering flow problems.
- No Playwright gesture automation was added in this pass; verification used build and focused lint.

## Audit Mismatches

- The share sheet and mobile CSS files already had unrelated dirty changes in the working tree. This report covers the fixes implemented for the current mobile UI request only.

## Verification

- `cd rora-frontend && npx eslint src/main/sections/ProfileSection.jsx src/main/messages/MessagesSection.jsx src/main/messages/components/SharedPostCard.jsx src/main/messages/components/SharedPostOverlay.jsx src/main/components/ShareSheetModal.jsx src/main/settings/SettingsPage.jsx src/main/sections/OverviewSection.jsx`
  - Passed.
- `cd rora-frontend && npm run build`
  - Passed. Vite emitted the existing large chunk-size warning.
