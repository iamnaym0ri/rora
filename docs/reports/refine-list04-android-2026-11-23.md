# REFINEMENT list 04 (the small leftovers), android, 23 Nov 2026

- **Request:** #2609 (coordinator, from the owner's list 04).
- **Branch:** `android/refine`, pushed [skip ci]. Base: `origin/main` 5d2bbcd16 (2.2.19w) + my 2.2.19w smoke receipt 3bfdbd1f5. Head **6c71f2b46**. No install: the A16 still runs 2.2.19w (`index-DUIC2ecr.js`).
- **Lane:** shared client parts named in the request, plus Android. No server, migration, env or legal-text change. Two bound files were edited and re-bound: `MainShell.jsx` and `FeedSection.jsx`. `checkBindingsAtRef HEAD` reports 355 files and 0 problems.

| Item | Commit | State |
|---|---|---|
| 1. Own account row shows its own inbox count | 9080b1445 | **Fixed** |
| 2. Idle readers | 7d7be2ae0 + 6c71f2b46 | **Fixed** (unread-count / unread-summary kept by design, see the table) |
| 3. Joined feed counts live | 8dc535c6d | **Fixed** (server confirming the topic rules and the 48 cap) |
| 4. Android: DM video kept on the device | 61eb6c13f | **Fixed** (see the item for what a restart reads) |
| 5. Two press bugs | 0230431c9 | **Fixed** (iOS part unit-tested only; no iPhone here) |

## 1. Own account row shows its own inbox count
- `platform/accountUnread.js:59` `sheetRowUnread(account, { ownInbox })`:
  - the current account shows `ownInbox` (no messages line);
  - other accounts keep `rowUnread`;
  - `accountRowLabel` speaks it and never says "+N" for the current row.
- `main/components/AccountSwitchSheet.jsx:165,258,261`: an `ownInboxUnread` prop. The current row uses the same `<Mail>` + `.main-account-switch-count` markup and the `badgeCount` 99+ cap, with `fresh` forced to 0. No badge at 0.
- `main/MainShell.jsx:2862` passes `inboxUnreadCount`, useMainInbox's count that already drives the inbox button. **No extra read.**
- The title's red dot still looks at other accounts only.
- **Tests:** the 2.2.19n wording "each other account" is updated in `accountSwitchShell.test.mjs`. Its stale N13/N14 markup regex, which already failed on main, is fixed. New tests in `accountSwitch2219n.test.mjs` and `accountSwitchShell.test.mjs`.

## 2. Idle readers
The rule: a reader may lose its timer only if an event, a resume or a navigation covers every change it would catch. The rules live in `main/messages/lib/idleReaders.js`.

**A16, 600 s idle, thread 2 open, its shared post (message 365) on screen.** Counted through CDP Network, every request to the API:
- Before: installed 2.2.19w, post at y 99–712.
- After: this branch, post at y 95–708.

| Reader | Before /10 min | After /10 min | What covers it |
|---|---|---|---|
| `calls/history` | 10 | **0** | Opening the conversation; the shared `calls.incoming` doorbell for this thread, which rings every Main call change to every member, the caller included (realtimeContract); a local call change (`historyRevision`); resume. An active card keeps 15 s. Look Into history (no doorbell) and a doorbell that is down keep 60 s. `useCallHistory.js:67,79` |
| `settings` | 7 (all 304) | **2** | Island start, resume, own save (`useMainSettings.js:218` invalidates the kept copy), every 5 min. Rings and the 90 s poll take the kept copy. `MainDmIsland.jsx:61,91,95` |
| `messages/threads` (list) | 11 (a pair at once) | 10 | Its own 60 s floor + the `messages.unread` doorbell. The open thread's floor read no longer adds a refresh while that floor covers it (`MessagesSection.jsx:1977,1982`). The after-run showed one more pair (428/429 s) from the DM island's 90 s poll racing an in-flight read; fixed in 6c71f2b46 (75 s freshness) after the run. |
| `messages/look-into` | 11 (a pair) | 9 | As the list (read with it). No pair. |
| `threads/:id` (open thread floor) | 9 | 9 | **Kept:** edits, deletes and read markers reach it only through doorbells; the floor is the backstop. |
| `inbox/v2/unread-count` | 10 | 10 | **Kept:** it counts the notification inbox (`{activity, messages, count}`); unread-summary counts DMs + Look Into (`{direct, lookInto, total, messageCount}`). Neither covers the other, and a read on another device rings neither. |
| `messages/unread-summary` | 7 | 6 | **Kept** (90 s timer, as above; 6 is timing). |
| `calls/active`, `calls/incoming`, `held-text` | 10 / 10 / 10 | 10 / 10 / 10 | Doorbell fallbacks (60 s while live), unchanged. |
| `shared-post` | 2 (304) | 1 (304) | Unchanged (5.25 min), timing. |
| `presence` / `usage` heartbeats (POST) | 10 / 10 | 10 / 10 | Left as they are; the server is checking their cost. |
| **GET + POST** | **117** | **97** | |
| CORS preflights (OPTIONS) | 40 | 28 | Conditional GETs send `If-None-Match`, so each one is preflighted. |
| **All requests** | **157** | **125** | |

