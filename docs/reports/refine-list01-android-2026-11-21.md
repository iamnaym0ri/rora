# REFINEMENT list 01, android part: the DM screen (21 Nov 2026)

Branch `android/refine`, from `origin/main` acb447eca. The head is in the handoff.
Request: `C:\Users\Joshua\rora-coordinator\refine\lists\01-android.md` (relay #2419).

## Summary

| # | Item | State |
|---|------|-------|
| 1 | GIFs don't send | Fixed (client part). The main cause was server-side (see below); the server fixed it in S4. |
| 2 | DM history cache | Fixed. Measured on the A16. |
| 3 | Smooth message entry | Fixed. Measured in the browser harness. |
| 4 | Image and video send transition | Fixed. Measured in the browser harness. |
| 5 | 10 px between shared posts | Fixed. Measured on the A16. |
| 6 | Typing indicator (client) | Fixed. Measured in the harness; needs the server route live for an end-to-end check. |
| 7 | Replies to shared posts, own display name | Fixed. Showcase and Aesthetic checked on the A16; Reader by unit test. |
| 8 | DM join toast | Fixed. Unit test; the join itself is a write, so it was not exercised on the phone. |

## 1. GIFs don't send

**Client cause, fixed** (`platform/reliableActions.js`, `snapshotCarriesMedia`).
- A GIF-only DM send carries no file of its own: it is a `gif` field in the multipart form.
- So the reliable action gave it text's 30 s attempt bound (`row.snapshot.files.length` was 0).
- The server fetches, screens and stores the GIF before it answers. Picker originals are up to 8 MB and 195 frames; I measured the 24 trending GIFs from the A16.
- A slow import was therefore cut off at 30 s and retried. The message then ended "unknown" or "Not sent" instead of settling.
- Now a `gif` field (form or JSON) counts as media and gets the 900 s bound, the same as file sends.

**Main cause, server-side** (the server's #2429):
- Provider GIFs were not registered Rora objects, so the media-safety admission held every DM picker GIF for human review (`external_media_unverified`, `visible_at` NULL).
- The coordinator chose M1 + L1 + H1 (GIPHY-direct). With M1 the server answers a GIF send at once, so the 30 s bound now matters much less. The fix still keeps a slow answer from being cut off.

Checked on the A16 without sending anything:
- The picker loads (`/gifs/trending` 200).
- Picking a GIF puts it in the composer, and Send is enabled.
- I removed the GIF afterwards; the draft was restored exactly (text length 1, `gifHint` false).

## 2. DM history cache

`lib/conversationMemory.js`, `lib/threadPaging.js` (`keptBeforeGapPage`), `MessagesSection.jsx`.

**What it keeps:**
- Every conversation keeps, for the app session: its rows, paging (`pagination`, the since cursor) and scroll (`fromBottom` plus the reading anchor). Up to 30 conversations, least recent out first.
- Keyed by account.
- Forgotten on a session reset (the existing boundary), on Close DM and on Leave group.

**Reopening:**
- Shown from memory with **no read**, unless a gap happened.
- A gap is any of these:
  - a realtime resync other than the subscription's own (the stream reopened, or a dropped backlog);
  - the app coming back from the background;
  - the list naming a different newest message than the cache holds (`summaryAhead`);
  - a doorbell that rang while the conversation was off screen.
- After a gap, the read is **one page of the newest messages**, merged in:
  - the page is the truth for every row it covers (edits, deletes, moderation removals);
  - older rows are kept, with "Load older" where it was;
  - if more than a page arrived, the page replaces the cache.

**While a conversation is open:**
- New messages still arrive by realtime.
- The floor poll is a gap read, counted from the conversation's last sync. The first version counted from 0 after a remount; I found that on the A16 and fixed it in 794f1a940.
- The only `before` read is Load older.
- A picture that fails to load reads its message again, once (`rereadMessageOnce`: `limit=1`, before the next newer row).

**A16 numbers** (build f1e3c44fd, entry index-DaP9D8PW.js; counted from resource timing):

| Step | Thread reads |
|------|--------------|
| First open of thread 2 | 2 (`limit=40`, then the subscribe catch-up `since`), as before |
| First open of thread 215 | 2 |
| Reopen thread 2, 6 s | **0** (39 rows at once) |
| Leave Messages for the feed, come back, reopen thread 2, 8 s | **0** |
| Reopen thread 215 after that, 6 s | **0** |

The earlier build (1c634a99e) made 1 read in the remount case: the floor poll's first tick. That is the bug fixed above.

## 3. Messages appear smoothly

- `.main-chat-enter`: a fade over 200 ms with a 7 px rise, `cubic-bezier(.215,.61,.355,1)` (ease-out).
  - The rise uses `translate`, not `transform`, so it never fights a row's own swipe or hold transform.
  - The wrapper has `overflow: clip`, so the list is never taller for a frame and stick-to-bottom holds with no jitter.
- It is marked only for our own send (`markEntering(optimisticId)`) and for a realtime insert not already shown.
- History, memory, older pages and gap reads never animate.
- Reduced motion (`prefersReducedMotion()`, plus the media query) gives the fade only.

Harness (Chromium at 384×832, DPR 2.8125, `getComputedStyle`):
- `main-chat-enter`, 0.2s, keyframes opacity 0→1 and translate `0 7px`→0.
- Reduced: `main-chat-enter-fade`, 0.2s, opacity only.

## 4. Image and video sends

New `components/MessageMediaSwap.jsx`.

**How it works:**
- The bubble keeps its React key from the first frame to the server's copy (`rowKeyRef`), so the box never remounts.
- While sending or being checked, it shows the local preview at its own size, dimmed to 45 %, with a 2 px progress shimmer (static under reduced motion).
- The server's copy is fetched (protected media) and decoded behind the preview.
- The box is then held at its measured size, and the server's copy fades in over 200 ms.
- A send that stopped keeps the existing failed state, with no progress line.
- When the server's copy is the same source (a GIPHY-direct GIF), it is simply shown: no dimming, no progress.
- History media is the ordinary `ProtectedImage` and `ProtectedVideo`.

**Harness** (two canvas JPEGs: a 1200×900 preview and an 800×600 server copy; every animation frame from settle to done):
- Box 328×246 before and 328×246 after.
- One height across all 26 frames.
- **0 blank frames.**
- The cross took 232 ms.
- Same with reduced motion.

Not exercised on the phone: it needs a real send, and the request did not allow test writes.

## 5. Shared posts never touch

- `.main-chat-shared-wrap + .main-chat-shared-wrap { padding-top: 10px }`.
- On the phone, the first post's row also drops its 2–4 px bottom padding.
- A16, thread 214 (two consecutive pairs), card bottom to card top:
  - before: 4 and 2 px;
  - with the first rule only: 14 and 12 px;
  - with the final rules: **10 and 10 px**.
- I measured the final values by injecting the final rule into the running page. It is built into 90ebc1d1b, but I could not re-measure there (see Unresolved).

## 6. Typing indicator

- `roraRealtimeAdapter.js`: `roraTopics.messagesTyping` (`messages.typing:<threadId>`) and `subscribeToThreadTyping`.
  - It is NOT the thread topic, so a typing signal never makes the conversation reread.
  - It ignores other event names and other thread ids.
- `hooks/useThreadTyping.js`:
  - sends `true` at most every 3 s while the draft changes and is not empty;
  - sends `false` on send, on clearing the draft and on leaving (only after a `true`);
  - a 404 turns sending off for the session silently (no toast);
  - the request uses `roraConnectionCheck`, so it never raises the connection notice.
- Who is typing:
  - shown until `expiresInMs` (default 6 s, clamped to 1–10 s), `typing:false`, or their message arriving;
  - never ourselves.
- `components/TypingIndicator.jsx`: centred just above the composer, a black pill with "{name} is typing" or "A and B are typing", and three dots in a 1.2 s staggered wave. Under reduced motion the dots pulse in place.

**Harness** (realtime mocked at the adapter):
- Shown 21 ms after the event; our own event never shows.
- Two people: "Ari and Bo are typing". `typing:false` hides in 21 ms; a message arriving hides in 26 ms.
- **Gone 6,028 ms** after the last `true` (6 s expiry).
- Typing for 10 s gives sends at 1, 3,156, 6,300 and 9,448 ms (minimum gap 3,144 ms), then `false` when the draft is cleared.

The harness also caught a bug, fixed in ab88afe2b: with a new client object on each render, the leave cleanup sent false/true pairs. Messages passes `axios`, which is stable.

## 7. Replies

**Own name and senders:**
- The reply box and the quote use our own display name, never "You". This covers Main and Look Into (in a Verse, our name in that Verse).
- In a group, the sender is named, not the group.
- A draft saved earlier that says "You" shows our name too.

**Shared posts** (`lib/sharedReplyPreview.js`, `components/SharedReplyPreview.jsx`):
- Showcase: a 36 px rounded thumbnail and the title.
- Reader: the title of the work.
- Aesthetic: the thumbnail on the left, then the caption on one line, ellipsised.
- The quote in the chat is the same, smaller (24 px).

**Found on the A16 and fixed:**
- A group's Aesthetic share whose card says "This post is no longer available." still offered its old caption and picture in the reply box. The message's shared card is what was true when it was sent.
- The preview now waits for the same shared-post read the card uses (`lib/sharedPostAvailability.js`, once per message per session).
  - While checking: "Shared post", with the thumbnail's place held.
  - When the post is gone: the card's own words.
- Invite-only and join-to-view shares never show content.

**A16** (build 1c634a99e; I cancelled each reply afterwards, and nothing was sent):
- Showcase share (thread 215): "Replying to" the account's own display name, a 36×36 thumbnail (radius 8, loaded), the title on one line, no "Shared a post".
- Aesthetic share (group 209): "Replying to" the sender's name, the thumbnail left of the text, caption `nowrap` with an ellipsis. This is the share that showed the issue above.
- Reader: no Reader share exists on account 28, so it is covered by the unit test.
- The menu's Reply works on shared posts. imac enables the swipe.

## 8. DM join toast

- `joinVerseForSharedPost` and `handleJoinVerseFromBoard`: `confirmRora(joinedVerseToast(name), { celebrate: true })` gives exactly `You have joined the {verseName} Verse`.
- The name comes from the shared card's `verseName`, else the Verse's display name. A trailing "Verse" is not doubled.
- `alreadyJoined` shows "Already joined" with no celebration.

## Tests

- `node --test` over the 27 files that cover the changed sources (list01DmScreen, conversationReturn, c6MessagesPolish, failedSendsPersist, gifSendBound, threadPaging, messagesLoading, sendCopies, sharedContentReturn, reliableSendPolicy, recovery and others): **247/247** before the last fixes.
- The final reruns of the touched files: list01DmScreen 8/8 (+ c6 = 15/15), and conversationReturn, failedSends, sharedContentReturn and messagesLoading together 62/62.
- Updated source pins, changed by design:
  - c6MessagesPolish: DM pictures go through MessageMediaSwap, which still uses ProtectedImage;
  - failedSendsPersist: the restore block;
  - conversationReturn: every conversation is kept whole; 30 conversations; gap and forget tests added.
- Pre-existing, not mine: `tests/contracts/sweep226Incorporation.test.mjs` "S10 Feed read …" fails. It tests AestheticPhoneFeed.jsx, which I did not touch.
- `npx eslint` on every changed file: clean. `npx vite build`: built.
- Legal bindings at HEAD: 355 bound files, 0 problems (no bound file touched).
- Android builds (release profile, `-SkipFreezeCheck`, version 2.2.19, build 2219):

| Commit | Entry | APK SHA-256 |
|--------|-------|-------------|
| 1c634a99e | index-BDYtqwwY.js | e4f6c596… |
| f1e3c44fd | index-DaP9D8PW.js | eb7dc19d… |
| 90ebc1d1b (final) | **index-6mUxTsQY.js** | dd368cfb1130653a4682c06ad50e363bed6bb9cd0f92f1ee8b115198ad6311a6 |

All three were installed in place on the A16.

## Unresolved

- **The A16 is signed out** after the in-place install of 90ebc1d1b. This needs an owner step: sign it back in to account 28.
  - The earlier in-place installs of 1c634a99e and f1e3c44fd kept the session.
  - The diff from f1e3c44fd to 90ebc1d1b only touches MessageMediaSwap, MessagesSection's media props and main.css.
  - At boot the app went `/app` → `/login?session=true`.
  - `GET /rora/main/me` answers 401 `not_authenticated`, while the WebView still holds its api.rorasocial.com HttpOnly session cookie (30-day expiry).
  - So the server no longer has a signed-in session for that cookie.
  - Server: please check the `/me tripwire` log for the A16 around 22:07:55Z, and whether account 28's sessions were revoked or the session store lost them.
- **Not measured on the phone** because of the sign-out:
  - the app-resume gap read (expected: 1 read, `limit=40`);
  - the reply box for a post that is gone (expected: "This post is no longer available.");
  - the 10 px rule as built.
  - The release smoke can confirm them.
- **Typing** needs the server's route and topic live for an end-to-end check; the client fails silently until then.
- **`@capacitor/haptics@8.0.2`** (in the lockfile since 2.2.18) was missing from the shared `C:\rw\main-b4\rora-frontend\node_modules`, so no Android build could resolve it.
  - I added only that package, from npm, after checking its sha512 against `package-lock.json`.
  - Nothing else in node_modules changed.
- **An empty draft row** for thread 215 (no text, no reply) was written by the reply/cancel test. It is harmless and invisible; imac reports the same composer behaviour.
- **Look Into** (Verse DMs) is out of scope for items 2–4: memory cache, entry animation and the media swap are Main DMs only. Item 7's names apply to both.

## Correction (#2441), commit bc912cdf7

- **Typing 404s** (`lib/typingSignals.js` `createTypingSendGate`, used by `hooks/useThreadTyping.js`):
  - a 404 with no code is a server without the route, and sending stops for the app session;
  - a 404 `thread_not_found` (a thread left or deleted) stops pings for that thread only;
  - other failures change nothing;
  - the per-thread stops reset at the session boundary.
- **Empty drafts:** the DM composer now passes `isEmpty: isEmptyMessageDraft` to `useDurableDraft`, as Look Into already did.
  - A reply started and cancelled, with no text and no files, saves nothing.
  - An empty saved row is deleted when its conversation opens.
  - `isEmptyMessageDraft` no longer counts a caret position as content.
  - This was older than list 01: Main never used the empty rule.
- **The A16 journal**, edited with no taps or installs. It was a compare-and-swap of IndexedDB `rora.recovery.durable.v1` (the journal's truth on the phone) and localStorage, applied only if both copies matched and both rows were empty.
  - Removed the two empty rows my reply/cancel tests had left for account 28: thread 215 and also group 209.
  - The journal is back to what it held at the start of list 01: the pre-existing empty row of another account on this phone and the owner's 214 draft (unchanged).
- **Tests:** `node --test src/main/contracts/list01DmScreen.test.mjs tests/contracts/release223Client.test.mjs src/main/contracts/sendPresentation225.test.mjs` gives 25/25. New cases cover the two 404 meanings and the draft rule (through the real `useDurableDraft` source). eslint clean. No build: only the hook and draft code changed.
