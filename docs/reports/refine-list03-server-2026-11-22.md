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

---

# Part 2 (request #2542, the owner's calls on part 1's open points)

Same branch. Commits:
- `0ef0e471d`: the calls and held-text doorbells;
- `23d6a58e5`: versioned work images;
- `eb1bae5a5`: the session store;
- `f1c2a15c1`: ETags on four reads;
- `7e0933db8`: placeholder pictures;
- `c0ea8f70f`: legal re-record.

No migration, no deploy and no environment change. Production was only read, through a temporary key
(`rora-l03b-ops`) that was removed afterwards, and scripts in `/tmp/l03b`, deleted afterwards.

## 1. Member work images, option B: FIXED

- **The URL:** `verseArch/recipes/showcaseWorkImagePath.js` mints the member gate path with the work's cover Resource:
  `/verses/:verseId/showcase/works/:workId/image?v=<coverResourceId>`. All four minting sites use it: the wall
  projection (`showcaseRuntimeService.js`), the Joined feed (`contentDeliveryService.js`), shared-post cards
  (`mainPostAccess.js`) and shares (`feedInteractionService.js`).
- **Why the URL is stable:** a Resource's object is written once at creation and never replaced, so the URL always
  means the same bytes, and a new cover is a new Resource, so a new URL.
- **Headers** (`showcaseRoutes.js` `memberWorkImageCache`, the DM-media rule):

  | Request | Cache-Control |
  |---|---|
  | `?v=` = the current cover, write-once name, no restriction | `private, max-age=86400, immutable` |
  | no `v` | `private, no-store` |
  | a stale `v` (the cover changed) | `private, no-store` (the current bytes, not kept) |
  | a restricted object, or a restriction read that fails | `private, no-store` |
  | a name that is not write-once | `private, no-store` |

  Never a shared cache. The gate (Verse, visibility, moderation) runs on every request that reaches the API. The public
  route is unchanged (`private, no-cache`).
- **Live, read-only:** 149 works have a cover; 149 of the covers are write-once, active and clean, and 0 are restricted.
  So every versioned URL will be kept on the device.
- **Readers of the path:** the three readers that swap the path for a message-bound cover (`mainPostAccess.js`,
  `contentDeliveryService.js`, `shareArch/previewModel.js`) now match the versioned form (`MEMBER_WORK_IMAGE_PATH_RE`).
  The frontend's `attachmentTransfer.js` already allows `v`.
- **The two contract tests, updated with the reason:**
  - `tests/mainFeedReliabilityContract.mjs`: the unversioned path stays `no-store`; six versioned cases were added, and
    the streamer gets the same policy.
  - `tests/delegatedImageClosure.liveproof.mjs` §1.4/§1.4b: the same rule on the live gate. It needs the live
    database, so it was not run here.

## 2. Session-store stalls: FIXED in code; the cause is in front of Postgres

**Cause.** The database is not where the stall is (live, read-only):
- `pg_stat_statements`: the session lookup averages 0.03 ms with a worst case of 3.3 ms over 89,984 calls; the
  upsert's worst case is 13.6 ms.
- The table is 616 kB with 33 live rows, autovacuumed 12,311 times, and no locks were waiting.
- 0 deadlocks, and 7 requested checkpoints against 23,784 timed ones.
- The session store reaches Postgres through Supavisor, the pooler (port 6543, same host as `DATABASE_URL`,
  `sslmode=disable`). Supavisor holds 3 server connections for the `rora_session_store` role.
- 40 fresh connects from the API container: p50 79 ms, max 131 ms.

So the 503s were the pooler or network path stalling for 2–3 s. That is a connect timeout at 2.0 s, and a query
waiting behind it at 3.0 s, while every query that reached Postgres ran in milliseconds. The pooler's own logs are on
the data VPS, whose host key this server does not hold, so I did not read them.

**Fix (`roraArch/services/protectedSessionStore.js`), with no env change:**
- One retry on a node-postgres connect or query timeout (`isPoolTimeout`), for statements that are safe to run twice:
  the lookups, and the UPDATE-only writes (`touch`, and a write for a session that was read). An UPDATE can never
  bring back a row a sign-out or a revocation deleted.
- The INSERT of a new session is never retried: a lost first INSERT followed by a sign-out could be resurrected.
- A second failure is returned as before, so a lookup that cannot be made still refuses the request. No session is
  ever granted by the retry.
