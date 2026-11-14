# Release 2.2.18: the laptop's client lane (Aesthetic Verse and the shared back slide)

**Date:** 13 November 2026.

**Branch:** `laptop/2218-client` (from `origin/main` `5f237279`, 2.2.17a).

**Source:** the owner's list of 23 items (`rora-coordinator\sweep\owner-list-2218.md`). It was researched against the code before any fix; every UI item follows a named reference pattern.

**Split:**
- **Laptop (this report):** the Aesthetic Verse items and the shared back slide (item 13).
- **iMac (`imac/2218-client`):** the Rora Main items 3, 4, 5, 6, 7, 8, 10, 21, 22 and 23, plus the shared image viewer's swipe-down (item 9), which serves every recipe.
- **Server (last):** the backend items and the release (`brief-server-2218.md`).

## Item status

| # | Owner's item | Status | What changed |
|---|---|---|---|
| 1 | Edit board cover: "invalid request body" | Fixed (client); server makes the field optional for old builds | The route validates the multipart body, which never held `verseType`, so **every** board edit failed. Both the phone and desktop editors now send it in the body. |
| 2 | Tracker: tab island overflows; core too sensitive | Island fixed; sensitivity is the server's | The tab row scrolls sideways inside the island (scroll snap, hidden scrollbar), and a chosen tab is brought into view. The core flips because no hysteresis exists; the server's brief gives the fix. |
| 11 | Gap between display name and username | Fixed | 6px on the profile; 3px in post focus, profile post cards, comments, people rows and search rows. |
| 12 | Verify every setting; header squashed in Settings | Fixed | The tabs keep their height and the settings scroll in their own invisible container. The phone shows only settings that work there; Default sort and Reduce motion now work on the phone; settings are re-read after a save. |
| 13 | Back from a chat is rough; slide everywhere swipe-back exists | Fixed | `animateSwipeBack` plays a finished swipe for back buttons and Android Back: Main DM thread, Settings, profiles, Verse preview. In the Aesthetic Verse: Tracker, Boards, Settings, Activity, profiles and lists, and chats. |
| 14 | Bio input hidden by the keyboard; same for other fields | Fixed | Settings (the profile editor) and the Composer end at the keyboard (`--mobile-keyboard-inset`, as the chat does) and keep the focused field in view. Sheets and chat already did. |
| 15 | Profile editing stuck on "Checking"; round picture; refine | Client fixed; server root cause briefed | A watcher follows each new picture until it is decided, even after the editor closes, and restores "Checking" after an app restart. New "In review" state; a refusal is said in place, or in the island. The editor is shaped like the profile: banner, with a round picture over its edge. **Root cause is server-side:** the settings copy overrides the released picture on read. |
| 16 | Edit button on the name's baseline; swipe back in the profile | Fixed | The Edit label sits on the display name's baseline (measured on the A16). The profile's post view is on the native back stack, with a follow-the-finger swipe instead of a browser-history entry. |
| 17 | Follow doesn't raise the bell; vibrate, island and deep link; message count on the tab | Client fixed; server doorbells and counts briefed | The bell and the Messages badge update while you are in the Verse. A new DM or notification taps the phone once (`@capacitor/haptics`) and shows Main's island, which opens what it is about. DM rows left the Activity list (they read "liked your post"). |
| 18 | DM sides like iMessage; swipe back out of a chat | Fixed | Yours on the right in the light bubble, with no name or avatar of your own; theirs on the left with their avatar. An open chat is on the back stack (Android Back and the edge swipe close it). |
| 19 | Followers / following page, as on Instagram | Fixed (client); remove-follower and `followsYou` briefed | Tabs with counts, search, Follow / Following / Requested, "Follows you", and Remove on your own followers. Profiles and lists open as a page stack, so Back returns to the list. |
| 20 | Active / idle / offline; Look Into stays as it is | Client fixed; server presence briefed | A persona heartbeat while in the Verse, or reading it through Look Into. An open chat refreshes presence. Look Into shows the other persona's activity. **No origin marker** (owner: the receiver can't tell the difference). |

## Other recipes (owner: "check the other verse recipes")
- **Recipes on phones:** only Reader, Showcase Wall and Channel Hub run there.
- **Swipe-down on images (item 9):** the one real shared problem. It lives in the shared image viewer, so the iMac's fix covers every recipe.
- **Reader and Channel Hub profile pictures:** they have no "Checking" state, but they do go through media admission (`admitResourceMedia`). That's a display difference, not a gap, so I left it.
- **DM sides, back stack, keyboard, squashed headers:** fine in all three.
- **Bells:** Reader and Showcase have none by design.

## Found and fixed around the items
- A Verse DM's activity row read "X liked your post" (now "sent you a message"), and DMs inflated the bell (now Messages has its own badge; the server excludes them from the bell count).
- `settleTranslate` ended early on transitions bubbling up from inside the page (helper fix).
- The DM list's entrance blinked as a swipe landed (helper fix).
- The shared swipe ignored a page that is itself a dialog: `overlayOpen(page)`.

## Tests
- `src/platform/aestheticLane2218.test.mjs`: 15/15.
- `src/main/contracts/swipeBackButton.test.mjs`: 5/5.
- On the combined branch: `npm run test:mobile` 713 tests, 709 pass, 0 fail, 4 skipped; `npm run test:account-state` 423/423. One 2.2.17 pin followed the tracker-intent code into `openActivityTarget`.
- Lint is clean on every changed file. Legal integrity holds; `AestheticPhoneSettings.jsx` was re-recorded (`d841f6e4` → `6717039a`).
- The helper's merge re-recorded `MainShell.jsx` (`02d3295d` → `2d1e1efd`) and `SettingsPage.jsx` (`073daadf` → `1c8e88b5`).

