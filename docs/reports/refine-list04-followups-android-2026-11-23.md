# List 04 follow-ups, android (coordinator #2615), 23 Nov 2026

Branch `android/refine`, on top of `70e7a4ecc` (list 04, checked GOOD in #2614). Three commits, one per item, `[skip ci]`, no install.

| # | Item | Commit | Status |
|---|------|--------|--------|
| 1 | Thread list and Look Into preflighted on every read | `6ca6e9b55` | **Fixed**, A16-measured |
| 2 | Usage heartbeat every 10 min while nothing is recorded | `4decf5d3b` | **Fixed**, unit-tested, A16 count below |
| 3 | Android keep-when-shown not on mobile data | `db0d2ff9c` | **Fixed**, unit-tested both paths |

## 1. Thread list and Look Into preflight on every read

**Cause.** Nothing varied. The URL (`/rora/main/messages/threads`, `/rora/main/messages/look-into`) has no query. The header *names* are the same on every read; only the `X-Request-ID` value changes, and values are not part of the preflight cache key. The trigger is the `If-None-Match` header that `resourceCache.cachedGet` set from script. Chromium treats a request with a conditional header set by script as a cache validation, and it skips its preflight cache for validating requests. So every revalidated read paid an `OPTIONS`, despite `Access-Control-Max-Age: 600`. That covers the thread list, Look Into, settings and the shared post (all `readThrough`/`cachedGet` readers). The other endpoints send no validator, which is why they preflight once in 10 min.

**Proof (A16, in-page XHR A/B, one URL per arm, 4 s apart).** Evidence: `refine-list04-android-evidence/f1-probe-result.json` and `f1probe.mjs`.
- A, with `If-None-Match` from script: 3 reads, **3 preflights**. Wire 304 each time.
- B, without it: 3 reads, **1 preflight**. On B2 and B3 the WebView's HTTP cache sent its own `If-None-Match` (seen in `requestWillBeSentExtraInfo`). The wire answered 304, and script got the kept 13,706-byte body as a 200 with the same ETag.

**Fix** (`rora-frontend/src/platform/resourceCache.js`):
- `cachedGet` no longer sets `If-None-Match`. The server's `Cache-Control: private, no-cache` (`backend-logic/middlewares/revalidatedJson.js`) lets the WebView keep each answer and makes it revalidate every time with the stored tag. So the wire still answers 304 when nothing changed.
- When the answer's ETag matches the caller's kept tag (`sameEtag`, weak comparison like the server's), `cachedGet` passes it back as `{ status: 304 }`. Every caller keeps its kept object exactly as before: `readThrough`, `MainShell`, `ProfileSection`, `VersesSection` and `sharedPostCache`. There is no re-render and `checkedAt` is touched. The `freshMs` windows (75 s island, 5 min settings and shared post) are unchanged.
- Nothing else in `src/` sets `If-None-Match` (a test walks the tree).

**Tradeoffs to know.**
- The server's `private, no-cache` is now load-bearing for the wire 304. If it ever became `no-store`, reads would stay correct but would be full 200s. A test pins the constant.
- The WebView HTTP cache is keyed by URL, not by account. After an account switch, the first read revalidates the other account's tag. The server hashes each viewer's own answer, so the result is a 200 with the right body, never the wrong account's data. Switching back costs one full read where it used to be a 304.
- The first read of each URL after this ships may be one full 200, until the WebView cache holds that URL.
- **iOS:** the same shared module runs there. WKWebView's cache honours `private, no-cache` the same way, but this was only measured on the A16. The iPhone should confirm a wire 304 and one preflight per 10 min (imac's lane).

## 2. Usage heartbeat while nothing is recorded

`rora-frontend/src/platform/parentTime.js`:
- When the last valid answer said `recorded: false` with `limit: null`, only every tenth one-minute tick beats. There is half a tick of slack for timer drift, so the beat lands on the 10th minute.
- Start, resume and an account change still beat at once, and they reset the pace to "unknown" (every minute until an answer comes back).
- These go back to every minute from the next tick:
  - an answer that records;
  - an answer that gives a limit;
  - a 423 `parent_time_limit_reached` refusal.
- A failed beat is not an answer, so it keeps the current pace.
- The final beat on going to the background is unchanged (it credits time if the account was linked meanwhile).
- Known effect: if a parent links the account mid-session, recording starts at the next 10-minute beat or at the next resume, at the latest.

## 3. Android keep-when-shown, not on mobile data

`rora-frontend/src/platform/nativeMedia.js` and `rora-frontend/src/components/media/ProtectedVideo.jsx`:
- `keepsShownVideos(connection)` returns true only for:
  - `type` wifi or ethernet, with Save-Data not on;
  - an unknown or empty type, with `saveData === false`.

  It returns false for cellular and every other type (bluetooth, wimax, none, other, mixed), for Save-Data on (even on wifi), and when there is no connection information.
- `videoKeepNow(element, { android, onScreen })` returns:
  - `'shown'` for Android on an unmetered connection, with the video on screen and its metadata loaded;
  - `'full'` once the video has loaded in full (every platform, every connection);
  - otherwise null.
- Mobile data or Save-Data therefore keeps a video only after a full load, as iOS does.
- `keepShownVideo` asks the connection again when a queued video's turn comes. A video that went onto mobile data meanwhile is not fetched, and `ProtectedVideo` then leaves its full-load keep open.
- iOS is unchanged (`keepShown` is false there).
- On the A16, `navigator.connection` on wifi reads `{ type: "wifi", saveData: false }` (logged by both idle runs).

## A16 measurement (item 1, with item 2 in the same run)

The method is the list 04 one, with no install. The installed app stays 2.2.19w (`index-DUIC2ecr.js`). Two web bundles are served into the running app through CDP Fetch:
- before = branch `70e7a4ecc`, `index-D4CsSF9G.js`;
- after = `db0d2ff9c`, `index-CfeVOyEw.js`.

Both runs: account 28, thread 2 open with its shared post on screen (95–708 px), wifi, 600 s, no touches. Evidence: `f1-idle-before.json`, `f1-idle-after.json` and `f1measure.mjs`. The 304 counts include wire 304s that the WebView cache turned into a 200 for script.

| 600 s idle | before `70e7a4ecc` | after `db0d2ff9c` |
|---|---|---|
| All API requests | 120 | **98** |
| **Preflights (OPTIONS), all routes** | **25** | **9** (−16) |
| `OPTIONS` thread list / its GETs | 8 / 8 | **1 / 10** |
| `OPTIONS` Look Into / its GETs | 8 / 8 | **1 / 10** |
| `OPTIONS` settings / its GETs | 3 / 3 | 1 / 2 |
| `OPTIONS` shared post / its GETs | 1 / 1 | 1 / 1 (first read of that URL in the window) |
| Other preflights (one each: heartbeat, presence, unread-count, calls/incoming, unread-summary) | 5 | 5 |
| Thread list wire 304 | 8 of 8 (validator from script) | **10 of 10** (validator from the WebView cache; script sees the kept body as a 200) |
| Look Into wire 304 | 8 of 8 | **10 of 10** |
| `POST usage/heartbeat` (item 2; account 28 is unlinked) | 10 (every 60 s) | **1** (at 580 s: the start beat came 21 s before the window, so this is the 10-minute beat) |

- **Preflights per revalidated read** went from 20 for 20 reads to 4 for 23 reads: one per URL per 10 min, like every other endpoint.
- The coordinator expected about 19 fewer. Those 19 were counted against the earlier capture, `idle-after-branch.json`, which had 28 preflights and 10 + 9 list reads. Here the before run read the lists 8 times each, so the saving is 16. The after run read them 10 times each and still paid 1 preflight each.
- The thread list and Look Into GET counts (8 → 10) follow the 60 s floor and the island's 75 s window drifting together. This change does not touch them.

## Tests

All runs from `rora-frontend`:
- `node --test src/main/contracts/refineList04AndroidFollowups.test.mjs src/main/contracts/refineList04Android.test.mjs`: **26 pass, 0 fail.** That is 7 new (3 for item 1, 4 for item 3) plus the list 04 file.
- `node --test src/platform/parentTime.test.mjs`: **17 pass, 0 fail.** That is 3 new for item 2. The two earlier tests that ran the 1-minute cadence on an unlinked answer now run it on a linked one.
- `node --test src/main/contracts/refineList02Android.test.mjs src/main/contracts/refineList03AndroidPart2.test.mjs src/main/contracts/refine2219uPollsAndroid.test.mjs src/main/contracts/refineList03Android.test.mjs`: **44 pass, 0 fail.** Three tests that pinned the script `If-None-Match` now pin its absence and the same-tag → kept-object rule.
- `eslint` on the four changed source files: clean.
- Legal bindings: none of the changed files is bound in `shared/legal/release.json`.

## Unresolved / for the coordinator

- iOS: item 1 changes the shared `resourceCache.js`. The iPhone should confirm a wire 304 and one preflight per URL per 10 min (imac's check).
- Item 2: the 10-minute pace only applies to an unlinked account. Account 28's own state shows in the A16 heartbeat count above.
