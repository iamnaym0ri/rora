# How hard the server and database work (#3009, 16 Dec 2026)

Read-only. Nothing was changed on production, the data host or origin. No statistics were reset, and z.20 was not resumed.
Every number is marked **M** (measured), **D** (derived from measurements) or **E** (estimated).

## Answer
1. **Proven: the API waits on serial database round trips.** A tap makes 2 to 69 database calls, and 1 to 36 of them run
   one after another. Each trip from Railway to the data host costs about 32 ms. That waiting is 68-100 % of the response
   time on every route measured. Postgres itself works for under 140 ms per request (D), under 70 ms on most routes.
2. **Proven: background loops make almost all the database traffic.** About 97 % of the calls (E) come from loops, about
   3 % from people. With nobody online the API still makes about 409 calls a minute (M).
3. **But the loops are not what makes reads slow.** The host is 9-12 % busy (M), and Postgres uses about 1.5 % of one core
   (M). Reads are slow because of distance times the number of serial steps.
4. **Found on the way, harmful: the CDN purge has failed on every attempt since at least 9 Dec 01:40Z** (part 5).

## 1. Round trips per request
**Method.** The real `server.js` at `server/refine` (b13147f1f; its request code is what production runs, plus three
unreleased worker and observer fixes) ran on the dev server against a disposable Postgres 17. That database held
production's schema, PostgREST 14.12 (production's version), Redis and synthetic rows for account 28, sized from
production row counts. A preload counted every `fetch`, `pg` and Redis call per request. No production rows were copied.
- **Request ids could not be matched to the gateway log:** Envoy logs no headers, only whole seconds, and keeps about 4 hours.
- **The bench issues production's SQL:** 79-100 % of its statements match production's `pg_stat_statements` text.
- **Serial steps** = the longest chain of calls that do not overlap. Cross-check: adding 100 ms to every call made each
  request 1.0-1.1 x that many times 100 ms slower.
- **Warm** = the session was used seconds ago. **Cold** = first request after a minute or more, which adds 3-4 steps of
  session and account checks.

3 runs each, medians; warm / cold:

| Route | DB calls (M) | Serial steps (M) | Postgres time, sum ms (D) | Bench at 32 ms a trip, ms (M) | Production p50, ms (M, requests) |
|---|---|---|---|---|---|
| inbox/v2/unread-count | 31 / 36 | 14 / 18 | 80 / 64 | 598 / 649 | 847 (1,481) |
| inbox/v2 | 49 / 54 | 20 / 24 | 20 / 66 | 792 / 936 | 961 (24) |
| messages/unread-summary | 26 / 31 | 6 / 10 | 15 / 17 | 219 / 388 | 438 (192) |
| messages/threads | 17 / 22 | 14 / 18 | 8 / 17 | 520 / 614 | 627 (107) |
| one thread | 15 / 20 | 12 / 16 | 24 / 20 | 493 / 609 | 351 (5) |
| feed/joined-verses | 60 / 65 | 32 / 36 | 138 / 136 | 1,310 / 1,453 | 1,705 (27) |
| verses/hub | 39 / 44 | 21 / 25 | 33 / 34 | 787 / 928 | 1,062 (12) |
| profile/:id | 64 / 69 | 20 / 24 | 12 / 13 | 714 / 903 | 1,044 (22) |
| verses/engagement | 21 / 26 | 7 / 11 | 5 / 7 | 245 / 397 | 291 (413) |
| calls/incoming | 7 / 12 | 4 / 7 | 1 / 2 | 147 / 282 | 189 (181) |
| me | 2 / 4 | 1 / 4 | 0.2 / 1.5 | 88 / 123 | 123 (58) |
| settings | 9 / 14 | 5 / 9 | 1 / 2 | 192 / 316 | 262 (52) |

- "Postgres time" is each statement's production mean times its calls on the bench.
- Production p50 is Railway's upstream time, 9 Dec 01:20Z to 16 Dec 01:20Z.
- The API answers `OPTIONS` in 1-4 ms (M), so Node itself is not the wait.
- **`verses/hub`** reads every post of the four built-in Verses (about 5,250 rows) in six serial pages of 1,000 to count them.
- **`unread-count`** runs the whole inbox snapshot (51 ms in Postgres, 29 KB here) and the visibility checks, then returns
  62 bytes. 1,267 of its 1,481 requests came from a browser left open, polling every 60 s, always cold.
- **`joined-verses`** runs its visibility chain three times in one request.

**Round-trip time**

| Path | p50 | p95 | Basis |
|---|---|---|---|
| Railway -> data host (PostgREST, one-row read) | 32 ms | 61 ms | M: the API's own probe, 2,015 samples in 7 days (includes about 3 ms of PostgREST and Postgres) |
| Railway -> Postgres pooler (session read) | about 60 ms | at most about 115 ms | D: `/health` (10,101 samples, p50 102, p95 146) minus the PostgREST trip and Redis |