**How the "after" ran without an install.** DevTools cannot intercept the app's own `https://localhost` assets, because Capacitor serves them before DevTools sees them. So:
1. I built this branch's web bundle with `--base https://l04.invalid/`, an origin DevTools *can* intercept (`--mode native-trial`, the release env).
2. A document-start script made the next load write the app's own `index.html` (its start screen) with those asset tags.
3. The origin, cookies, storage and Capacitor bridge stayed the app's own (`Capacitor.isNativePlatform()` true, platform android).

Nothing was installed. A force-stop and launch returned the phone to 2.2.19w; the end state was checked.
- Scripts and JSON: `docs/reports/refine-list04-android-evidence/` (`l04idle.mjs`, `l04after.mjs`, `idle-before-2219w.json`, `idle-after-branch.json`).
- The 6c71f2b46 follow-up was not re-measured on the device. It removes the one remaining list read at 429 s, unit-tested in 2e.

## 3. Joined feed counts: live, not polled
- `FeedSection.jsx:1486` marks every card with `data-count-verse-id`.
- `main/feed/postCounts.js:84,111,125` adds three helpers:
  - `visibleCountPosts`: the posts on screen, with their Verse;
  - `liveStatsVerseIds`: distinct Verses in screen order, **at most 8**;
  - `countReadDue`: a covered Verse's posts every **60 s**, everything else **30 s**.
- `useVisiblePostCounts.js:79` attaches those Verses through the **shared** `verseStatsHub` (`verses/useVerseLiveStats.js`). That is one subscription per Verse for every consumer, so each one hears the confirm (2.2.19u lesson).
  - It re-syncs on scroll, resize, list changes and every 30 s, and detaches Verses that leave the screen.
  - `covering(verseId)` decides each Verse's rate: confirmed, not refused, and the stream open.
- Events reach the cards in place: `applyLiveCounts` → postStatsLink, which FeedSection already applies.
- A reconnect or resume re-reads what is shown (the hub throttles that per Verse).
- Not measured on the A16: few live events reach these Verses in an idle window. Covered by unit tests: hub sharing and confirm, refusal, no stream, 8-Verse cap, and the 30/60 s cadence over 10 minutes.

## 4. Android: DM video kept on the device
- **Cause (A16, read-only):** the store *is* on for Android (it held 4 videos). The miss was in what gets stored.
  - Android's WebView buffers only **0.2–1 s** of a `preload="metadata"` stream (5–16 s videos). `mediaFullyLoaded` is therefore never true unless the video is played to the end.
  - 7 of the 10 videos in thread 2 were never kept, so a restart streamed them again.
  - The store key is stable: the media reference is a deterministic HMAC.
- **Fix:**
  - `ProtectedVideo` gets `keepWhenShown`, used by the DM videos (`MessageMediaSwap`, received and sent) and Look Into's (`MessagesSection`).
  - On Android only (`nativeMedia.js:381`), such a video is kept once it is on screen (IntersectionObserver) with its metadata (`keepVideoNow`, `:384`).
  - Videos are fetched one at a time (`keepShownVideo`, `:391`) through the same `storeVideoAfterFullLoad`: immutable, ≤ 20 MB, per account, 150 MB LRU.
  - iOS paths are unchanged: same events, same full-load rule. **`persistentMediaCache.js` is untouched.**
