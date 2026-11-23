# 2.2.19x live Joined-feed count check (server side, with the A16): 23 Nov 2026 UTC

Request #2625. Production read-only except two test writes the request asked for (one DM from 30 to 28) and the
short-lived test sessions that make them (minted in the API container, removed after each run). No code change.

## 1. Target choice (by 07:58:00Z): none qualified, count events skipped

28's Joined feed, first page, read as 28 through the live API on localhost (`GET /rora/main/feed/joined-verses?limit=30`,
no seed = the cold-open order), at 07:13:50Z and again at 07:56:10Z (same answer both times; 42 packets):

| # | Post | Verse | Author | Counts |
|---|---|---|---|---|
| 1 | 5440 | Aesthetic Verse (`verseKey` `aesthetics`, packet `verseId` null) | a third account (not 28 or 30) | all 0 |
| 2 | 5439 | the same | the same third account | all 0 |

Why neither qualifies:
- **Like/star** (`POST /rora/main/feed/posts/:id/like`, `feedInteractionService.toggleLikeV2`): when the liker is not
  the author, it calls `emitPostLiked` (`inboxService.js:363`), which writes an inbox event for the post's author:
  a notification to someone other than 28 or 30. The undo (`emitPostUnliked`) cannot recall a delivery.
- **Save** (`POST /rora/main/saved/toggle`, `savedContentService.toggleSave`): no notification, but on a non-Reader
  post it changes no count anyone sees: it only inserts or deletes 30's own `saved_content` row. No trigger on
  `saved_content` (catalog: none), `rora_posts.save_count` stays 0, and only a `reader_work` save signals
  `verse.stats`.
- Comment, view, share, report: excluded by the request (not undoable, or they notify).
- Besides: these cards have no numeric Verse id, so the client subscribes no `verse.stats` topic for them
  (`liveStatsVerseIds` reads the card's `data-count-verse-id`); they rely on the timed count read. imac #2630 and
  android #2631 saw the same.

The A16's own pull to refresh (07:57:00Z, a new shuffle seed) put Verse 340's posts at its top instead
(android #2631). My read had no seed, as a cold open does; the request limits the choice to its first two posts.

## 2. Events (UTC; when each call returned)

| Scheduled | Event | Result |
|---|---|---|
| 07:58:00 | target pick | none (above); decided 07:15Z, rechecked 07:56:10Z |
| 08:00:00 | 30's count change | **skipped** (no qualifying target) |
| 08:02:00 | 30's undo | **skipped** |
| 08:03:00 | text DM 30 → 28 in thread 2, "2.2.19x smoke" (`POST /rora/main/messages/send`, CSRF + `Idempotency-Key`) | **201, returned 08:03:01.021Z**; 30's messages in thread 2: 114 → 115. Left for the A16 (it saw `messages.unread` at 08:03:01.04Z, android #2631) |

`verse.stats` publish evidence: not applicable (no count event was made).

## 3. Preflights (OPTIONS) since the installs, to 08:30:00Z

Railway HTTP logs of the API deployment `62e0cbae` (06:36Z–08:30Z, 2,830 lines, complete). Two app device streams
appear (one Android WebView, one iPhone WKWebView, told apart by user agent and source; nothing else is kept).
Installs: iPhone 07:16:32Z (imac #2630), A16 07:26:30Z (android #2631). Per 10 minutes, OPTIONS / other requests:

| UTC | iPhone | A16 |
|---|---|---|
| 06:40 | 8 / 81 | 20 / 81 |
| 06:50 | 8 / 82 | 14 / 84 |
| 07:00 | 8 / 85 | 12 / 81 |
| 07:10 | 111 / 200 (install, smoke) | 14 / 81 |
| 07:20 | 29 / 135 (smoke) | 60 / 150 (install, smoke) |
| 07:30 | 22 / 125 | 56 / 133 (smoke) |
| 07:40 | 28 / 113 | 0 / 65 |
| 07:50 | 7 / 71 | 2 / 69 |
| 08:00 | 8 / 80 | 27 / 124 (the timed window: refresh, thread opened) |
| 08:10 | 11 / 82 | 5 / 97 |
| 08:20 | 5 / 120 | 1 / 70 |

- **A16 (Chromium, Max-Age 7200, no script `If-None-Match`): ≈ 90 / h → ≈ 12 / h** at rest (06:40–07:20: 60 in
  40 min; 07:40–08:00 + 08:10–08:30: 8 in 40 min). Before, 66 of its 72 were `messages/threads` and `settings`.
- **iPhone (WebKit caps a preflight at 600 s): ≈ 48 / h → ≈ 47 / h** at rest (06:40–07:10: 24 in 30 min;
  07:50–08:30: 31 in 40 min): unchanged, as expected.
- Whole windows (activity included): A16 86 / h before, 135 / h after; iPhone 37 / h before, 180 / h after. The
  "after" windows hold both phones' smoke sessions (install, cold starts, feed, video, Verse pages), where every
  new URL costs one preflight. Web origins: 3 OPTIONS in 1.9 h.

## 4. `media_cleanup_sweep_failed`

Not repeated: the API's application log from 06:36Z to 08:30Z (4,362 lines, complete) has the one line at 06:55:56Z
and 449 `Media cleanup heartbeat` lines (the 15 s sweep) after it.

## Access

A temporary Railway SSH key (`rora-2219x-live`) for the in-container reads and the DM; removed 08:30Z with its
local files and the container's temporary folder. Test sessions: 3 for 28 (feed reads), 2 for 30 (dry run, send),
each removed after its run.