Nothing records the pooler trip directly. A direct figure needs a timer in the API or a command in its container.

## 2. Who uses the database
**Windows.** Gateway log: 15 Dec 21:10Z to 16 Dec 01:42Z (273 min, all it keeps; effectively nobody online).
`pg_stat_statements` (already on): since 6 Dec 19:06Z, 9.3 days.

**Gateway requests since 6 Dec: 5,746,000, about 620,000 a day (M).** People caused about 17,000 a day, 2.8 % (E: 7 days
of requests x the cold call counts above, 12 calls assumed for routes not measured).

Split of the 273-minute window (M; 111,688 requests, 409 a minute):

| Who | Interval | Calls per tick | Per minute | Share |
|---|---|---|---|---|
| Call lifecycle loop | 1 s | 3 | 180 | 44 % |
| Push dispatcher (own service) | 5 s | 5 | 62 | 15 % |
| Essential workers (retention, deletion, holds) | 60 s nominal, really about 2 min | about 93 | 47 | 11 % |
| Media cleanup | 15 s | about 10 | 41 | 10 % |
| Post publication events | 2 s | 1 | 30 | 7 % |
| Observer, automation, probes | 5 min | about 110 | 22 | 5-6 % |
| Config poller 30 s, drift check 15 min, attachment cleanup 5 min | mixed | mixed | 19 | 5 % |
| Database outage alert (20 s) and the uptime checker's `/health` (60 s) | mixed | 1 | 4 | 1 % |
| Media safety drainer | 15 s | 1 | 4 | 1 % |
| User requests | - | - | under 1 | under 0.2 % |

- Small call names were assigned to a loop by how often they ran, so shares are good to about 1 point.
- **Bytes:** 158 MB in the window, 95 % of it the observer group (M). `platform_observations` reads were over half. At that
  rate it is about 5.8 GB a week (E), so the 8.6 GB you saw is mostly the observer, not people.
- **Uptime checks** also write about 6 rows a minute straight into Postgres, not through the gateway.

**Postgres time since 6 Dec: 11,910 s (M).** All statements together are about 1.5 % of one core.

| # | By total time | s | calls | mean ms | By calls | calls |
|---|---|---|---|---|---|---|
| 1 | **Envoy health check: full API description, every 5 s** | 6,315 | 156,487 | 40 | PostgREST `set_config` | 5,746,379 |
| 2 | `platform_observations` read (observer) | 1,743 | 5,333 | 327 | `drain_call_webhooks_v2` | 799,924 |
| 3 | `push_find_recoverable_events_v1` | 272 | 160,032 | 1.7 | `expire_unanswered_calls_v2` | 799,920 |
| 4 | `inbox_conversation_snapshot_v2` | 253 | 4,910 | 51.5 | `call_sessions` read | 799,915 |
| 5 | PostgREST `set_config` | 229 | 5,746,379 | 0.04 | `claim_post_publication_events_v1` | 393,943 |
| 6 | `platform_observations` insert | 209 | 2,668 | 78 | `essential_worker_v1` (claim) | 240,120 |
| 7 | `expire_unanswered_calls_v2` | 178 | 799,920 | 0.22 | `claim_main_message_notifications_v1` | 160,036 |
| 8 | `prune_legal_expired_records_v1` | 169 | 6,671 | 25 | `push_reclaim_expired_leases_v1` | 160,032 |
| 9 | `drain_call_webhooks_v2` | 147 | 799,924 | 0.18 | `push_find_recoverable_events_v1` | 160,032 |
| 10 | `media_cache_runtime_ready_v1` | 139 | 54,990 | 2.5 | `push_expire_deliveries_v1` | 160,031 |
| 11 | `essential_worker_v1` (claim) | 129 | 240,120 | 0.54 | `push_claim_deliveries_v1` | 160,030 |
| 12 | `claim_post_publication_events_v1` | 124 | 393,943 | 0.31 | Supavisor `NOTIFY` | 159,930 |
| 13 | `control_plane_postgres_stats` | 108 | 2,662 | 41 | Realtime `NOTIFY` | 159,928 |
| 14 | `uptime_record_check_v1` | 107 | 79,400 | 1.4 | Envoy health check (4 statements each) | 156,487 |
| 15 | `claim_main_message_notifications_v1` | 99 | 160,036 | 0.62 | `essential_worker_v1` (finish) | 120,142 |

- Row 1 adds the health check's four statements. It goes straight to PostgREST, so it is not in the gateway counts. It
  is **53 % of all Postgres time**.
- User requests take about 1-2 % of Postgres time (E).
- **Host CPU** (4 cores, 8-15 Dec, M): 8.7-11.6 % on a daily average, highest 10-minute average 23.7 %. Waiting for disk: 0.05 %.
- **Cache hit ratio** (M): 81.8 %. About 98 % of the misses are the one observer read above.

