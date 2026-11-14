# Release 2.2.18, item 13: going back slides like a finished swipe

Branch `laptop/2218-back` (worktree `C:\rw\c2218-back`), based on main 5f2372792. Not pushed.

Owner: "Going back from a chat to main dms list is to rough add the same smooth UX like a slideshow when going back, and any place where the back swiping right functionality is implemented."

## Fixed

### The API: `animateSwipeBack` and `useSwipeBack().goBack`
`rora-frontend/src/main/mobile/swipeGestures.js`

- `export function animateSwipeBack({ element, back, stays = false })`
  - `element` can be an element, a ref, or a function that returns one. `stays` is a boolean or a function, asked just before going back.
  - The page slides off to the right (`awayFrom(left)` = screen width minus the page's left edge, plus `SHADOW_REACH_PX`) over 300 ms with `cubic-bezier(.32,.72,0,1)`, using `settleTranslate`.
  - Each frame, a `requestAnimationFrame` loop reads the page's drawn `translate` and calls `showSwipe(node, x / width)`. That is the same mapping a finger drag uses, so the DM list, top bar and profile background follow the page exactly as they do during a swipe.
  - After the slide, the shared `goneBack()` runs. It is the same code the swipe release uses, factored out: `markReturning` → `back()` → `settleAfterBack`.
  - It calls `back()` at once when motion is reduced, or when the page is missing, detached or zero-sized.
  - A module-level `leaving` guard holds from the press (or the swipe release) until `settleAfterBack` settles. A second press does nothing in that time, and a swipe cannot start.
  - If the page disconnects during the slide, it is cleaned up and nothing goes back.
- `useSwipeBack(...)` now returns a stable `goBack()`. Where the hook is enabled (phone), it animates the registered page and then calls the latest `onBack`. Where it is disabled, it just calls `onBack`. Existing callers pass nothing new.
- `settleTranslate` now ignores `transitionend` events that bubble up from children. Before, a pressed back button's background or transform transition (`.main-circle-btn` has `transition: … .15s`) ended the slide early, and `back()` ran mid-slide. This is shared code, so the other `settleTranslate` users (inbox overlay, profile, Verses, channel hub, showcase, creator swipe-back) are also no longer cut short by a child's transition.

### The DM list no longer blinks as the chat closes
`rora-frontend/src/main/main.css`, swipe-back section only.

- **The bug:** when the thread view flips to the list view, `.main-messages-left` picks up `main-messages-phone-list-in` (a fade from opacity 0). The list was already fully visible under the swipe, so the fade replayed and blinked it out as the slide landed. This happened after every completed swipe too.
- **The fix:** a pane going back now adds `html.is-swipe-back-uncovering`, and it is removed 340 ms after settling. While it is set, that animation's duration is `0s`.
  - Only the duration changes, not the name, so removing the class (after the .3s entrance would have ended) does not restart the animation.

### Callers wired (button and Android Back → animated; a completed swipe → the plain close)
| Page | Button | Android Back |
|---|---|---|
| DM thread, `MessagesSection.jsx` | 4765 `onClick={goBackFromPhoneThread}` | 4595 `useDismissLayer(phoneThreadScreen, goBackFromPhoneThread)` |
| Settings, `SettingsPage.jsx` (section → list uses `stays`) | 883 `onClick={goBackInSettings}` | 866 `useDismissLayer(isPhone && Boolean(phoneSectionKey), goBackInSettings)` |
| Someone else's profile, `MainShell.jsx` | 2683 phone top bar `onClick={goBackFromProfile}` | (none exists, see Deferred) |
| Verse preview, `MainShell.jsx` | 2692 phone top bar `onClick={goBackFromVersePreview}` (`animateSwipeBack` on `.main-shell-stage > .main-verse-preview-page`) | (none exists, see Deferred) |

Desktop and tablet are unchanged:
- The profile and preview buttons in the desktop chrome (`.main-top-chrome`, which is hidden on phones) were not touched.
- Settings' `goBack` is a passthrough when `isPhone` is false.

### Comment correction
`MessagesSection.jsx` 4577. It now says that the swipe back starts in the first 32 px (`BACK_EDGE_PX`), and that a sideways swipe elsewhere in the chat is swipe-to-reply. Thresholds are unchanged.

### Legal bindings
`shared/legal/release.json`: only the two hashes below changed.
- `MainShell.jsx` `02d3295d…be23d34` → `2d1e1efd2ba858497072fe7f0c0040440af0f4695f227ca49d147c5889318920`
- `SettingsPage.jsx` `073daadf…f6ac179` → `1c8e88b597c6a15f7239d1e6904899a465417f7c599eafe8a1d003b91a77db20`

## Deferred / audit mismatch
- **Android Back on a profile or a Verse preview is not animated.** Neither page has a `useDismissLayer`. Android Back reaches `NativePlatformBridge` and steps through history (`navigate(-1)`, the Verse-exit rules, or minimize on a cold deep link). Adding a dismiss layer would send Back through `returnFromProfile` or `returnFromPreview` instead, which changes where Back lands. I left it as it was, and the owner or coordinator should decide. Settings at its root (no section open) is the same: it has no layer, and Android Back steps history.
- **`VersePreviewPage.jsx` is unchanged.** It has no back button and no dismiss layer of its own. Its phone back button lives in MainShell's top bar, which is wired above.
- **Aesthetic Verse files are left for the coordinator.** These are `verses/**` and `verseNav.jsx`, and they are to be wired with `goBack` or `animateSwipeBack`.

## Verification
- `npx eslint` on the 4 source files and the new test passes clean.
- New test `rora-frontend/src/main/contracts/swipeBackButton.test.mjs` passes 5/5. It uses a fake page, document, rAF and clock, and covers:
  - the slide, the progress mapping and the double-press guard;
  - the bubbled `transitionend` and the timeout fallback;
  - the whole-screen return, and a page that stays (`element.animate` from -22%);
  - reduced motion, missing or hidden pages, and a page that detaches mid-slide;
  - the hook's `goBack`, enabled and disabled.

  As a mutation check, removing the guard or the `transitionend` filter each makes one test fail.
- `npm run test:account-state` (all of `src/main/contracts`) passes 423/423.
- `npm run test:mobile`:
  - First run: 698 tests, 693 passed, 1 failed, 4 skipped. The failure was `stageTransport.test.mjs`, "verse_room progressing upload succeeds; foreign account never resumes". That file imports none of the changed files, and it passed 3/3 on its own.
  - Rerun: 694 passed, 0 failed, 4 skipped.
- `assertLegalArtifactIntegrity({ root, verifySources: true })` does not throw. On Windows it has to be imported through `pathToFileURL`, because a bare `C:/…` path is rejected by the ESM loader.
- Not run: `phone:freeze-check` (fails by design on 2.2.18), `phone:freeze-record`, and any deploy.
- Not verified on a device. The A16 and iPhone checks are still owed:
  - a button tap and Android Back from a DM, from Settings (section and root), from a profile and from a Verse preview;
  - the list does not blink when a swipe lands.
