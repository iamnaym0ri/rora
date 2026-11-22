# Refinement list 03, android part (22 Nov 2026)

Request #2536 (`C:\Users\Joshua\rora-coordinator\refine\lists\03-android.md`). Branch `android/refine` from origin/main `ba76f6a74`.
Commits: `d82fb5b41` (A1–A4), `a19fad127` (A1 closed-menu gap), `1ff149ef5` (A4 own picture at once), plus this report.
A16 (account 28) runs: builds `index-Cc2w5cSK.js` (A2), `index-CH_g1j6f.js` (A1, A3, A4 cold starts), `index-j0qH0fXj.js` (A4 picture; installed and left on the Joined feed).

## A1. Typing line gap: fixed

**Causes, measured on the A16:**
1. **"An overly large gap":** under your own message, the closed actions menu (`<details>`) still reports a ~200 px popover box. That's content the WebView skips drawing (`checkVisibility() === false`). `placeUnderLastItem` counted it and put the line about 180 px down (wrap measured 211 px on 2.2.19t code).
2. **Also a large gap:** the 10 px was measured once, when the line opened, from boxes still moving. A row gliding or rising in measured lower than its place, so the gap grew by up to that row's height. It was never measured again when a row arrived above the line.
3. **"The space remained":** the line grew and shrank from `requestAnimationFrame` and followed `scrollHeight`. During a compositor glide, `scrollHeight` counts the translated rows, so the list scrolled past its true end and left a blank band.
4. **Lost "false":** the typing topic had no resync handler, so a "false" lost in a reconnect kept the line up until it expired.

**Fix:**
- **`TypingIndicator.jsx`:**
  - no space unless it shows (height 0, nothing inside);
  - shows and goes through `rowEntry.changeBottom`: laid out at once, the list held at its layout bottom, the screen glides on the compositor;
  - going: the words fade (140 ms), then the space closes;
  - the typer's message arriving in the same commit takes the line's place in one glide;
  - the gap is measured in layout (translations subtracted), skipping undrawn nodes;
  - re-measured when the item above changes (a new row) or resizes (`ResizeObserver`);
  - keyed by thread.
- **`roraRealtimeAdapter.js` + `useThreadTyping.js`:** a resync (reconnect, resume, dropped backlog) clears the typers.

**Device numbers (gap = from what shows of the item above to the line; 0 = no space):**

| Case | Shown | Hidden |
|---|---|---|
| 1 true then false | 10.00 px | 0 px (space under the last row back to its 18.58 px baseline) |
| 2 expiry, no false (1.5 s) | 9.99 px | 0 px |
| 3 burst of 8 pings | 9.99 px | 0 px after false |
| 4 reconnect (Wi-Fi + data off 8 s) | 10.00 px | 0 px after the resync |
| 4 resubscribe (thread away and back) | 10.00 px | 0 px |
| 5 background (HOME) and resume | 9.99 px | 0 px |
| 6 thread switch | 10.00 px | other thread 0 px |
| 7 own send, line stays up | 9.99–10.00 px under your new row (10 sends) | 0 px |

Across all A1 and A3 runs: 50 of 50 shown measurements were 10.00 or 9.99 px, and 32 of 32 hidden ones were 0 px.

A Wi-Fi-only drop (5 s) did not reconnect the socket (it stayed up on mobile data), so the line correctly stayed.

## A2. Received pictures stretched: fixed

**Cause:** `.main-chat-media` is a grid with an `auto` column. With list 02's pixel-width boxes (`width: 1200px`), the column grew to the picture's own pixel width. The picture's `max-width: 100%` then resolved against that 1200 px column, inside a 274 px row with `overflow: hidden`. The receiver saw a clipped, zoomed vertical strip, "elongated". The sender saw the local preview, which was sized right.

Measured on 2.2.19t: portrait box 1198.6×1598.1 px and landscape 1918.6 px wide, in a 274 px row.

**Fix:** `main.css`, `.main-chat-media { grid-template-columns: minmax(0, 100%) }`.

**Device, server fixtures (30 → 28):**

| Fixture | Box (px) | Box aspect | Picture aspect | Diff |
|---|---|---|---|---|
| portrait 3:4 | 272.6×363.5 | 0.7500 | 0.7500 | 0.0% |
| landscape 16:9 | 272.6×153.4 | 1.7778 | 1.7778 | 0.0% |
| square | 272.6×272.6 | 1.0000 | 1.0000 | 0.0% |
| EXIF-rotated photo | 272.6×363.5 | 0.7500 | 0.7500 (shown 1200×1600) | 0.0% |
| 10 s video | 274×487.2 | 0.5625 | 0.5625 | 0.0% |

`object-fit: contain`, and box = picture aspect, so nothing is cropped or stretched.

## A3. Message entry: fixed, 40/40

**Causes:**
1. **The typing line:** its main-thread height animation fought the compositor glide. When the typer's message arrived, the rows glided by (row height − line height), often ~0. The main-thread `scrollTop` steps then made the motion jerk or vanish. The `scrollHeight` over-scroll in A1 cause 3 made it jump at the end.
2. **Messages that came by a read never entered:** a message reaching the open conversation by a since or gap read (doorbell, poll, resync, the list summary arriving first) never entered and never ended its sender's typing line.

`motionPreference.js` is not the cause: no Verse reduce-motion flag and no system reduced motion on the A16.

**Fix:**
- **`rowEntry.js`:**
  - `bottomGap`/`pinToBottom` pin to the layout bottom (translations left out);
  - `glideScreen` is one compositor glide that carries what earlier glides have left;
  - several changes in one commit join it before the next frame;
  - `enterRow` and `changeBottom` both use it.
