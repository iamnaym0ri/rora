# REFINEMENT List 03, server part (22 Nov 2026)

Request #2535. Branch `server/refine`, started from origin/main `ba76f6a74`.
Code commit `7e09c997c` (one backend file plus two new test files); this report is committed on top of it.
No migration and no deploy. Production was only read, except the five S0 fixture messages, which were requested.

All production reads went through a temporary Railway SSH key (`rora-l03-ops`), removed at the end of the turn, and
read-only scripts in the API container (`/tmp/l03`, deleted afterwards). The HTTP logs are Railway's HTTP logs, i.e.
the traffic that reached the origin past Cloudflare, over 2026-11-21T20:32Z → 2026-11-22T20:32Z, five deployments
(131704aa, a3779477, 8783f5f3, b384635d/06b6a96a, b3bd5ad5), 49,224 requests after de-duplication. Source IPs were
dropped on ingest. Counts only below; no user ids, usernames or emails.

## S0. DM fixtures, 30 → 28, thread 2: FIXED (sent)

Sent through the deployed app path, the same three calls the app makes
(`rora-frontend/src/main/messages/lib/mainAttachmentActions.js`):
`POST /rora/main/messages/threads/2/uploads/:op/0/status` → `POST …/uploads/:op/0` (multipart `source` +
`attachment`) → `POST /rora/main/messages/send-staged` with `Idempotency-Key: :op`. These ran in a localhost-only
Express app inside the API container, which mounted the deployed `mainController` with an in-memory session for 30.
Nothing about that session was stored. Thread 2 was checked first: `kind = dm`, participants exactly {28, 30}.

| Message | Fixture | Upload | Stored |
|---|---|---|---|
| 429 | portrait 3:4, 1200×1600 JPEG | 58,991 B | image/jpeg 75,321 B |
| 430 | landscape 16:9, 1920×1080 JPEG | 62,565 B | image/jpeg 75,415 B |
| 431 | square 1:1, 1200×1200 JPEG | 47,772 B | image/jpeg 57,773 B |
| 432 | EXIF Orientation 6: stored pixels 1600×1200, upright 1200×1600 | 65,894 B | image/jpeg 77,110 B |
| 433 | video, H.264/AAC MP4, 720×1280, 6.0 s | 1,521,002 B | video/mp4 1,521,002 B |

- Every step answered as the app expects: status `absent` → stage 201 `stored` → send 201.
- All five came back held for screening. All were released (`visible_at` set) within the 120 s poll, and every stage
  row is `published`.
- The server re-encodes images: `shared/imageUploadWorker.mjs` runs `autoOrient()`. Message 432 is therefore stored
  upright, 1200×1600, with no orientation tag. A client that sees it sideways is rotating it itself.
- Each image is labelled in its pixels (kind, size and "TOP") so that stretching or rotation shows. They were left
  in place for android to delete.

## S1. Ethereal Verse Look Into, no profile pictures: cause found, no server fix

**Cause (one line):** Ethereal's only commenter has no picture of their own: their Verse seat stores the placeholder
`pfp = "/brand/default-avatar.png"`. The Look Into read returns it faithfully, so the default avatar shows. Every
commenter in Art.my and Cipher has a real picture stored. The reads, the shape and the client are the same everywhere.

Ethereal is "Miss.3thereal" (slug `ethereal`, template `aesthetic_club`, like Art.my and Cipher). It has no Verse DM
threads, so its Look Into is the work-discussion target, read through `listShowcaseDiscussion`
(`verseArch/recipes/showcaseRuntimeService.js:1841`). The deployed read was called inside the container, as each
Verse's owner:

| Verse | Works with comments | Field and shape | URL kind | What the URL answers |
|---|---|---|---|---|
| Ethereal | 2 (2 comments) | `author.avatar` `{mediaRef, rendition, src}` | relative `/brand/default-avatar.png` | app.rorasocial.com 200 image/png 11,628 B; api.rorasocial.com 404 |
| Art.my | 2 | same | Rora media `/media/v1/o/:token` | 200 image/jpeg, `public, max-age=604800, s-maxage=3600, immutable` |
| Cipher | 1 | same | Rora media `/media/v1/o/:token` | 200 image/jpeg, same policy |

