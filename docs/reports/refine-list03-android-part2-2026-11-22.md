# Refinement list 03, android part 2: polls become doorbells (22 Nov 2026)

Request #2547 (same branch). Server contract: #2545 (`server/refine`, ships with the release): self-scoped topics `calls.incoming` (`calls.incoming.changed {callId, threadId, state}`) and `held.text` (`held.text.changed {heldId, state}`), plus ETags on the thread list, settings, Look Into and the shared-post read.

Commits on `android/refine`: `4f8e9f83f` (doorbells, fallbacks, ETag reads), `f743c778d` (a refused doorbell is live again after a reconnect), `7d0a3ad29` (ring names its caller from the held list), plus this report.
A16 test builds: `index-D_WoOVV0.js` (counts), `index-BzcrfEbY.js` (ring latency; installed and left on the Joined feed).

## What changed
- **`main/lib/roraRealtimeAdapter.js`:**
  - `subscribeToIncomingCalls` (topic `calls.incoming`, filters `calls.incoming.changed`) and `subscribeToHeldText` (`held.text`, `held.text.changed`);
  - `realtimeOpen()`.
- **`main/lib/doorbellPoll.js` (new):**
  - `createDoorbellPoll` reads on start, on every ring, on every resync (subscribe, reconnect, dropped backlog) and on return to the foreground.
  - Its fallback is at most every 60 s while the doorbell can ring (topic accepted, stream open). Otherwise it keeps the old rate: no stream, or an API without the topic (refused). So a ring is never missed.
  - Reads never overlap; rings during a read cost one more read.
  - `createSharedDoorbell` is one subscription for several readers, with a liveness flag for React.
  - Every resync clears an earlier refusal. A client open across the API deploy slows its polls after the deploy's reconnect.
- **Calls:**
  - **The island:** `IncomingCallIsland.jsx` (`calls/incoming`, was 5 s) runs on `createDoorbellPoll`; its caller lookup reads the thread list with its ETag.
  - **The open conversation:** `vc/hooks/useCallController.js` (`calls/active`, was 30 s) does the same, rereading only on a ring for its own thread.
  - Rings stay in-app only; no push.
- **Held texts:**
  - `main/lib/heldTextDoorbell.js` (new) rings both Main DM held lists in `MessagesSection.jsx`.
  - `platform/useHeldText.js` gets an optional `interval`: 60 s while the doorbell is live, 30 s (as before) while not. Every other caller keeps 30 s.
- **Unread:**
  - The `inbox/v2/unread-count` badge poll was already 60 s, and `messages/unread-summary` 90 s; unchanged.
  - The open inbox's 25 s reread (`main/inbox/useMainInbox.js`) is a 60 s fallback while the stream is open (`inbox.changed` rings it).
- **ETags:**
  - `platform/resourceCache.js` `readThrough`: `If-None-Match` from the kept copy; a 304 returns the kept object, so nothing re-renders. It also takes `freshMs`.
  - Used for the thread list (MessagesSection, call island, DM island), settings (DM island) and the Look Into list (MessagesSection).
  - The DM island's 90 s timed poll reuses a list or settings check under a minute old; its rings always read.
  - Shared-post revalidation (`messages/lib/sharedPostCache.js`) sends its ETag, and a 304 keeps the post shown.
  - The API already answers 304 for the thread list, Look Into and settings today: measured on the A16, the default weak ETags.
- **Item 5 (Verse-exit mount stall):** already covered for DM entries, no change. `rowEntry` holds the entry animations until a frame is drawn, then runs them on the compositor (opacity and translate), which keeps running through main-thread stalls. A3 measured 40/40 entries first drawn at opacity 0. `motionPreference.js` was not edited.

## A16 numbers (account 28, Messages list open, idle)

| route | before: build `j0qH0fXj`, 609 s | after: build `D_WoOVV0`, doorbells live (mocked), 604 s |
|---|---|---|
| calls/incoming | 110 (10.8/min) | 10 (1.0/min) |
| calls/active | 0 | 0 |
| unread-count | 12 (1.2/min) | 10 (1.0/min) |
| unread-summary | 8 (0.8/min) | 7 (0.7/min) |
| held-text | 20 (2.0/min) | 10 (1.0/min) |
| threads (list) | 18 (1.8/min) | 10 (1.0/min), all 304 |
| settings | 8 (0.8/min) | 6 (0.6/min), all 304 |
| look-into | 10 (1.0/min) | 9 (0.9/min), all 304 |

- **Before:** current production API; the calls topic doesn't exist there yet.
- **After:** the production API, with this page mocking the release. The server's refusal of `calls.incoming` and `held.text` is dropped in-page, so the doorbells are live; no events arrive during the idle window.
- **Against today's API without mocks** (topics refused; build `BkBPWq_B`, 127 s): `calls/incoming` 26 (12.3/min, its old rate) and `held-text` 4 (old 30 s rate). A ring can't be missed before the release.

**Ring latency (mocked, from the event alone):**
- **Method:** the page answered `GET /calls/incoming` with one ringing call from 30 on thread 2 and dispatched a `calls.incoming.changed` frame on the live stream. Then I timed until the call island was on screen. Nothing was tapped, and an `ended` frame closed it again.
- **First try (build `D_WoOVV0`):** 1998 ms. The `calls/incoming` read took 607 ms, then a thread-list read for the caller's name took 1318 ms (a 304).
- **Fix (`7d0a3ad29`):** the caller comes from the thread list the device already holds.
- **Build `BzcrfEbY`, 3 rings:** 576 / 466 / 506 ms (≤ 1 s). Each needed exactly 1 `calls/incoming` read and 0 list reads, and the island left on the `ended` frame each time.
- No second client was signed in as 30, so the ring was mocked.

## Tests
- `node --test src/main/contracts/refineList03AndroidPart2.test.mjs`: 5/5. Covered: the doorbell poll and its fallbacks, rings, refusal and reconnect, no overlap; the shared doorbell; `readThrough` (ETag, 304, no-ETag, `freshMs`); the wiring.
- With the 6 neighbour suites (`refineList03Android`, `refineList02Android`, `list01DmScreen`, `inboxRows`, `inboxActionBoundary`, `accountSwitchShell`): 89/91. The 2 failures are N7 and N13/N14, known on main.
- **Builds:** `build-android.ps1` (vite mobile build + Gradle) ×3, OK.
- **Bindings:** `checkBindingsAtRef HEAD` 355 / 0.

## Unresolved
1. **Other held-text pollers (imac's lane):** `chatBlock`, the comment controller, Aesthetic messages and the Reader profile still poll held text every 30 s. They're not in my files. With `heldTextDoorbell` and `useHeldText`'s new `interval` they can follow the same pattern.
2. **Shared files:** `platform/useHeldText.js` (an optional parameter) and `main/inbox/useMainInbox.js` (the open-inbox fallback) aren't in my listed files, but nobody else had them this list. Minimal edits.
3. **Before the release:** the doorbells only slow the polls once the API with #2545 is live. Until then the polls keep their old rates (measured above).