- **`MessagesSection.jsx`:** a since or gap read on a conversation on screen for over 1.5 s marks up to 3 new rows as entering and ends their sender's typing. An opening read (history) never enters.

**Device:**
- **After a reopen:** 10 own sends (line up) and 10 incoming. Half of the incoming replace the line; half arrive after it has gone.
- **After a resume:** 10 incoming and 10 own.
- **Result:** 40/40 played. Every bubble rise finished, 0 cancelled, and each was first drawn at opacity 0.
- **Glides:**
  - a new row +54 px;
  - the line showing +27 px, the line going −27 px;
  - the typer's message replacing the line +22.4 px (row − line), or −4.3 to −5.3 px for a short grouped row.

Incoming rows were set locally in the page's own state (the realtime insert path: `markEntering` + typing end), never sent, and removed after.

The own sends were real (28 → 30, `l03 …`). All 22 were unsent for everyone after the check: 22/22 OK, 0 left on a fresh read.

## A4. Caching run: fixed

- **DM history across restarts:**
  - New `main/messages/lib/persistedConversations.js` keeps in IndexedDB, per account: the newest 50 rows of the 30 most recent Main and Look Into conversations, plus the conversation list.
  - Only server rows; written 600 ms after a change; flushed when the app goes to the background.
  - Cleared on logout, `account_missing` and `restricted`.
  - `conversationMemory` saves through it and is hydrated at every session start, out of sync. A restored conversation opens at once, then its gap read (newest page, authoritative) merges edits, deletes, unsends and removals.
  - A restored Look Into conversation rereads its full page (`restoring`), not only what is newer.
- **Cold start, DM (A16):**
  - **List:** shown 713 ms after the Messages tap, 0 list reads answered.
  - **Rows:** thread 2's 41 rows were in the DOM at 1884 ms, 0 thread reads answered.
  - **Gap read:** the one thread read (`limit=40`) answered at 3182 ms.
  - **Opening:** rows on screen 237 ms after the click.
- **Joined feed at cold start:**
  - `main/sections/feedFirstPage.js` keeps the first page in `resourceCache` per account; FeedSection renders it in its first frame. The quiet read replaces it whole, and its answer is kept for next time.
  - Verse metadata comes from the cache too. A block or a refused feed forgets the page.
  - **A16, am start → first card, 4 cold starts:** 3.92 / 3.99 / 4.13 / 4.50 s, 30 cached cards each time.
  - In the two runs where both were timed, the feed read answered 1.60–1.74 s after the first card.
- **Freshness:**
  - **Other people's profiles:** they now always revalidate on open (If-None-Match; a 304 is cheap); before, only after 5 minutes. Unit test covers it: the tag is sent on open, and a new tag brings the new picture.
  - **Own picture, banner or background changes:** `ownIdentityFreshness.applyOwnIdentityChange` rewrites the old URL to the new one in every `resourceCache` entry (ETag kept), in `conversationMemory` (re-saved to disk), and in the mounted feed and own-profile state. Called from the profile save and from the publish watcher. Own name changes invalidate own profile keys.
  - **The dock** draws the signed-in user's picture through `swapOwnUrl`, because `/me` can keep the old one (see Unresolved).
  - **Device, change 1 (test picture, build 2):** the header showed it 10.96 s after Save (the server's check). The hub entry was rewritten. The own profile entry's posts kept the old `authorPfp` (fixed in `1ff149ef5`), and the dock kept the old picture because of `/me`.
  - **Device, change 2 (restore, build 3, original bytes):** dock and header showed the new picture at 5.59 s after Save, the publish moment. Cache entries holding the replaced URL went 2 → 0 in the same step. Account 28's picture is the original again.
  - Another viewer: unit test only (no second client signed in as 30).
- **MainShell Verse search tiles:** `main/verses/SearchVerseTile.jsx` draws the preview through `useProtectedMedia`; on load failure it falls back to the URL. Unit test only; not measured on device.

## Tests
- `node --test src/main/contracts/refineList03Android.test.mjs`: 17/17.
- **15 covering suites** (list 02 android, list 01 DM, conversation return, Look Into return, list position, profile background loader, feed seed, inbox rows and actions, post admission, phone shell menu, post counts, shell lock, showcase double tap, account switch shell): 166/168.
  - The 2 failures (N7, N13/N14) are known on main and unrelated.
  - Six list-01/02 assertions that pinned old code were updated (entry pin, typing JSX and placement, Look Into `restored` field, profile revalidation, typing adapter signature, dock source).
- **Builds:** `build-android.ps1` (vite mobile build + Gradle) ×3, all OK. Bindings: `checkBindingsAtRef HEAD` 355 files, 0 problems (MainShell.jsx and FeedSection.jsx re-recorded).

## Unresolved
1. **Fixtures:** the 5 fixtures from 30 (ids 429–433) are still in thread 2. Deleting a message is sender-only (`mutateOwnedMessage`), and the app has no receiver-side delete. **Server:** please unsend them as 30.
2. **Server bug:** `/me` returns `req.session.user`. After a held picture is published by the media worker, the session copy keeps the old `pfp`. Measured: `/me` answered the old picture with the profile read already new, cache-busted and `no-store`. After a relaunch the dock showed the old picture again. The client swap only covers the session it happened in. Needs the session user refreshed on publish, or `/me` reading the live profile.
3. **Device storage, a coordinator call:** DM bodies are now kept in the app's IndexedDB, in its sandbox. They're cleared on logout, removal and restriction. Whether the privacy text should mention on-device caching is for the coordinator to decide; I changed no legal text.
4. **Not measured on device:** the second viewer for a picture change (unit-tested), the search tiles through the loader (unit-tested), and Look Into cold restore (code path plus unit test).
