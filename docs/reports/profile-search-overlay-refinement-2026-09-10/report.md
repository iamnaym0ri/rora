# Profile shortcuts, group creation, and recent-search refinement

Date: 2026-09-10

## Status

Implementation and local verification are complete. All requested changes in this UI pass are fixed. Push and deployment remain with the owner; no production account, group, database, or service configuration was changed by this work.

## Fixed

### Profile stats and empty states

- Another user's phone profile now labels the shared-friends stat **Mutuals**.
- Tapping Mutuals opens the existing mutual-friends sheet directly. Tapping Friends on one's own profile opens the existing friends list. The stat retains the same visual treatment, without added arrows, hover decoration, or tap highlighting; keyboard activation and visible keyboard focus remain available.
- Tablet stat activation opens the existing drawer. Desktop activation expands the existing friends rail.
- The existing visibility guard remains in place: private/limited profiles and unauthenticated viewers do not gain access to a friend list through the new shortcut. The list still uses the existing server-projected friends/mutual-friends data.
- The phone Verse-library empty state no longer halves its viewport height. Empty Verse content, empty Saved content, and private Saved content share the full stream geometry and centered message treatment.

Primary implementation: `rora-frontend/src/main/sections/ProfileSection.jsx`, `rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx`, and `rora-frontend/src/main/main.css`.

### Shared mobile sheets and Create Group

- Shared mobile sheet dismissal now accepts a drag over 72px, or a deliberate flick over 24px at more than 0.5px/ms. Previously the thresholds were 92px, or 28px at 0.58px/ms.
- Tiny movements, reverse-direction gestures, cancelled touches, and scrolling in the content body do not dismiss these sheets. Drag capture remains on the header/handle.
- Phone Create Group now uses the same portaled bottom-sheet primitive as the other Main overlays. It starts at `min(56dvh, 470px)` and expands toward the available viewport when the handle/header is swiped upward.
- Focusing a text field also expands the sheet. Opening it does not immediately focus the input or summon the phone keyboard.
- The form has one internal scrolling region; Cancel and Create Group stay together in the footer. Existing keyboard/safe-area insets keep the footer accessible.
- The form and height persist during the closing animation. Reopening starts a clean draft at the initial height.
- While a create request is pending, the close button, scrim, and downward dismissal cannot close the sheet. Success still closes it and opens the created thread through the existing callback. The multipart request shape, member selection, picture upload, description, and validation remain unchanged.
- Desktop and tablet retain the existing Create Group modal.

Primary implementation: `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`, `rora-frontend/src/main/messages/components/GroupCreateModal.jsx`, `rora-frontend/src/main/messages/MessagesSection.jsx`, and `rora-frontend/src/main/main.css`.

### Recent searches on all layouts

- The phone top sheet now sizes from the history content instead of using estimated one/two/three-entry result caps. One to three rows fit completely; additional entries scroll inside the history list.
- The list cap is three 50px rows plus two 7px gaps. Live search results retain their existing separate three-option viewport behavior.
- Swiping left on a phone history row reveals Delete with a sliding transition. Vertical gestures remain native list scrolling, and a completed horizontal swipe does not accidentally replay the search. Swiping right or tapping an exposed row closes its delete action. Keyboard users can reveal deletion with Left Arrow or remove an entry with Delete.
- Clear All removes the current account's saved search history across both search modes. Individual deletion removes only the selected query/mode pair. Other accounts' storage is preserved.
- Desktop and tablet show the same recent-history component beneath an empty focused/clicked search field, with directly accessible delete controls and Clear All. Escape from the input or clicking outside closes the search UI.
- Replaying a recent query reuses the current users/Verses search path. Submitting a search or opening a user search result records the query on wider layouts as well as phone.
- History remains browser-local and scoped to the signed-in user using the existing `rora.main.recent-searches.v1:<userId>` key. The storage bound is now 20 entries total, distinct from the three visible rows. Matching query/mode pairs are deduplicated case-insensitively and most-recent-first. Guest searches are not recorded. Denied browser storage continues to fall back to in-memory behavior.
- This adds no database table, server history endpoint, cross-device synchronization, or request logging.

Primary implementation: `rora-frontend/src/main/MainShell.jsx`, `rora-frontend/src/main/components/RecentSearches.jsx`, and `rora-frontend/src/main/main.css`.

## Verification

**30 targeted Playwright checks passed.** API responses were mocked; no live group or profile data was mutated.

Profile/group suite: **18 passed**, covering direct own/mutual stat access, keyboard activation, existing overflow-menu access, matched empty-state geometry, swipe safeguards, group-sheet expansion/dismissal/reopening, keyboard-inset footer positioning, busy-state dismissal prevention, multipart submission and resulting thread navigation, plus existing tablet/desktop group-modal behavior.

```sh
cd rora-frontend
npx playwright test tests/visual/mobile-messages-phase3.spec.ts tests/visual/profile-preview-mutual-friends.spec.ts tests/visual/mobile-profile-phase5.spec.ts --workers=1 --grep 'create group|group details and its actions|same height|mutuals stat|lighter swipe|friends stat|Friends stat|friends sheet opens|renders the projected mutual-friends list'
```

Search suite: **12 passed**, covering phone/tablet/desktop one-to-three-row geometry, longer-list internal scrolling, deletion persistence after reload, separate account storage, clear-all behavior, replay/deduplication, new desktop submissions, the 20-entry bound, and Verse-mode history. A Chromium CDP touch test verified actual native vertical scrolling followed by a horizontal swipe that reveals deletion without running a search.

```sh
cd rora-frontend
npx playwright test tests/visual/recent-searches.spec.ts tests/visual/mobile-feed-ui-refinement.spec.ts --workers=1 --grep 'recent|search is full width|history'
```

Phone widths included 360px, 390px, and 430px; wider-layout checks included 1024px and 1440px. Group-sheet and recent-history screenshots were also inspected. Physical-device Safari behavior was not tested; keyboard coverage uses the app's existing inset variable in browser tests.

**Full frontend production build passed**, including the Command Panel prebuild checks and the postbuild private-data-plane bundle assertion: 66 text assets, zero forbidden findings.

```sh
npm --prefix rora-frontend run build
```

`git diff --check` and the legal artifact integrity assertion also passed. None of the edited sources is bound by the 245-entry legal source manifest, so no manifest hashes, policy text, dates, or activation settings were changed. Existing Vite chunk-size/import warnings remain non-fatal.

## Partial, deferred, and unrelated work

- No requested UI item is left partially implemented or deferred.
- Live push/deployment and physical-device checks are not claimed as completed.
- Existing unrelated planning documents, reports, and untracked asset folders were excluded from this implementation commit.