- Pool `min: 2`, opened at start, never closed while idle, with TCP keepalive. A burst after a quiet minute therefore
  no longer opens new connections through the pooler.
- Each retry logs `session_query_retry` (warn), so the next 24 h show how often it fires.

**Optional env change (the owner's):** if stalls of over 2 s keep showing after this, raise
`SESSION_DB_CONNECTION_TIMEOUT_MS` from 2000 (unset) to 5000. Separately, `SESSION_DATABASE_URL` connects with
`sslmode=disable`: whether that link is private (a tunnel) or the public internet is worth confirming.

**Tests:**
- `tests/list03SessionStoreRetry.test.mjs`, 7/7:
  - a connect or query timeout once leads to a retry, and the session is found;
  - two timeouts are an error and never a session, with no third try;
  - a non-timeout error is not retried;
  - a missing session after a retry is still none;
  - UPDATE-only writes are retried; a new session's INSERT is not.
- `tests/protectedSessionStore.pgproof.mjs` on disposable Postgres with the real pool (warm start, `min`,
  keepalive): 16/16.

## 3. Poll → doorbell: FIXED

**Calls contract** (`realtimeArch/realtimeContract.js`, android consumes it next):
- **Topic:** `calls.incoming`. Self-scoped, no parameter, and any signed-in account may subscribe (`POST
  /rora/realtime/v1/subscriptions` `{ topics: ["calls.incoming"] }`).
- **Frame:** `ev` `{ topic: "calls.incoming", event: "calls.incoming.changed", at, data: { callId, threadId, state } }`.
  - `callId` and `threadId` are strings (typed `|null` for the future; never null today).
  - `state` is `CALL_STATE`: `ringing | waiting | answered | ended`, the call's lifecycle state after the change,
    exactly as the reads report it.
- **When, and to whom:**
  - a new ring (`POST /calls/create`, a new call): the thread's other members only; never the caller, never anyone
    else;
  - answer (`/calls/join`), cancel or hang-up (`/calls/end`), a leave that ends the call, a lazy expiry seen by any
    read, a miss (the 90 s unanswered deadline, in the maintenance RPC), or the provider ending the call: every member
    of the thread, the caller included.
  - Every recipient passes the gates of `GET /calls/incoming`: thread membership, the contact boundary (blocks) and the
    minor rule. A member who may not see the call gets nothing.
- **Client:** on the event, reread `GET /rora/main/calls/incoming`, and `GET /calls/active?threadId=…` for an open
  thread. It is a doorbell, so never render from the payload alone. A dropped event costs no more than today's poll
  interval, so keep a slow safety poll and reread on stream resync.
- **Scope:** Main calls only (the scope `/calls/incoming` covers).
  - Decline: the app's "decline" is a local dismiss today (no server call), so nothing rings. A decline sent as
    `/calls/end` rings like a cancel.
  - Installed builds don't subscribe and keep polling, unaffected.
- **Where it's emitted:** every lifecycle transition in `callService.js` goes through `transitionCallAnnounced` (it
  rings when the RPC reports `changed`). Ring start is in `createCall`. The maintenance tick reads Main calls that
  ended in the last 30 s only when its RPCs did work, and de-duplicates against what a request already rang.
- **Test:** `tests/list03CallsDoorbell.test.mjs`, 9/9. A ring gives exactly 1 event to the callee and 0 to the caller
  and 0 to anyone else; a blocked pair is refused at create, with no event; a block after the ring means the callee
  isn't told of the end. Answer, cancel and miss each ring once (the second sweep doesn't repeat), and an idle tick
  reads and rings nothing.

**Held texts: yes, it was cheap.** Every moderation outcome (released, refused, release_failed, expired, unresolved)
reaches the sender through `heldTextService.notifySender`, which now rings:
- topic `held.text` (self-scoped), event `held.text.changed`;
- `data: { heldId (uuid string), state }`, to the sender only;
- the client rereads `GET /rora/main/held-text`.
- A notice the job re-sends rings again (a reread is harmless). The sender's own withdraw does not ring.
- Test: `tests/list03HeldTextDoorbell.test.mjs`, 3/3.

## 4. ETags on four reads: FIXED

Body stability, live, through the deployed handlers as 28, three reads 2 s apart:

| Route | Body between reads | Drifting field |
|---|---|---|
| `GET /rora/main/messages/threads` | identical (1→2); 2→3 changed with real activity in thread 2 | none |
| `GET /rora/main/settings` | identical | none |
| `GET /rora/main/messages/look-into` | identical | none |
| `GET …/messages/:messageId/shared-post` | differed | `packet.meta.packetBuiltAt` (a per-request build time; no client reads it) |