## 3. Same-host estimate
Estimate only; nothing is planned. Total - serial steps x (32 ms now - 4 ms local). A small read took 3.1 ms on the bench, and
1 ms is added for the gateway. Where the formula falls below what the bench took with a local database, the bench figure is used.

| Route | Now, p50 ms (M) | Steps used | Waiting on trips (D) | Same host, ms (E) |
|---|---|---|---|---|
| unread-count | 847 | 18 cold | 68 % | 340 |
| inbox/v2 | 961 | 24 cold | 80 % | 290 |
| unread-summary | 438 | 10 cold | 73 % | 160 |
| threads | 627 | 18 cold | 92 % | 125 |
| one thread | 351 (5 requests) | 12 warm | about all | 110 (bench) |
| joined-verses | 1,705 | 36 cold | 68 % | 700 |
| verses/hub | 1,062 | 25 cold | 75 % | 360 |
| profile/:id | 1,044 | 24 cold | 74 % | 370 |
| engagement | 291 | 7 warm | 77 % | 95 |
| calls/incoming | 189 | 4 warm | 68 % | 75 |
| me | 123 | 4 cold | about all | 35 (bench) |
| settings | 262 | 9 cold | about all | 50 (bench) |

Warm or cold is whichever bench figure is nearer to production. With a local database the bench took 33-204 ms cold (M), so
the larger estimates are probably high.

## 4. Media
- **Yes, every image and video byte passes through Node** (code): `mediaArch/storageObjectStream.js` streams data host ->
  Railway -> Cloudflare -> device. Ranges are passed on, and nothing is resized.
- **CDN against API share: cannot be told from here.** Cloudflare's hit counts need its dashboard, and no analytics
  credential is held for this. The API side (M): 250 media requests in 7 days, 74 MB; the main media route's median is 553 ms. The edge does
  cache: 3 of 3 public images answered a miss, then a hit.
- **Largest images served: no smaller version existed for any of them.** Stored bytes equal sent bytes in the 40 largest
  `/media/v1/o` files (M). Only Channel Hub profile pictures have a renditions route.

| # | Kind | Pixels | KB | Times served by the API |
|---|---|---|---|---|
| 1 | Verse resource, animated webp | 540 x 225 | 7,745 | 1 |
| 2 | Verse resource, animated webp | 540 x 360 | 5,542 | 1 |
| 3 | Design search, gif | 498 x 281 | 4,594 | 1 |
| 4 | Design search, animated webp | 750 x 422 | 3,251 | 1 |
| 5 | Design search, animated webp | 400 x 224 | 3,225 | 1 |
| 6 | Verse resource, png | 1536 x 1024 | 1,851 | 5 |
| 7 | Verse resource, gif | 500 x 234 | 1,788 | 1 |
| 8 | Message photo, jpg | 4000 x 2240 | 1,605 | 1 |
| 9 | Verse resource, png | 1600 x 720 | 1,388 | 4 |
| 10 | Verse resource, gif | 500 x 278 | 1,309 | 1 |

One showcase image (1,458 KB) belongs between 8 and 9. Its pixels were not read, because it uses another route.
Profile pictures are also served whole, up to 2048 x 2048 (503 KB).

## 5. Seen on the way
- **`CDN purge will retry` and `Media cleanup retry required`: harmful.** Cloudflare refuses or never completes every purge, so
  the loop retries every 75 s and the second line repeats every 15 s (about 1,150 errors and 4,600 warnings a day).
  - **Since when:** the last purge known to have worked was on 6 Dec 19:22Z (my test object closed). It was already failing at the oldest log
    line available, 9 Dec 01:40Z, and no success has been logged since.
  - **Effect:** 402 media changes are waiting. A picture that was removed, hidden or made private can stay in the CDN for up to 1 hour
    instead of about 15-20 seconds. A device keeps its own copy for up to 7 days either way. No file deletion is stuck (0 open).
  - **Cause: not known.** The code hides Cloudflare's answer on purpose. The purge token is the first thing to check, and that
    is an environment variable, so it is the owner's.
- **`legal/catalog` is 2.2 MB per request:** 40 requests made 87 of the 236 MB the API sent in 7 days (M).

## Not done, and limits
- The pooler round trip is derived, and the CDN share is missing (reasons above).
- No 24-hour gateway log exists, so the per-loop split covers 273 quiet minutes. The 9-day totals agree with it.
- The bench used synthetic rows. Real content can add pages, which may explain why production runs 14-31 % slower than
  the bench on the heavy routes.
- The disposable stack, the local app and the raw log extracts were removed.

Evidence (aggregates and the harness, no identities): `docs/reports/workload-measure-2026-12-16/`.