## On the A16 (dev builds of this branch against the live 2.2.17a API; in-place installs, no data changed)
- **dev1:**
  - the Settings tabs stay 41px tall with their own scroller;
  - the bio field stays above the keyboard (`--mobile-keyboard-inset` 358px);
  - DM bubbles: yours at x 283–370, theirs at 66–160 with their avatar;
  - Android Back and the left-edge swipe close an open chat;
  - the tracker tabs scroll inside the island (scrollWidth 412 in 351);
  - the name gap is 6px.
- **dev2:** the followers page opens from "following" with the @username title. Row → profile → Back → list → Back → own profile.
  - A deeper stack (list → profile → that profile's followers) unwinds with three edge swipes.
- **dev2 crash found and fixed in dev3:** opening Settings threw "Cannot access 'A' before initialization" and unmounted the app.
  - The editor's upload callback listed `startWatch` in its dependencies before it was declared.
  - I scanned every file this lane changed for the same pattern; the other hits were props, or code in other components.
- **dev3:**
  - the editor shows the round 92×92 picture over the banner;
  - it restored **"In review"** for this account's picture and banner from the server's pending view. They are held for a person, which is the "stuck" the owner saw; the server is asked why (the owner's 8 Nov rule);
  - Android Back closes someone's post view, then the profile, then the list, with no inert left.
- **dev4:**
  - the edge swipe closes someone's post view (over a carousel at its first picture) and leaves their profile and the list;
  - the Main DM's back button closes the chat to the list.
- **Not checkable here without another account acting** (agents never follow or message): the island, the haptic tap and the Messages badge rising. They are pinned by tests and left for the owner's walk.

## After the iMac's push (`imac/2218-client` = `a8f2b84c`)
**Merge:** the iMac had already merged this branch (`49178d0b`), so this branch fast-forwarded to `a8f2b84c`. **This branch is now the one client head for the server:** both lanes are in it.

**Delta review of the iMac's code:** items 3–10, 21–23 and the shared viewer's swipe-down. I found nothing blocking.
- **Like store (item 21):** one request in flight; a change of mind sends only what is needed; it rolls back to the server's last answer; a lost answer is checked before anything is resent; a departed view's answer is never applied.
- **Swipe-down (item 9):** a pinch, a cancel or a short pull all spring back. Its markers are cleared after every gesture.
- **Default switch (item 10):** off is a `DELETE`. The action sheet already honours `closeOnSelect: false`.
- **Imports and wiring checked:** `useLocation`, `X`, `closeOnSelect`.
- **Legal:** the iMac's re-recorded bindings hold.

**What the iMac left for this lane's files, now done:**

| What | Change |
|---|---|
| Item 7, the app's Discord import | `platform/mobileOAuth.js`: `startMobileOAuth` takes a 4th `options`. Settings' Discord "Import profile" sends `profileImport: true` with `POST /rora/main/mobile-trial/attempt` (Discord link only). Today's server ignores it (`handoffStore.create` reads named fields only), so the plain link is made as before; the server half is in its brief. |
| A shared post deleted after it was shared | `SharedFeedPost.jsx`: a `404 post_unavailable` now says "This post is no longer available." with no Try again (it could never succeed). Other failures keep Try again. |
| Item 5, the warm-Enter feed glimpse | The post a Verse is entered on (Enter from Main's feed or Saved, or a DM's shared post) shows at once (`data-direction="arrive"`, no rise). The 320 ms rise from transparent let the feed show through. Later posts still rise. `AestheticPhonePostFocus.jsx` re-recorded (`f1dc4bf5` → `9a090d5e`). |
| Dead CSS | The Aesthetic spinner's old Reduce Motion "slower spin" rule, made dead by the iMac's block, is removed. |
| `tests/versePostCounts.test.mjs` (5 failures since 2.2.17, on main too) | These were old pins of the pre-2.2.17 like handling; no npm script or CI runs that folder. Two now follow 2.2.17's one-state-per-post rules (a newer read fills a write's missing total; a write's total outlives a remount), and the phone Post Focus left the source-harness list (its like is the shared store's, pinned in `src/platform/postCountsStore.test.mjs`). 33/33. |

**Tests on the combined head:**
- `npm run test:mobile`: 716 tests, 712 pass, 0 fail, 4 skipped (Windows).
- `npm run test:account-state`: 434/434.
- `npm run test:mobile-oauth`: 16/16.
- The iMac's engagement and viewer tests (`verseEngagement*`, `postImageGestures`): 55/55.
- `aestheticLane2218.test.mjs`: 18/18.
- Lint clean on the changed files; legal integrity holds.

**On the A16 (dev5, the combined head, in place, against the live 2.2.17a API):**
- **Item 9:**
  - a swipe down on the joined feed's full-screen picture closes it, with no pull markers left;
  - a short slow pull springs back and the viewer stays open;
  - Back closes it.
- **Items 5, 6 and 7:**
  - the Saved strip shows its counts and Enter;
  - Share, ⋮ and the selected Saved tab are glass (no darkening);
  - the timeline rows have side padding.
- **Item 5 Enter, recorded and checked frame by frame (15 fps):** profile → a black "Loading…" post layer → the post. No feed frame appears. The post layer reports `data-direction="arrive"`, no animation, opacity 1.
  - Back from the post lands on the Verse's feed: the owner's 6 Nov rule is that Back never leaves a Verse.
  - Exit Verse returns to the profile with Saved selected.
- **Item 10:** the Overview sheet shows "Default Verse" with the pink inset switch, on. It was viewed only, never tapped.
- **The phone was left as found:** on Main Messages, lock released. Nothing was sent, liked, saved or followed.