- The first three get `revalidatedJson`.
- The shared-post read gets `revalidatedJsonWithout("packet.meta.packetBuiltAt")`. The middleware now accepts a dotted
  path and copies only the objects on it.
- Before, all four answered `private, no-store` with Express's weak tag, so a device never revalidated.

**200 → 304, live.** This branch's middleware was uploaded and put in front of the deployed handlers, on production
data, as 28:

| Route | 1st | Cache-Control | Tag | 2nd with the tag |
|---|---|---|---|---|
| threads | 200, 12,757 B | `private, no-cache` | strong | **304**, 0 B |
| settings | 200, 3,326 B | `private, no-cache` | strong | **304**, 0 B |
| look-into | 200, 8,860 B | `private, no-cache` | strong | **304**, 0 B |
| shared-post | 200, 4,623 B (was 4,666) | `private, no-cache` | strong | **304**, 0 B |

Test: `tests/list03RevalidatedReads.test.mjs`, 4/4 (the routing table, stable → 304, changed → a new tag, the nested
drop without mutation, errors untouched).

## 5. Placeholder pictures: FIXED

- **Live census** of stored placeholder pictures (read-only; only placeholder values are printed):

  | Placeholder | Persona seats | Main profiles |
  |---|---|---|
  | the retired Pinterest default | 20 (all active) | 9 |
  | `/brand/default-avatar.png` | 2 | 1 |

  The 20 persona seats also meant a few persona reads handed viewers' devices a Pinterest hotlink.
- **Ethereal's seat is another account's** (not 28, not 30).
- **The fix:**
  - `isPlaceholderPicture` / `personaPicture` (`roraArch/contracts/profileDefaults.js`): the local default path
    (relative or on any origin) and the retired URL.
  - `toProfileMediaDescriptor` treats a placeholder as ABSENT. That covers the roster, the Showcase and Reader
    discussion `author.avatar` (the Ethereal Look Into read), channel-hub members, comments and profile documents.
  - `personaPicture(...)` is applied to the Look Into reads (`lookIntoService.js`, 4 sites;
    `lookIntoCommunicationService.js`), Verse persona reads (`verseService.js` 3 sites plus channel-hub accounts;
    `verseModel.js` 2), DM activity, the tracker owner, recommendations and the Reader runtime.
  - All of them answer `null`, which clients draw as their own default.
  - No row is rewritten.
- **Main profile pictures are unchanged:** `resolveProfilePicture` keeps handing out the documented local default, so
  frozen phone surfaces see no change.
- **Test:** `tests/list03PlaceholderPicture.test.mjs`, 4/4.

## Tests (part 2)

- The new list03 files: 9 + 3 + 7 + 4 + 4 = 27/27.
- Call and realtime suites (13 files): 177/177. `tests/realtimeGateway.contract.mjs`: 33/33.
- Held-text suites with the doorbell (9 files): 138/138.
- Share and wall suites: 42/42. `tests/mainFeedReliabilityContract.mjs`: ok.
- `tests/showcaseCanonicalRuntimeContract.mjs`: 35/36. The 1 failure is the composer check, which reads
  `ShowcaseComposer.jsx`, a frontend file this branch does not change.
- Every suite importing a file changed for item 5 (96 files): 2,067/2,067 tests. One file,
  `legalR17Correction.test.mjs`, cannot load: it reads a `docs/reports` file this sparse worktree doesn't hold.
- `tests/protectedSessionStore.pgproof.mjs` (disposable Postgres): 16/16.
- Legal integrity PASS, with 8 bound files re-recorded.

## Unresolved (part 2)

1. The calls doorbell covers Main calls only, and a decline is client-local, so it can't ring. A server decline
   action would be new scope.
2. Session store: the pooler-side stall itself is unconfirmed without the Supavisor logs on the data VPS. The optional
   env change (`SESSION_DB_CONNECTION_TIMEOUT_MS=5000`) and the `sslmode=disable` link are the owner's.
3. The doorbells need android's client to subscribe; the polls stay until it does.
4. With more than one API instance, a miss could ring once per instance (the de-duplication is per process). The
   doorbell tolerates that.

---

# Part 3 (request #2552)

