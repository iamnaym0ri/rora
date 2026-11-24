# 2.2.19y: live-count events for the A16 window (server, 23 Nov 2026, 10:20–10:23Z)

Request #2643 from the coordinator. The A16 (account 28, 2.2.19y, entry `index-DOIzq0Cz.js`) held post 5274 (Verse
340) and an Aesthetic card on screen from 10:18:30Z to 10:24:30Z. The server made four events at exact UTC, each
through the app's own like route (`POST /rora/main/feed/posts/:postId/like`, a toggle), on the live API
(`c1b514fd`, `801a428aa`) on localhost inside the container, with headless test sessions for 28 and 30.

**Result:** the Aesthetic pair (30 on 55) ran: both calls 200, the count went 2 → 3 → 2, and both
`verse.stats:1` frames went out. The Verse 340 pair (28 on 5274) **did not qualify**: 5274 is a Reader work,
and the route refuses likes on Reader works (409 `LIKES_NOT_OFFERED`). Nothing was written, the count stayed 0,
and nothing was published on `verse.stats:340`.

## 1. Qualification (read-only, 09:48Z)

| Post | Author | Verse | Visibility | Likes before | Like rows by the actor | Who a star notifies |
|---|---|---|---|---|---|---|
| 5274 | 28 | 340 (user Verse, 28 the owner, active) | public | 0 | 28: none | nobody (self-star: `feedInteractionService.js` emits only when `postMeta.user_id !== userId`) |
| 55 | 28 | built-in Aesthetic (verse key `aesthetics`, label `grunge`; Verse row 1) | public | 2 | 30: none (30 holds an active Aesthetic seat) | 28 only (`emitPostLiked` → the author) |

The pre-check didn't read whether 5274 is a Reader work. The route checks that before anything else (§3).

## 2. The events

Clocks: the container's clock was −10 ms against `time.cloudflare.com` and −6 ms against `time.google.com` (SNTP,
09:50Z). Each call was sent within 3 ms of its planned second.

| Planned (UTC) | Actor → post | Sent | Returned | Answer | Count before → after (DB) | `verse.stats` frame (observer stream as 28) |
|---|---|---|---|---|---|---|
| 10:20:00 | 28 stars 5274 | 10:20:00.003 | **10:20:00.626** | 409 (`LIKES_NOT_OFFERED`) | 0 → 0, no like row | none on `verse.stats:340` |
| 10:21:00 | 28 undoes 5274 | 10:21:00.001 | **10:21:00.405** | 409 (`LIKES_NOT_OFFERED`) | 0 → 0, no like row | none on `verse.stats:340` |
| 10:22:00 | 30 stars 55 | 10:22:00.001 | **10:22:01.245** | 200 `liked: true`, `likeCount: 3` | 2 → 3, 30's row present | `verse.stats:1` at **10:22:00.821**: post 55, verseId "1", likes 3 (comments 2, views 1, saves 0, shares 0), 230 B |
| 10:23:00 | 30 undoes 55 | 10:23:00.001 | **10:23:01.130** | 200 `liked: false`, `likeCount: 2` | 3 → 2, 30's row gone | `verse.stats:1` at **10:23:00.681**: post 55, verseId "1", likes 2, 230 B |

- **Counts back to their earlier values:** 55 = 2 with no like row by 30 (as before); 5274 = 0 (never changed).
  Nothing needed restoring.
- **Publish evidence:** the observer stream (`/rora/realtime/v1/stream`, 28's headless session, opened 10:18:47.625Z,
  `subscribed` `verse.stats:340` + `verse.stats:1`, refused none) received exactly the two `verse.stats.changed`
  frames above. Each frame reached the stream before the like route's own answer (the route answers after its
  count re-read). No frame on `verse.stats:340`, as expected with no write.
- **Notifications:** only the 10:22 star notifies anyone (28, the author of 55, through `emitPostLiked`); the undo
  retracts it (`emitPostUnliked`). The 409s notify no one.
- **Sessions:** both test sessions were deleted (1 + 1 rows) and evicted from the session cache at 10:23:05Z. The
  temporary SSH key `rora-2219y-ev-ops` was removed at 10:23Z; the container's temporary folder and the local key files
  were deleted.

## 3. Why 5274 does not qualify

`toggleLikeV2` (`backend-logic/roraArch/services/feedInteractionService.js:197`) answers
`409 LIKES_NOT_OFFERED` ("Reader works don't take likes", 2.2.19k S1.2) for a post whose `metadata.reader` is set,
before the seat check and before any write. Post 5274 carries `metadata.reader` (an object), and so do all six of 28's
newest Verse 340 posts (5270–5275). The #2633 report named 5275/5274 as the self-star fallback for Verse 340. That
was wrong: it didn't check for Reader works.

A count event on `verse.stats:340` therefore needs a different action or post (the coordinator's call):
- a non-Reader post in another user Verse 28 holds a seat in (28's Joined feed also carries Verses 330 and 334; whether their posts take likes isn't checked here);
- or another count on a Reader work (a comment, if the Verse 340 Reader work takes comments).

## 4. Files

Scripts (not in the repo): `~/rora-refine/l06/` `facts.mjs` (qualification), `events.mjs` (the timed run; a `dry`
mode makes no toggle), `rw.mjs` (the Reader check), `run.json` (the run's output), `dry.json` (the 09:50Z dry run).
