# REFINEMENT List 02, server part (2026-11-21)

Branch `server/refine`, from origin/main `1c6bdde4f` (release 2.2.19q receipt). Nothing merged, nothing deployed,
no migration, no environment or Cloudflare change.

| Item | Status | Commit |
|---|---|---|
| S1 live post stats in every Verse | **fixed** (new topic, every writer wired, tests) | `9e62c53fc` |
| S2 caching (media + semi-permanent JSON) | **fixed** server side; Cloudflare needs no rule change | `eb6956c69` |
| S3 Showcase comment avatar | **audit mismatch**: server already consistent; test added; client candidate named | `5c25a69d5` |
| S4 unsend leaves an unread signal | **fixed** (server cause) | `5c25a69d5` |
| S5 UpcomingPolicy test pin | **fixed** (follows the catalog) | `bb79bbe19` |
| Legal bindings for the 12 bound files changed | re-recorded, integrity PASS | `bcce59e17` |

## S1. `verse.stats:<verseId>` / `verse.stats.changed`

Contract: `backend-logic/realtimeArch/realtimeContract.js` (comment block "REFINEMENT List 02 S1", `EVENT.VERSE_STATS_CHANGED`,
`TOPIC.VERSE_STATS`, shape `verse.stats:<verseId>`).

Payload: `{ verseId, postId, surface, counts? }`
- `verseId`, `postId`: strings. `surface`: `showcase_work` | `reader_work` | `verse_post`.
- `counts` (absolute; keys are the engagement object's member names, each value = `engagement.<key>.count`):
  `stars` (Showcase), `likes` (other recipes), `comments`, `views`, `saves` (Reader saves; board saves on other
  recipes), `shares` (only when the Verse offers sharing). A `verse_post` read names them `like_count`,
  `comment_count`, `view_count`, `save_count`, `share_count`.
- A key is present only when it is the same for every viewer: `views`, `shares` and board `saves` always (the post's
  own counters); `stars`/`likes`/`comments`/Reader `saves` only while none of the people behind them is in a block
  (the engagement read, `post_engagement_v2`, drops a blocked person's like, comment or save from the other side).
  Absent key = re-read that post. `counts` absent = read failed or nothing qualifies. Never a "by me" flag or a person.
- Never on `verse.feed:<id>`.

Who may subscribe: the `verse.feed` audience (`realtimeTopics.js`: `[TOPIC.VERSE_STATS]: authorizeVerseFeed`), i.e. the
Verse is active and the caller is its owner or an active member with a canonical role. That is who may read a Verse's
posts in the app (the Showcase and Reader runtimes require active membership; the signed-out public wall has no stream).

Writers (all call `signalVersePostStats` after the commit, `realtimeArch/verseStatsSignal.js`, a no-op when the gateway is off):
- likes/stars and comments create/edit/delete on every route (Verse, Showcase, Reader, Joined feed, Main content):
  `roraArch/services/postMutationCounts.js` (every such writer answers through `withPostMutationCounts`);
- views: `shared/sharedModels.js` `recordPostView` (the one `record_post_view` wrapper; only a counted view);
- shares: `feedInteractionService.js` (in-app share, external share), `shareArch/shareModel.js` (public link opens);
- saves: `readerRuntimeService.js` `setReaderWorkSaved`, `savedContentService.js` (Reader unsave from Main),
  `verseModel.js` `_syncPostSaveCount` (board saves);
- moderation decisions on a comment: `moderationArch/moderation/repository.js` (upsert, update, automated update).

Coalescing (`roraArch/services/verseStatsEvents.js`): per post, the first signal arms a 1 s timer, later ones are absorbed,
the event is built when it fires (so it carries the values then); a signal during the build arms the next window. At
most one event per post per second per API instance. Only posts members are listed are announced (`visibleToMembers`,
held/removed posts are absent from the no-viewer read).

## S2. Caching

"Versioned" = the URL names bytes that can never change:
1. a write-once object: every upload path stores `<folder>/<uuid>[.ext]` with `upsert: false` (staged uploads, operator
   imports, resources, attachments), so a new pfp/banner/background/hero/cover/post image is a new object and a new URL;
2. a stable operator name (predefined Verse visuals, Aesthetic seed images) whose cache-buster `v` the gateway signed
   (`vs`, HMAC with the reference key, bound to bucket + key + version). A guessed future `v` is not signed, so nobody can
   fill the edge with old bytes under the next version.

| Case | Cache-Control | Where |
|---|---|---|
| public, versioned | `public, max-age=604800, s-maxage=3600, immutable` (an independent review ending sooner bounds both) | `/media/v1/o/*`, `/media/owned/*` |
| private, versioned (DM media, non-public Verses), viewer just authorised, not restricted | `private, max-age=86400, immutable` | same routes, session path |
| Verse managed image rendition (write-once, not restricted) | `private, max-age=86400, immutable` | `/verses/:id/resources/:rid/renditions/:key` |
| private but restricted (or restriction unread) | `private, no-store, max-age=0, must-revalidate` (unchanged) | |
| public, unsigned `v` on a stable name | `public, max-age=0, s-maxage=3600, must-revalidate` (unchanged) | |
| public, unversioned | `public, max-age=0, s-maxage=300, must-revalidate` (unchanged) | |
| profile header, Verse hub list, Verse identity/hero | `private, no-cache` + strong `ETag`; `If-None-Match` hit = empty 304 | `GET /rora/main/profile/:userId`, `/verses/hub`, `/verses/metadata`, `/verses/metadata/:verseKey` |

Edge `s-maxage` is NOT lengthened: during a purge outage it is the only bound on a removed public object's edge
lifetime (`infra/cloudflare/purge-runbook.md`). The device copy is where the saving is.

Every request that reaches the API still runs the full access check: `authorize_owned_media` (anonymous, then the
session viewer), the L1 object fence and the restriction re-check, all before any 200/206/304.

A device that cached a later-removed object keeps the bytes in its HTTP cache until max-age (7 days public, 1 day
private) or eviction, without asking. It shows them only while something on screen still names that URL: every read of
the post, message or profile re-runs authority and no longer carries a removed or restricted object, so it stops
showing at the next read of the thing that carried it. A screen already open, or an app-level cache that renders an old
payload without re-reading, can keep showing it until that re-read. A purge never reaches devices. Edge copies: purged
by prefix (all `v`/`vs` variants) within about 15–20 s, second pass 75–90 s; child-safety removals still purge the edge
and the origin fence refuses the object to any request.

Response headers (copied from `tests/list02MediaCaching.test.mjs` and `tests/list02PfpVersionedUrl.test.mjs`, fixture storage):
- versioned public image: `{"cache-control":"public, max-age=604800, s-maxage=3600, immutable","etag":"\"fixture\"","cross-origin-resource-policy":"cross-origin","content-type":"text/plain","content-length":"23"}` (same on `/media/owned/<id>`)
- private DM image: `{"cache-control":"private, max-age=86400, immutable","etag":"\"fixture\"","cross-origin-resource-policy":"same-site","content-type":"text/plain","content-length":"23"}`
- unversioned URL: `{"cache-control":"public, max-age=0, s-maxage=300, must-revalidate","etag":"\"fixture\"","cross-origin-resource-policy":"cross-origin",...}`
- signed cache-buster on a stable name: `{"cache-control":"public, max-age=604800, s-maxage=3600, immutable",...}`
- profile 200: `{"cache-control":"private, no-cache","etag":"\"gs_TlB9ZX0VlRkVKHIdTaJHoLhe4xQbe\"","content-type":"application/json; charset=utf-8","content-length":"48"}`; `If-None-Match` hit: `304 {"cache-control":"private, no-cache","etag":"\"gs_TlB9ZX0VlRkVKHIdTaJHoLhe4xQbe\""}`
- hub list 200: `{"cache-control":"private, no-cache","etag":"\"wzvffft2GIKX5Mkktg0gNDqGbG0rIo1M\"",...}`; `If-None-Match` hit: `304 {"cache-control":"private, no-cache","etag":"\"wzvffft2GIKX5Mkktg0gNDqGbG0rIo1M\""}`
- pfp change (real `uploadToBucket` → `stageMediaUpload`, account 28): before `…/media/v1/o/MXxtfHVzZXJzLzI4L3BmcC83MWEy….6Y4Wm_M_LIVCVqkMHb-a_w.png`, after `…/media/v1/o/MXxtfHVzZXJzLzI4L3BmcC9jNjI1….z3Rl1zSLEClb2ymht6eXng.png` (new key, new URL; both `upsert:false`).

Cloudflare: no rule needed. `Rora Public Media — CDN Cache` (`/media/v1/o/*`) already uses `respect_origin` for edge and
browser TTL, and the API bypass passes origin headers through for `/media/owned/*`, the rendition gate and the JSON
reads. Zone Browser Cache TTL must stay "Respect Existing Headers" (README). `cache-rules.json` `_why` text and the
runbook were updated to describe the new origin policy (documentation only).

Legal: r17 says private media "is not offered for shared caching" (still true), Cloudflare copies are removed on
removal (still true) and "browser caches can lag behind a change" (covers the device copy). No legal text change.

The 304 rate depends on the body being stable; a body that embeds a per-request value would still be correct, just
always 200. Not measured on production (no production calls this turn).

## S3. Showcase comment avatar

Server: create, reply and edit already answer the list read's `author` (`{ subaccountId, displayName, avatar, isOwner }`):
all three use `loadCommentAuthors` + `projectShowcaseComment` (`showcaseRuntimeService.js:1779-1833, 1945-1976`), and the
reliable and unkeyed create RPCs both return the full `rora_comments` row with `verse_subaccount_id`. New test proves it.
Client candidate (imac's lane): `rora-frontend/src/main/feed/commentModel.js:48-51` `acknowledgedComment` sets
`author: null` for a native comment whose outcome was recovered through the operation read (`operationService.js`
answers Main's `interaction` projection there), so a comment acknowledged by recovery shows no pfp until re-read.

## S4. Unsend

Cause (server): an unsend hard-deletes the row (`mutate_owned_main_message_v1`), so the computed unread count
(`main_thread_unread_counts_v1`, `/messages/unread-summary`) was already right, but the unsend rang only
`messages.thread:<id>` (seen only with that thread open), never `messages.unread` or `inbox`; the recipient's badge kept
the old number until a poll or until they opened the thread. Fix: `messagingService.js` `ringUnsent` →
`messageSignalModel.signalUnsent`: `messages.unread.changed` + `inbox.changed` to the send's audience (participants other
than the sender, less anyone who restricted them). Content-free, fire-and-forget.

## S5. `UpcomingPolicy.test.mjs`

Pinned `/2026-11-13\.r13/`; now asserts the catalog's upcoming privacy document exists, is a privacy revision, and its
id matches its version, so the next revision needs no edit.

## Tests (only what covers this work)

- `cd backend-logic && SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run` on 23 files
  (list02VerseStats 7, list02UnsendUnread 3, list02MediaCaching 5, list02PfpVersionedUrl 1, feedBatch2NativeAvatar 47
  incl. the S3 test, the four media gateway suites, release2219gVerseVisualAlias, release2219kPublicationEvents,
  list01TypingTransport, postMutationCounts, persona/resource media, URL-minting suites): **378/378**.
- `node tests/realtimeGateway.contract.mjs` 33/33; `node tests/inboxEventVocabulary.contract.mjs` 31/31;
  `node tests/commandPanelFreeze.contract.mjs` 9813/9813; legal `assertLegalArtifactIntegrity({verifySources:true})` PASS (357 bound).
- `node --test rora-frontend/src/pages/legal/UpcomingPolicy.test.mjs` 4/4.
- S4 mutation check: with the `ringUnsent` call removed, 2 of 3 tests fail.
- Pre-existing, unchanged by this branch (same result on the unmodified files): `mediaMechanicalMigration.contract.mjs`
  3 failures (verseService.js and share-projection regexes), `verseContainmentCoverage.contract.mjs` 1 (mainController
  mount order), `realtimeMechanicalFrontend.contract.mjs` 9/10.

## Unresolved / for the coordinator

- S1 client: imac consumes `verse.stats:<id>` in `roraRealtimeAdapter.js` (absent key = re-read that post).
- S3: the client recovery path above (imac).
- S2 efficacy of 304s depends on each body's stability; measure after release.
- A release needs `prod-pin` (API changed); no migration.

## Correction (#2478): ETag readable cross-origin; five more revalidated reads

Commit `07bcfd825`.
- CORS: options moved unchanged to `backend-logic/middlewares/corsPolicy.js` (`server.js`: `app.use(cors(corsOptions(uniqueAllowedOrigins)))`)
  with `ETag` added to `exposedHeaders`. Preflight already reflects request headers, so `If-None-Match` is admitted.
- `revalidatedJson` on `GET /rora/main/friends`, `/rora/main/verses/likes`, `/rora/main/verses/joined-list`,
  `/rora/main/verses/joined`; `GET /verses/mine` gets `revalidatedJsonWithout("traceId")` (see below).
- Bindings re-recorded for `server.js`, `mainController.js`, `verseController.js`; integrity PASS (357).

Headers (copied, `tests/list02RevalidateCors.test.mjs`, Origin `https://app.rorasocial.com`):
- 200: `{"access-control-allow-origin":"https://app.rorasocial.com","access-control-allow-credentials":"true","access-control-expose-headers":"Retry-After,X-Request-ID,X-Rora-Service-State,X-Rora-Media-Delivery,X-Rora-Emergency-State-Source,ETag","cache-control":"private, no-cache","etag":"\"9696_nuqgiAwF2DmWpwGy2GhyjzVPkk-\"",...}`
- 304 (same headers, no body): `{"access-control-allow-origin":"https://app.rorasocial.com",...,"access-control-expose-headers":"...,ETag","cache-control":"private, no-cache","etag":"\"9696_nuqgiAwF2DmWpwGy2GhyjzVPkk-\""}`
- `/verses/mine?scope=owned` 200 `etag "lveOW6oZ0XCoNcrM8H4ZJrYmbR_4p1Mz"` → 304 same tag; `/rora/main/friends` `"9696_nuq…"` → 304;
  `/rora/main/verses/likes` `"Pxf7u9WA…"` → 304; `/rora/main/verses/joined-list` `"V44Yvmro…"` → 304; `/rora/main/verses/joined` `"Z3rUvPI9…"` → 304.

Stable-body check (code audit of every field's source; no production calls before release):
- `/verses/mine`: **per-request `traceId`** (`tr_<Date.now()>_<random>`, verseService.getTraceId) on every 200; read by no caller
  (MainShell, useOwnedVerseLifecycle, VersesSection), the request id is in `X-Request-ID`: cosmetic, dropped from the 200 only.
  Order is total (`orderVerseCollection`: bucket, favourite time, name, id). Stable after the change (test: two answers byte-equal).
- `/rora/main/friends`: no per-request value. Rows come from an unordered `friends` select (no ORDER BY): stable while the
  table is unchanged, not guaranteed by Postgres. Not changed (ordering is not cosmetic).
- `/rora/main/verses/likes`: no per-request value; sorted by `created_at` desc (ties keep the query's order).
- `/rora/main/verses/joined-list`: no per-request value; total order (`orderVerseCollection`); settings and catalog are stored values.
- `/rora/main/verses/joined`: no per-request value; `last_used_at` moves only when the user enters a Verse.
- `/rora/main/verses/hub`: **time-derived scores**: `recommended[].score`, `breakdown.recency`, `directEngagement`
  (v1 recency decay over 21–45 days) and v2 `breakdown.freshness|direct|dismissPenalty`, `score`, `selectionScore` are computed
  from `Date.now()` and rounded to 4 decimals. Two close requests match; the tag changes every few minutes while a decayed
  signal is non-zero. They order recommendations: not cosmetic, not changed.
- `/rora/main/profile/:userId`: no per-request value; presence `status` (derived from heartbeat age) and `lastActiveAt` of the
  profiled user and their friends change with real activity, so the tag follows presence. Not changed.
- `/rora/main/verses/metadata[/:key]`: no per-request value (cached catalog ordered by `verse_key`).

Tests: `npx vitest run tests/list02RevalidateCors.test.mjs tests/list02MediaCaching.test.mjs tests/sweepHardening.test.mjs` 14/14;
`node tests/commandPanelFreeze.contract.mjs` 9813/9813; `verseContainmentCoverage` unchanged (the pre-existing 1).