Same branch: `df01217a8` (the `/me` fix), plus this report. No migration, no deploy, no env change, no legal text
changed. Production was touched only to delete the five fixture messages (temporary key `rora-l03c-ops`, removed
afterwards; scratch files in `/tmp/l03c`, deleted).

## 1. Fixtures unsent: DONE

Account 30 deleted messages 429, 430, 431, 432 and 433 in thread 2. Each went through the deployed `DELETE
/rora/main/messages/:messageId { threadId: "2" }` (localhost app inside the API container, in-memory session for
30). Each answered 200 `{ message, deleted, messageId }`. Before: 5 rows, thread 2, sender 30. After: 0 rows.

## 2. A stale picture in `/me`: FIXED

**Cause.** `GET /me` answers `req.session.user`, the session's copy of the account. It is written at sign-in
(`buildSessionUser`) and by that device's own `POST /updateProfile` (`identityService.js:615`). A held picture is
published later by the release worker, which updates `user_profiles`, but no session is told. A change made on another
device never reaches this device's session either, so the copy stayed stale until a new sign-in. The same copy also
feeds:
- a like's actor picture (`feedService.js:228`, stored in the notification);
- the author on new-post and comment answers (`mainContentService.js`);
- friend-request notices (`socialService.js`);
- the call display name (`callService.js:508`).

The codebase had already met this once, for persona creation (`identityModel.liveProfilePictures`, 2.2.19e).

**Fix: read the live row, the cheaper option that is always right.**
- `validateSessionUser` (`roraArch/contracts/sessionGuard.js`) now reads the profile row
  (`identityModel.liveIdentityProfile`) in parallel with the account row it already reads.
- It refreshes the session copy's `pfp`, `banner`, `backgroundImage`, `name` and `username` when they differ.
- `/me` validates without the cache, so it is current on every call. Every other authenticated request refreshes the
  copy at most once per 15 s window, so the stored notifications and replies above carry the current picture too.
- Cost: one single-row read beside the existing one, and no added latency.
- Refreshing on publish was rejected: it would have to find and re-seal every session row of the account, on every
  release path.
- Display only. A missing account is still a 401, and a profile read that fails keeps the session's copy and decides
  nothing. Unchanged values leave the session unmodified (no extra session write).
- `sessionGuard.js` is legally bound and was re-recorded; legal integrity PASS.

**Tests:**
- `tests/list03MeLiveIdentity.test.mjs`, 4/4, through the real `/me` route:
  - a picture held, then published: the next `/me` returns the new URL, plus the new banner and background, and the
    session copy itself carries it;
  - a name or username changed elsewhere reaches `/me`;
  - unchanged values: no write; a failed profile read keeps the copy and still answers 200;
  - a missing account is a 401.
- Every suite that touches the session guard, `requireAuth` or `identityModel` (62 files): 1,271/1,271.

## 3. Privacy text: does r17 cover message content kept on the device? Not clearly

The served record is `privacy:2026-11-21.r17` (`shared/legal/release.json` `intendedSelection`, effective 2026-12-02).
Its nearest line is §p9 "Cookies, browser storage and device choices", paragraph 1:

> "Browser storage can also keep interface preferences, navigation state, your selected Verse or persona, drafts,
> recent searches, interaction state and feature caches. Some of it is shared across tabs; some lasts until the tab
> closes, you clear it or the feature replaces it."

- "Feature caches" is generic. It does not tell a reader that the text of their conversations, and pictures and
  videos they opened, are copied onto the device.
- Elsewhere, §p12 "International processing and security" stresses that direct-message text is stored encrypted on
  Rora's servers.
- The device copies are kept per account and cleared on sign-out, which r17 also does not say.
- So the record does not clearly cover it.

**Draft for the owner** (one sentence, for §p9 paragraph 1, after "…feature caches."). Not applied:

> "Rora can also keep, on your device, a copy of your recent conversations (the newest 50 messages of your 30 most
> recent ones) and of pictures and videos you have opened, so they show quickly and without a connection; these copies
> are kept separately for each account and removed when you sign out of that account there."

It also covers the persistent media store shipped in 2.2.19t (images per account, cleared at sign-out). If the owner
approves, it needs a new privacy record (r18), its hash in `release.json`, and the legal release steps; none of that
was done here.

## Unresolved (part 3)

1. The privacy sentence awaits the owner's approval (and then an r18 release).
2. Before the sentence is final, confirm with android whether the website, and not only the app, keeps the
   conversation copy. The draft says "on your device", which is true either way.