- The client renders it correctly. `LookIntoWorkDiscussion.jsx:34` takes `author.avatar.src`, and `ProtectedAvatar`
  loads it. `platform/nativeMedia.js:34-36` keeps a root-relative `/brand/...` on the page's own origin (the web, or
  the app bundle, which ships `public/brand/default-avatar.png`). It is never sent to the API. The default avatar
  image is what shows.
- The seat (6.7 days old, not the Verse owner's, not a test account) belongs to a member who has a Main picture and
  real pictures in their other Showcase seats. Only 2 of 83 active seats store the placeholder.
- It was stored through a persona write: Verse profile writes accept relative URLs (`verseService.js:7142`,
  `normalizeChannelHubAccountUrl(…, { allowRelative: true })`). I did not find which client path submitted the
  default as a picture (see Unresolved).
- Showing the member's Main picture instead would contradict the persona rule ("a missing or withheld picture must
  never fall back to the viewer's Main profile", `LookIntoNativeConversation.jsx:216`). That is a product call.

## S2. Caching run

### Top 15 GET routes by requests (24 h, origin)

38,840 GETs, 2.51 GB. "Same" is the share of 200s whose size equals the previous answer to the same path and client:
a proxy for "nothing changed".

| # | Route | Req | Share | Bytes | Status | Same | What removes it |
|---|---|---|---|---|---|---|---|
| 1 | `/rora/main/calls/incoming` | 18,366 | 47.3% | 0.5 MB | 200 ×18,350 (A16 12,815 / iPhone 5,786) | 100% | **Doorbell**: a `call.incoming` event on the open realtime stream; stop the poll |
| 2 | `/rora/main/messages/threads` | 2,195 | 5.7% | 24.9 MB | 200 ×2,123, 4xx 72 | 96% | Doorbell (message events) + ETag + client cache |
| 3 | `/rora/main/content/counts` | 2,122 | 5.5% | 1.0 MB | 200 (a 30 s poll) | 98% | Doorbell (`verse.stats`, live since 2.2.19t) |
| 4 | `/rora/main/inbox/v2/unread-count` | 2,109 | 5.4% | 0.1 MB | 200 | 100% | Doorbell |
| 5 | `/media/v1/o/:token` | 1,600 | 4.1% | **2,209 MB** | 200 ×800, 206 ×649, 304 ×126 | 75% | Device cache: videos (imac I4); images already on the 2.2.19t store |
| 6 | `/rora/main/messages/unread-summary` | 1,509 | 3.9% | 0.3 MB | 200 | 100% | Doorbell |
| 7 | `/rora/main/settings` | 1,501 | 3.9% | 4.2 MB | 200 | 100% | ETag + client cache (resourceCache) |
| 8 | `/verses/:n/showcase/works/:n/image` | 1,041 | 2.7% | 90.6 MB | 200 ×1,032, **503 ×9**, never 304 | 94% | **Device cache** (server: see below) |
| 9 | `/rora/main/held-text` | 972 | 2.5% | 0.0 MB | 200 | 100% | Doorbell |
| 10 | `/rora/main/calls/active` | 694 | 1.8% | 0.0 MB | 200 | 100% | Doorbell (with #1) |
| 11 | `/rora/main/messages/look-into` | 687 | 1.8% | 4.1 MB | 200 | 99% | ETag + client cache |
| 12 | `/rora/main/verses/engagement` | 670 | 1.7% | 2.1 MB | 200 | 17% | Fine as is (answers change); doorbell for live counts |
| 13 | `/rora/main/messages/threads/:n` | 646 | 1.7% | 9.8 MB | 200 | 52% | Client cache: persisted DM history + an incremental read (android A4) |
| 14 | `/rora/main/messages/threads/:n/messages/:n/shared-post` | 425 | 1.1% | 1.4 MB | 200 ×350, **4xx ×75** | 95% | ETag + client cache per shared post |
| 15 | `/rora/main/calls/history` | 390 | 1.0% | 1.1 MB | 200 | 79% | ETag + client cache |

Already revalidating: `/rora/main/verses/metadata` (304 ×129 of 326), `/verses/:n/showcase/works/:n/discussion`
(304 ×156 of 174), `/verses/discover` (304 ×97 of 101). The realtime stream (`/rora/realtime/v1/stream`, 159
connections, about 11 min each) is already open on every app, so the doorbells need no new connection.

**By bytes:** `/media/v1/o` 2,209 MB (92.2%): videos are 718 requests and 2,083 MB (649 range 206s, 1,747 MB, about
2.7 MB each, plus 67 full 200s); images are 882 requests and 126 MB. Then work images 90.6 MB (3.8%), thread list
24.9 MB, `/rora/main/feed/joined-verses` 19.4 MB (111 reads at about 175 KB: client cache, android A4), thread
history 9.8 MB.

- Images, 24 h: 97 of 113 objects were fetched in full more than once (623 repeat 200s).
- Most of that was before the persistent store shipped: 613 image 200s before the 2.2.19t deploy (13:03Z), 120
  after.
- The A16 smoke window shows the store working: a DM's videos (`.mov`/`.mp4`, 9–11 MB) were re-streamed in full by
  range on every open (13:18, 13:20, 13:25). That is imac's I4.

### Profile ETag drift: cause found, no server-only fix

- **Live, deployed code, read-only:** `GET /rora/main/profile/28` read twice in a row (as 28), and `/profile/30` read
  twice (as 28): both second reads with the first tag → **304**. The body carries no per-request value (no trace id,
  no clock), so the tag is stable between reads.
- **What moves it with no edit:** `presence.status` and each listed friend's `friends.friends[].presenceStatus`.
  - Both are derived per request from `now − last_heartbeat_at` (`presenceContract.js:308-338`: active < 5 min,
    idle < 30, inactive < 60, then offline).
  - Every threshold crossed by the profile's owner or by any listed friend is a new tag.
  - New activity rows (`activity.*`) and library changes also change it, but those are real changes.
- **`lastActiveAt` does not drift: it is always `null`.** `buildAggregatedProfile` reads
  `presence.last_active_at`/`custom_status` (`profilePrivacy.js:303-305`), but `getPresence` returns camelCase
  `lastActiveAt`/`customStatus`. This is a latent bug: "last active" and custom status never reach the profile.
  Fixing it would add drift, so it is listed, not fixed.
- **Why it can't be stable server-side alone:** the client gets presence nowhere else.
  - The profile screen reads presence only from this body (`ProfileSection.jsx:4850, 4871, 5705`).
  - There is no Main presence topic on the realtime stream (only `verse.presence`).
  - `POST /rora/main/presence/batch` exists, but nothing on the profile calls it.
  - Leaving presence out of the tag, or out of the cached body, would show stale presence dots.
- **Two-lane fix:**
  - android: the profile reads `POST /presence/batch` for the owner and listed friends when it opens or refocuses
    (or listens for a presence doorbell);
  - then the server drops `presence` and `friends[].presenceStatus` from the profile body.

  The tag would then change only when the profile itself changes.

### First-launch profile images, 200 instead of 304 (A16 #2534): not the server or the edge

- The two images were 28's profile **background** and **banner**. Their objects were last written 80 days ago, and
  the stored eTag equals the served ETag (strong).
- Through the live edge, each answered **304** to `If-None-Match`, exact and `W/`, on Cloudflare HIT and on a forced
  MISS. The same held with the WebView's headers (`Origin: https://localhost`, the A16 UA, Sec-Fetch) and with
  `Cache-Control: max-age=0`. 24/24, plus 28 more images from the same window, all 304.
- The origin logs 200 with a body for these requests either way: on a MISS, Cloudflare fetches the full object
  unconditionally (our probes showed up at the origin as 200s with a body) and evaluates the client's condition
  itself. So the origin's 200s at 13:19:13 were edge fills, not answers to the device.
- **Cause (most likely, client-side, one time):** in 2.2.19t these two images moved from a CSS `url()` (a no-cors
  request with no Origin header) to the loader's credentialed CORS `fetch()` (`platform/nativeMedia.js:64-73`;
  android #2522). The response varies on `Origin, Range`, so the CSS-era cache entry did not match the new request.
  The WebView revalidated, and DevTools showed the result as a 200. From then on they come from the persistent store
  (cold start #2 = 0). Nothing to fix on the server: `Vary: Origin` is required, because the API reflects the
  allowed origin with credentials.

### Updates win over caches: shown, one gap fixed

- **A new pfp, banner or background is a new URL.** Each upload writes a new object under a new write-once name
  (`users/:id/<slot>/<ms>-<uuid>.<ext>` or `<uuid>.<ext>`, `upsert: false`; tests `list02PfpVersionedUrl`,
  `list02WriteOnceNames`). Nothing is overwritten, so nothing cached under the old URL can show the new picture.
- **A new Verse hero, background or banner is a new URL too:**
  - a new Resource (`/verses/:id/resources/:rid/content`, a new `rid`; `list02ResourceContentCache`);
  - or a new object under `verse/:id/…`;
  - or a stable operator key carrying a signed `v` (`mediaProjection.js` carries `v`).
- **Every read carrying the URL changes its ETag on the next request.** The revalidated reads (`/profile/:id`,
  `/friends`, `/verses/hub`, `/verses/joined`, `/verses/joined-list`, `/verses/likes`, `/verses/metadata`,
  `/verses/mine`) tag a hash of the exact bytes they send, and their handlers run in full on every request. No body
  cache sits in front of them. New test `list03ProfileEtag`:
  - two reads give the same tag, and the third read, sent with it, gets an empty 304;
  - a new pfp, banner, background or friend pfp gives a new URL, the old tag gets a 200, and the new tag a 304;
  - the presence states are the only fields that move with no edit.
- **Gap found and fixed (`mediaArch/verseListingVisuals.js`):**
  - The listing-picture gate (it lets a signed-in non-member see a listed Verse's pictures on cards) cached each
    Verse's current pictures for 30 s.
  - `forgetListingVisuals()` has no caller, so a new hero, background or banner was refused (404) to non-members for
    up to 30 s after the change, on every instance. A loader that remembers a 404 could keep the tile unavailable.
  - Now a miss on a cached list older than 1 s is read again once before refusing. A match costs nothing extra,
    refusals re-read at most once a second per Verse, and the rule is unchanged.
  - Test `list03ListingVisualUpdate` fails 3/4 without the fix.
  - A replaced (old) picture is still admitted until its entry expires (≤ 30 s), as before; its object's own state
    is read on every request.

### Not changed this turn: the biggest server-side image win (needs the coordinator's word)

`/verses/:id/showcase/works/:workId/image` (member route) answers `private, no-store`
(`verseArch/recipes/showcaseRoutes.js:104,114`).

- The Joined feed re-requests the same work images on every remount: the A16 window shows the same 8 URLs every
  40–70 s. That adds up to 1,041 requests and 90.6 MB a day for 56 URLs, never a 304.
- The public route already uses `private, no-cache` (Media safety M04.7: "keeps the cheap conditional request while
  every reuse re-runs the gate"). The streamer already forwards the Storage ETag and answers 304.
- Option A, one header: the member route to `private, no-cache`. 0-byte 304s instead of the bytes (about 90 MB a
  day), the gate still re-runs on every view, and a cover change is a new object, so it gets a new ETag.
- Option B, fewer requests: put the cover's resource id in the minted URL (`showcaseRuntimeService.js:591`,
  `contentDeliveryService.js:703`, `mainPostAccess.js:568`, `feedInteractionService.js:788`) and answer
  `private, max-age=86400, immutable` when it matches, as `/resources/:rid/content` does. This removes the requests
  too, and with them the session lookups behind S3.
- Not done here, because `private, no-store` on this route is pinned by `tests/mainFeedReliabilityContract.mjs:76`
  and `tests/delegatedImageClosure.liveproof.mjs:179`, and the request named only the profile ETag and first-launch
  items as fixes.

## S3. Joined feed "unavailable" (Art.my, Cipher): a server cause, counts

Media routes of those Verses today (00:00Z–20:32Z), origin:

| Verse | Route | Requests | 2xx | 304 | 4xx | 5xx | > 25 s | 30 s cuts |
|---|---|---|---|---|---|---|---|---|
| Art.my | `/showcase/works/:n/image` | 355 | 351 | 0 | 0 | **4** | 0 | 0 |
| Cipher | `/showcase/works/:n/image` | 176 | 173 | 0 | 0 | **3** | 0 | 0 |
| Ethereal | `/showcase/works/:n/image` | 276 | 274 | 0 | 0 | **2** | 0 | 0 |
| other Verses | `/showcase/works/:n/image` | 184 | 184 | 0 | 0 | 0 | 0 | 0 |
| Art.my | `/resources/:uuid/content` | 45 | 44 | 0 | 1 | 0 | 0 | 0 |
| all three | `/resources`, `/content-policy` | 41 | 28 | 13 | 0 | 0 | 0 | 0 |

- No timeouts over 10 s and no 30 s stream cuts anywhere.
- `/media/v1/o` today: 404 ×19 (removed or never-written objects) and 403 ×6 (12h), unrelated to these Verses' tiles.
- **All 9 work-image 5xx came in one burst, 19:52:22–23Z, on the iPhone:** 503 after 2.02 s (×5) and 3.01 s (×4),
  plus one 503 on `/rora/main/verses/engagement`.
- The app log names it: 10 × "Request stopped because a database dependency is unavailable", `dependency:
  postgres_session_store`.
- **Cause:** the session lookup that every authenticated request makes failed for that second. The protected
  session store (`roraArch/services/protectedSessionStore.js:124-131`: pool max 6, connect timeout 2 s, query
  timeout 3 s, idle close 30 s) could not get a connection within 2 s, and queued lookups hit the 3 s query timeout.
  Every image in flight got a 503, so those tiles showed "unavailable". They came back on the next remount, because
  the route is `no-store` and refetches.
- This recurs: **38 session-store failures in 24 h**, in 22 separate minutes (19:52 was the largest, 10).
- It is a transient stall on the database side, not pool size. Fresh connections from the API container measured
  p50 80 ms and max 118 ms (8 in sequence, 6 and 12 in parallel); queries took ≤ 30 ms.
- The data VPS logs were not checked: its host key is not in this server's known_hosts, and I did not bypass it.

## Tests

- `npx vitest run tests/list03ListingVisualUpdate.test.mjs tests/list03ProfileEtag.test.mjs` → 10/10 (4 + 6). The
  listing-visual test fails 3/4 against the original file.
- Together with `release2219kListingPictures`, `list02ResourceContentCache`, `mainBatch5R2VerseEngagement`,
  `list02MediaCaching`, `list02PfpVersionedUrl` and `list02WriteOnceNames` → **116/116, 8 files**.
- Environment: `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x`.
- Legal integrity `assertLegalArtifactIntegrity({ verifySources: true })` PASS. `verseListingVisuals.js` is not a
  bound file.

## Status

| Item | Status |
|---|---|
| S0 fixtures | Fixed: messages 429–433 sent and visible |
| S1 Ethereal pfp | Cause found (data: a placeholder stored as the seat's picture); no server bug |
| S2 ranking | Done (tables above) |
| S2 profile ETag | Stable between reads (live 304); presence drift can't be fixed server-only; two-lane plan |
| S2 first-launch 200 | Not server or edge (304 in every mode); one-time client transition |
| S2 updates win | Shown; listing-picture gap fixed (`7e09c997c`) |
| Work image `no-store` | Deferred to the coordinator (option A or B) |
| S3 | Server cause found (session-store stalls); not fixed (session infrastructure) |

## Unresolved

1. Work images `private, no-store` (S2): option A (header) or B (versioned + immutable); both need the two pinned
   tests updated. Coordinator's call.
2. Session-store stalls (S3): 38 a day, each a 503 for every request in flight.
   - Options: one retry of the session read on a connect/query timeout; keeping connections warm (longer idle
     timeout); finding the database-side stall on the data VPS.
   - The timeouts are environment knobs (`SESSION_DB_*`), which belong to the operator.
   - The store is auth infrastructure, so this needs the owner's word.
3. Profile presence: android reads presence separately, then the server drops it from the cached body (two lanes).
4. `presence.lastActiveAt`/`customStatus` always null on the profile (a snake/camel mismatch,
   `profilePrivacy.js:303-305`). Product decision: fixing it shows "last active" and adds drift.
5. S1: which client path saved `/brand/default-avatar.png` as a Verse persona picture. Optionally the server could
   store `""` instead of the placeholder (same display).
6. `shared-post` reads: 75 4xx out of 425. Not investigated, out of this list's scope.