- **Sign-out and account removal on Android:** the store clears itself through the session boundary, as on iOS:
  - `logout`: `Auth.jsx:339`;
  - `account_missing`: account deleted;
  - `restricted`.
  - It is built for any native platform, with no iOS gate. A unit test drives logout and account_missing; no device sign-out was done (forbidden).
- **A16:**
  1. With this branch served, video 309 came on screen through real swipes. Two videos (9.4 MB, 11.6 MB) were kept 6–10 s later, one after the other.
  2. **Then a real restart** (installed 2.2.19w; its read-from-store path is unchanged) and a reopen of thread 2. The 5 kept videos, including the 2 kept by this change (308, 309), played from the store with **0 requests**.
  3. The 5 never brought on screen this time (300, 302–305) made one 206 each. They will be kept the first time they are shown. (`dm-video-restart.json`)
  - Cost: the first time a DM video is shown on Android, it is downloaded whole once (≤ 20 MB) instead of ~37 KB of metadata.

## 5. Two press bugs (owner items 10 and 11)
- **A long hold counts as a tap.** `utils/useDoubleTapAction.js:101,107`: a touch held over **500 ms** (`LONG_PRESS_MS`) is not a tap, as with one that moves. It is never half of a double tap, and the click after it is ignored.
  - Long-press menus are untouched: the hook handles no `contextmenu` and prevents no default on a hold.
  - The mouse path (`onClick` on the website) is unchanged.
- **Feed pictures lift and drag on iOS.** `main.css:6343`: `.main-packet-list img` gets `-webkit-user-drag: none` and `-webkit-touch-callout: none`, inside `@supports (-webkit-touch-callout: none)` (iOS WebKit only), as Profile's `.main-profile-content-panel img`. Rora's own long-press menus are JavaScript and are not affected.

## Tests
- `node --test` over these 11 files: **104 tests, 103 pass, 1 fail.**
  - Files: `refineList04Android`, `refineList03AndroidPart2`, `refine2219uPollsAndroid`, `accountSwitchShell`, `accountSwitch2219n`, `feed/postCounts`, `persistentMediaCache`, `mediaRefine03`, `doubleTapDblclick2219n`, `doubleTapLikeLayer2219n`, `joinedTileHold2219p`.
  - The fail is `accountSwitchShell` **N7** (the sheet's 40%/50% height), which already failed on main and is untouched here.
- At the same head, these 12 files also pass, **160 of 160**: `refineList03Android`, `sendCopies`, `conversationActions2219n`, `profilePostCounts`, `postCountsStore`, `countsFallback`, `c6MessagesPolish`, `list01DmScreen`, `refineList02Android`, `mainImageViewers`, `verseDetailSheet2219l`, `showcaseDoubleTap2219p`.
- `refineList04Android.test.mjs` has **19 tests, all passing**; every item has unit tests.
- `vite build` passes after each item. The mobile web bundle was built for the device run (no APK, no install).

## Unresolved, and for others
- **server:** item 3 depends on `verse.stats:<verseId>` access for Joined-feed viewers and the 48-topic cap. The client takes at most 8 Verses, plus what open Verses hold.
- **server (optional):** one read serving both inbox and messages badges would need a combined count; today they count different things.
- **imac:**
  - `ProtectedVideo.jsx` and `nativeMedia.js` (your list 03 lane) gained an Android-only path. iOS behaviour is unchanged.
  - Item 5's iOS drag fix needs an iPhone check: hold a Joined feed picture; nothing should lift.
- **Note (verses/ lane):** `verseStatsCoverage` asks "is any open Verse covered". With feed attachments, the Aesthetic count store may also see that as true while the feed is mounted. In practice the Main feed and a Verse screen are not mounted together. Not changed.
- **Phone:** A16 left on the Joined feed, top, nothing open, installed 2.2.19w (`index-DUIC2ecr.js`), stay-on USB kept, lock released.
