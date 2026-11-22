# REFINEMENT list 02, android part: DMs, Look Into, the Verse hub, the profile (22 Nov 2026)

Branch `android/refine`, from `origin/main` 1c6bdde4f (release 2.2.19q). The head is in the handoff.
Request: `C:\Users\Joshua\rora-coordinator\refine\lists\02-android.md` (relay #2464).
Evidence folder: `C:\rw\refine\docs\reports\refine-list02-android-evidence\`.

## Summary

| # | Item | State |
|---|------|-------|
| A1 | Posts in chat cached | Fixed. A16: reopen with the posts cached gives 0 post reads. |
| A2 | Images and videos in chat | Fixed (client part). A16: reopen gives 0 media requests, and the boxes are final on the first visible frame. Device caching past the app's own memory needs the server's headers (see Unresolved). |
| A3 | Typing indicator | Fixed. A16: gap 10.0 px, avatar 16×16 px, no border. |
| A4 | Message entry | Fixed. The glide runs on the compositor; A16: 0 remounts and 0 re-animations on confirm. The step size depends on the row's height (see A4). |
| A5 | A reply to a post shows the post | Fixed. A16: 0.500 width and height. |
| A6 | Look Into cache | Fixed. A16: reopen gives 0 reads. |
| A7 | Hub and profile cache | Fixed for the hub and profile data. A16: reopen within 5 min gives 0 reads of that data; the cold start's first frame shows the cached hub. Reads by other parts of those screens remain (see Unresolved). |
| A8 | List 01 carry-overs (a)–(d) | Fixed. (a) 1 read; (b) 216.1 px on the first frame; (c) never dimmed; (d) one source of text. |

All numbers are from the A16 (account 28) in account 30's DM (thread 2), unless a build is named.
- Builds (test builds, `-SkipFreezeCheck`, in-place installs): 1 `index-xcVMMzUw.js`, 2 `index-CZeTzvaW.js`, 3 `index-DKeaUXzo.js`, 4 `index-BKsa_0wE.js`, 5 `index-DImsML2c.js`, 6 (final, on the A16) `index-idVF7DSE.js`.
- Test writes (A4, A5, A8): I sent "." messages, one "." reply to a shared post and two picker GIFs to account 30. Each was deleted ("Unsend for everyone", then "Confirm delete") right after its measurement.
- A3 sent nothing. The typer was set in the app's own typing state, on the phone only.

## A1. Posts in chat cached

New `main/messages/lib/sharedPostCache.js`:
- One entry per account and post id, kept for the app session. It holds the packet, the access and the availability (available, hidden, gone, error).
- A post is revalidated at most once per 5 minutes while it is on screen, or after a gap read of its conversation (`markSharedPostsGap()`, called from `loadThread` when `gap` is set).
- A revalidation keeps the card on screen. A post deleted or held since then says so.
- The chat card (`SharedFeedPost`) and a reply's quote of it (`sharedPostAvailability`) share one read.
- A session reset clears everything.

A16, build 1. Thread 2 has 8 shared posts: 2 cards, 5 "no longer available", and 1 never on screen.
- Reopened: shared-post reads **0**, thread reads 0, media 0.
- The first frame with the posts showed both cards and the 5 "gone" states at once.
- After the app came back from the background, the gap read revalidated the 2 posts (2 reads). This is designed.

## A2. Images and videos in chat

Seen media is kept and reused:
- `platform/useProtectedMedia.js` and `platform/nativeMedia.js`: bytes still held for a URL (in use, or within the loader's 60 s grace) show on the first frame. Before, every remount had a blank frame while its request joined the held bytes.
- Native image fetches now use `cache: 'default'` instead of `no-store`, so the server's headers decide.
  - Today the server sends `private, no-store`, so nothing more is cached yet.
  - Once the server sends cacheable headers (its part of this list), seen media comes from the device cache.

Boxes are sized before the bytes arrive:
- New `main/messages/lib/mediaSizes.js`: a box takes the message's own width and height (GIFs carry them), or the size it had when last seen this session.
- `normalizeAttachmentRows` keeps `width` and `height`.
- `MessageMediaSwap` and the attachment button draw the box at that size in pixels, capped by the existing CSS max-widths.
- Build 3 changed the sizes from percentages to pixels. On our own rows the media grid shrink-wraps its content, so a percentage resolved against nothing (A8b).

A16, build 1, thread 2 (16 picture and video boxes):
- Reopened after 66 s: media requests to the API **0**.
- First visible frame: all 16 boxes already at their final heights, and no blank image in any frame.

## A3. Typing indicator

`TypingIndicator.jsx`, `main.css`:
- The line is now the list's last element, centred, with no border. It is no longer an overlay over the last message.
- It shows the typer's round 16 px avatar from the thread's participants (a one-to-one thread uses the counterpart's), or the black default avatar.
- It grows in and out, and a list held at its bottom follows it.
- It sits exactly 10 px under what shows of the last item (`placeUnderLastItem`), whatever that item's own padding or margin.
  - A call card has a 16 px bottom margin: build 1 measured 26 px there. Build 2 measured 10.0.

A16, build 2, last item a call card:
- Gap from its last text to the line: **10.0 px** (8.3 px from that text's line box).
- Avatar **16×16 px**, round.
- Border 0 / none, no outline, no shadow. Text line height 16 px.
- Screenshot kept locally (it shows the typer's name).

## A4. Message entry

`main/messages/lib/rowEntry.js` (`enterRow`), `MessagesSection.jsx` (`enterRowRef`), `main.css`:
- A row enters once per row key (`enteredRowsRef`). The server's copy takes over the same row and never enters again.
- The list makes room over 220 ms, ease-out (sine). The bubble fades and rises 7 px over the same time.
- Reduced motion: the row only fades in.

Each build answered a measurement:
1. **Builds 1–2: height grown from requestAnimationFrame.** Right after a send the A16's main thread runs long frames: 16 frames over 20 ms in 0.5 s, up to 156 ms. The list moved 12–16 px a painted frame (92.6 px row), and once 0 → 339 px in one frame.
2. **Builds 3–4: the room is made on the compositor (FLIP).** The row is laid out at once. A list held at its bottom takes its new bottom in the same commit. Then the rows on screen slide up from +height with a Web Animations `translate`.
   - Grouped one-line send (22.4 px): first visible step 8.3 px, every later sampled step ≤ 6.1 px.
   - Build 4 holds the animations at their first frame until that frame is drawn (a ~40 ms long task had made the first step 8.3 px).
3. **Build 5: the list's own re-pins stand down while a row glides** (`gliding()`; `useMessageScroll`).
   - A translated box counts in the scroll height. The pending jump-to-bottom's `scrollend` had re-pinned into it: +172 px for a 92.6 px row, so the first frame moved 78.4 px.
   - At the end of the glide the list is held at its bottom once more, unless the reader took it.
4. **Build 6: `replace` composite.** Chrome keeps additive Web Animations on the main thread; replace lets the compositor run the glide. A row still gliding from an earlier entry carries its remaining offset into the next one.

A16 numbers (one "." send each, list held at its bottom):

| Build | Row | First drawn frame | Largest step of the last item above | Bubble animations | Remounts | Re-animations or moves on confirm |
|---|---|---|---|---|---|---|
| 2 | 92.6 px | moved | 16.4 px | 1 | 0 | 0 (confirm 2.10 s) |
| 3 | 22.4 px (grouped) | 8.3 px | 8.3 px, then ≤ 6.1 | 1 | 0 | 0 (confirm 1.93 s) |
| 4 | 92.6 px | 78.4 px (re-pin, fixed in 5) | 78.4 px | 1 | 0 | 0 (confirm 2.46 s) |
| 6 | 92.6 px | 0.1 px | about 10.7 px per 16.7 ms frame (sampled 36.6 px over a 57 ms long frame) | 1 | 0 | 0 (confirm 2.36 s) |

Build 6 in detail (main-thread samples, ms:px):
- The glide ran from 735 to 958 ms (about 223 ms).
- Steps: 22:14.0, 57:36.6, 67:31.7, 11:3.0, 22:4.4, 22:2.3, 22:0.5.
- 7 long frames in the window. The scroll ended exactly at the bottom (0 px), and the jump button never showed.
- The new row is held below the bottom edge until the first drawn frame, about 150 ms after the tap on the A16, then glides in.

How to read these numbers:
- Main-thread samples cannot see compositor frames, so a long main-thread frame shows as one large sampled step. Scaled to the 16.7 ms display frame, build 6's steps are at most about 10.7 px.
- That matches the curve: at 60 fps, a 220 ms sine ease-out moves the list by the row's height × 0.119 in its first frame. That is 11.0 px for this 92.6 px row with a name line, 5.4 px for a 46 px row and 2.7 px for a grouped 22.4 px row.
- 6 px or less on every row would need tall rows to glide for longer than about 220 ms.

## A5. A reply to a post shows the post

New `SharedReplyPost.jsx`:
- Inside a reply message, the quote shows the very card the chat shows for that post (`SharedPostCard`). It is laid out at the card's own width, `min(row, 420)` and at least 220, and drawn at half size (`zoom: .5`).
- It is static: `inert`, `pointer-events: none`, videos paused whenever they start, no carousel swipe. A tap is a tap on the quote, as before.
- Until the cached read says the post is still there, and when it is gone or hidden, the quote's words show (`SharedReplyPreview`).
- The quote's own span and strong rules no longer reach into the card (`:not(:where(.main-chat-reply-post *))`).
- The composer's reply box is unchanged (list 01).

A16, build 1:
- Width ratio **0.500** (137 / 274 px), height ratio 0.500 (272.9 / 545.8 px).
- Screenshot (cropped to the card): `C:\rw\refine\docs\reports\refine-list02-android-evidence\a5-reply-card-half.png`.
- `inert` failed on build 1: React 19 treats `inert=""` as false. pointer-events already blocked taps; build 2 uses boolean `inert`.

## A6. Look Into messages cached

- `conversationMemory.js` keeps Look Into conversations: `lookIntoConversation`, `rememberLookInto` and `forgetLookInto`. They follow the same epoch and gap rules as Main conversations.
- `openLookIntoThread` shows a kept conversation at once:
  - in sync: no read; the read credit goes only if the row has unread;
  - after a gap: one read of what is newer (since), or a full silent read for native ones.
- The subscription's own "subscribed" resync reads nothing for a conversation opened from memory.
- A 401, 403 or 404 forgets it.
- Its permissions come from the current list row, not from the kept copy.
- Work-discussion surfaces keep their own controller.

A16, build 1: Look Into conversation reopened. `look-into/thread` reads **0**, read-mark 0.

## A7. The Verse hub and the Main profile

New `platform/resourceCache.js`:
- Keyed per account and persisted in localStorage, so it survives app restarts.
- `peek`/`data` to render at once. `due` means checked more than 5 minutes ago, or invalidated.
- `cachedGet` sends `If-None-Match` and passes a 304 back. `revalidate`, `put`, `update`, `invalidate(prefix)`.
- Cleared for an account on `logout`, `account_missing` and `restricted` resets. A launch's `session_start` keeps it.
- Bounded at 120 entries or about 2 MB.

Where it is used:
- **Hub** (`VersesSection.jsx`): hub, card metadata (the heroes), likes, the owned list and the outreach capability.
  - The first render uses the cache. Reads happen only when due.
  - Own favourites and likes are written at once.
  - A hub change rung anywhere (`VERSE_HUB_CHANGED`) makes it due, even while the hub is closed.
  - `MainShell.jsx`'s verse-search metadata uses the same entry.
- **Profile** (`ProfileSection.jsx`): the username lookup, the profile (own and others'), the viewer's friends and the metadata. Shown at once and read again when due. What the profile on screen comes to show is written back. A 403 or 404 removes it.

A16:
- **Cold start (build 2):** the hub's first frame, 767 ms after the tap, showed **8 Verse cards from the cache**, with no loading state. The revalidating hub read answered at 2658 ms.
- **Hub reopened within 5 min (build 2):** hub, metadata, likes, owned, outreach and hero media reads **0**. Remaining: `verses/engagement` (the engagement store's live stats) and the global incoming-call poll.
- **Own profile reopened within 5 min (build 1):** resolve, profile, friends, metadata and media reads **0**. Remaining reads come from other parts of the screen (see Unresolved).

## A8. Carried from list 01

- **(a)** `gapReadOpenConversation(threadId, { resync })`:
  - A resume or a reconnect within 2 s of the last sync is skipped. A gap that the list or a doorbell names always reads (`gapReadMustRef` keeps the strongest of coalesced asks).
  - A16, build 1, 10 s in the background then resumed: thread reads **1** (was 2).
- **(b)** The pending GIF carries the picker's width and height, and the box is drawn in pixels.
  - Build 1 measured 1.4 px on the first frame (percentage in a shrink-wrapped grid).
  - Build 3: **238 × 216.1 px on the first frame**, the final size.
- **(c)** A GIPHY GIF is never dimmed (`quiet`). This also holds while its server rendition, a different GIPHY URL, crosses in; build 1 still dimmed there.
  - Build 3: never dimmed, undimmed on its first frame **17 ms after the tap**, picture drawn at 150 ms. A failed send still shows its failed state.
- **(d)** `main/messages/lib/joinToast.js` is deleted. Both join toasts call `confirmVerseJoined` (`main/utils/verseJoinedToast.js`); the text is `verseJoinedText`, exactly "You have joined the {verseName} Verse".

## Tests

- `node --test src/main/contracts/refineList02Android.test.mjs src/main/contracts/list01DmScreen.test.mjs src/main/contracts/lookIntoReturnRefresh.test.mjs src/platform/protectedMedia.test.mjs src/main/contracts/messageListPosition.test.mjs src/main/contracts/conversationReturn.test.mjs` (from `rora-frontend`): **83 pass, 0 fail**.
  - New: `refineList02Android.test.mjs`.
  - Updated: list 01 items 3, 4, 7 and 8 for the new design; the Look Into VM scope gets the two new refs.
- `vite build` runs inside each `build-android.ps1` run, with the legal-integrity check; all 6 passed.
- Bindings: `node checkBindingsAtRef.mjs C:\rw\refine HEAD` → 355 bound files, 0 problems. I re-recorded `VersesSection.jsx` and `MainShell.jsx`.

## Files outside the list's named set

- `platform/nativeMedia.js` and `platform/useProtectedMedia.js` (A2): held bytes on the first frame, and `cache: 'default'`.
- `main/MainShell.jsx` (A7): verse-search metadata from the cache.
- `main/messages/hooks/useMessageScroll.js` (A4): the re-pins ask `gliding()` (inside `main/messages/**`).
- No other agent was assigned these files in this list.

## Unresolved

- **Server, to make A2 and A7 complete on the device:**
  - cacheable media headers and stable versioned URLs;
  - `ETag` on hub and profile reads, and **`Access-Control-Expose-Headers: ETag`**. The app's origin is cross-origin to the API, so without it the client cannot read the ETag and never sends `If-None-Match`.
  - After a gap read, revalidated shared posts brought new media URLs. 18 media requests followed a resume, so the URLs look re-minted per read.
- **Profile reads outside my files:**
  - `main/profileActivity` (connectors ×3 and profile activity);
  - MainShell's `verses/joined-list`;
  - `main/engagement` (Verse engagement stats);
  - global polls (unread counts, presence, calls, realtime subscriptions).
  - These still read on every profile open. They are candidates for a later list.
- **A4:** the A16's main thread is busy about 0.5 s after a send (the whole list re-renders). The compositor glide hides it, but the glide starts only at the first drawn frame (about 150 ms after the tap). Memoizing the rows would be a larger MessagesSection refactor.
- Whether tall rows (with a name line) should glide longer than 220 ms to stay under 6 px a frame is a product call.

## Correction (relay #2482): MainShell's boot reads, and blocks

Branch `android/refine`; the head is in the handoff. A16 test build `index-BLrHZKqg.js` (account 28).

**1. MainShell's reads go through the resource cache, under the hub's keys.**
- New `main/verses/verseHubEntry.js`: the shared keys (`verses.hub`, `verses.owned`, `verses.joinedList`, `verses.joined`, ...).
  - It also holds `hubEntryFromResponse`, so VersesSection and MainShell build the hub entry the same way.
  - VersesSection now imports its hub helpers from there; its behaviour is unchanged.
- `MainShell.loadVerseSettings`: each source (`joined-list`, its fallback `joined`, then `hub`) works the same way:
  - it shows its kept copy at once;
  - it reads again (with `If-None-Match`) only when checked over 5 minutes ago, or when forced;
  - a 304 only marks the copy as checked;
  - a 404 or 405 moves on to the next source.
- What forces a read:
  - own joins and leaves (`VERSE_HUB_CHANGED`) invalidate `verses.*` and force a read;
  - so do own default, pin and favourite changes, a published post, the context refresh after a join, and Retry.
- The search's Joined and owned scopes use the kept `verses.hub` and `verses.owned` copies, read the same way.
- A16 numbers:
  - Boot: 1 `joined-list` read (new key, nothing kept).
  - Then Feed → Profile → Messages → Verse Hub → Overview → Feed within 5 minutes: `joined-list`, `joined` and `hub` reads **0**.
  - Past 5 minutes (same sections): `joined-list` **1** read (MainShell), `hub` **1** read (the hub), `joined` 0. Both answered 200.
  - Production does not expose the ETag to the app yet (`getResponseHeader('etag')` is empty). So these reads go without `If-None-Match` and get a 200 until the server's CORS change ships; the client sends it from the first readable ETag.

**2. A block forgets that person's cached profile.**
- New `main/profileLibrary/profileCacheForget.js`, installed once by MainShell on the app's API client.
- After the server agrees to a `POST /rora/main/settings/blocks` (block or restrict) or a `DELETE /rora/main/settings/blocks/:id` (unblock), it forgets:
  - that person's `profile:<id>`;
  - every username lookup naming them;
  - and it makes the friends list due (`resourceCache.forgetWhere`, new).
- This covers every place a block is written (the block dialog, the block/restrict sheet, Settings) without editing them.
- Proven by unit test only, as asked (`refineList02Android.test.mjs`, "correction 2"). No real block between 28 and 30.

**Tests (correction):**
- `node --test src/main/contracts/refineList02Android.test.mjs`: 17 pass, 0 fail.
- The tests that read MainShell or VersesSection (accountSwitchShell, inboxActionBoundary, inboxRows, phoneShellMenu, shellLockTop2219n, sweep226Incorporation, verseEntryPresentation.seams, verseDetailSheet2219l, with refineList02Android): 91 pass, 4 fail.
  - The 4 failures are not from this change: N7, N13/N14 and S10 are known on main, and "Preview preserves resolver path" fails on `VersePreviewPage.jsx`, which this branch does not touch (`pendingPostEntryFor` undefined in the harness).
- `vite build`: exit 0. Bindings: VersesSection and MainShell re-recorded; `checkBindingsAtRef` HEAD 355 / 0.
