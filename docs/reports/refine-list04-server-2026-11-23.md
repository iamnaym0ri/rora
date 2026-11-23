# List 04 (small leftovers), server: heartbeat cost, `verse.stats` on the Joined feed, ready for 2.2.19x (23 Nov 2026)

Request #2610. Branch `server/refine`, on `main` `5d2bbcd16` (2.2.19w). Pushed `[skip ci]`, nothing deployed; it all
ships in 2.2.19x.

| Commit | What |
|---|---|
| `bd7fa57e4` | (#2604) the read filter never asks `content_reports` for an anonymous viewer (the `/s/verse-post` 22P02) |
| `9b6c0d742` | (#2604) report: the ring check and the 22P02 fix |
| `f26306247` | item 1: the presence beat held in Redis; Postgres written at most once per 10 min per account |
| `2210d8129` | item 2: the Verse topic authority reads three columns, not the whole Verse row |

## 1. Presence and usage heartbeats: cost

**How it was measured (live, 23 Nov).** Inside the API container, against the live process on localhost, with a test
session of account 30 (the app's own path: cookie, CSRF, the two POSTs):
- 16 `POST /presence/heartbeat` in 51 s, then 8 `POST /usage/heartbeat` in 53 s;
- `pg_stat_statements` deltas per statement around each burst, minus three idle windows of the same length (155 s
  in all; background traffic);
- `pg_stat_user_tables` deltas for the tables written.

The session was removed afterwards (0 left). The one write it made is account 30's own presence stamp. The usage
beat records nothing for an account without an active parent link (there are 0 active links in production).

| Per call | `presence/heartbeat` | `usage/heartbeat` |
|---|---|---|
| PostgREST transactions (one `set_config` each) | ≈ 10.8 | ≈ 10–11 |
| The route's own statement | 1 `user_presence` upsert: 0.16–0.23 ms, a HOT update, ≈ 2 WAL records | 1 `record_usage_beat_v1` call: 0.48 ms; one EXISTS on `parent_links`, **no write** when unlinked |
| Shared per-request reads (`requireAuth`: eligibility row, lifecycle, legal documents and acceptance, settings, emergency state) | ≈ 1 each, 0.03–0.12 ms each | the same |
| Postgres writes | **1 per call** (`user_presence` +16 updates for 16 calls) | 0 (unlinked) |
| HTTP, localhost (p50 / p95) | 127 / 260 ms | 180 / 201 ms |
| Live volume per signed-in phone (2.2.19w logs) | ≈ 60 / h | ≈ 60 / h |
| Lifetime | upsert 102,168 calls, mean 0.234 ms | RPC 27,044 calls, mean 0.632 ms |

**Decisions:**

| What | Cost | Decision |
|---|---|---|
| Presence: the `user_presence` write on every beat | 60 writes/h per signed-in phone (idle windows: ≈ 139 updates/h with 2–3 phones) | **Done** (`f26306247`): ≤ 6 writes/h per account |
| Usage: the beat for an unlinked account | 1 cheap RPC, no write | **Leave** on the server. **Propose (client):** when the answer is `recorded: false, limit: null`, beat every 10 min instead of every minute. It's a client change (android/imac), and the first minutes after a link becomes active would go uncredited. |
| Shared `requireAuth` reads, ≈ 9 of the ≈ 10.8 per call, on **every** authenticated request | the bulk of each beat's DB cost | **Propose (owner):** these reads are deliberately fresh ("no extra query, no cache": a corrected birthday or a new legal version applies on the next request). One low-risk candidate: a 30 s in-process copy of `legal_current_documents` (one global row) removes one read per request. The per-account reads are a product decision (age, legal, deletion semantics). |

**What was done (`f26306247`):** `roraArch/services/presenceCache.js` (new) and
`roraArch/contracts/presenceContract.js`.
- **The beat:** held in Redis (`rora:presence:b:<account id>` = epoch ms, 24 h). Postgres is written only when the
  marker `rora:presence:w:<account id>` (SET NX PX 10 min) lets it through: the first beat, then one every 10
  minutes.
- **Reads:** `getPresence` and `getPresenceBatch` take the newer of the row and the held beat. So the derived status
  (active < 5 min, idle < 30, inactive < 60, offline) and `lastActiveAt` are exactly what an every-beat write gives.
  Only existing rows are overlaid: an account without a row (or a purged one) stays offline. Privacy (hidden,
  blocks, restrictions) is applied before the overlay, unchanged.
- **Explicit statuses:** `setStatus` and `goOffline` release the marker, so the next beat writes Postgres and resets
  the status, as before. No client sends `/presence/status` today.
- **Without Redis:**
  - with no `REDIS_URL`, Redis not ready, or a Redis error, every beat writes Postgres and reads use Postgres only;
  - after an error, the process stays on Postgres for 10 minutes;
  - worst case: an active account shows as idle until its next beat (≤ 1 min), which writes Postgres.
- **Numbers:**
  - Postgres presence writes per active account go from 60/h to ≤ 6/h (−90%);
  - a beat's PostgREST transactions go from ≈ 10.8 to ≈ 9.8 on 9 beats out of 10;
  - each beat adds 2 Redis commands (≈ 1.7 ms each), and each presence read adds 1 MGET.
  - The live "after" belongs to the 2.2.19x smoke (`user_presence` updates/h).

## 2. `verse.stats` topics for the Joined feed

- **Access rule (confirmed, unchanged):** `verse.stats:<verseId>` uses the `verse.feed` authorizer:
  - the Verse must be active;
  - the viewer must be its owner, or an active member with a canonical role.
  - **Yes:** members of a joined Verse, public or invite-only, and its owner.
  - **Refused:** a non-member of an invite-only Verse. So is a non-member of a *public* Verse (the rule is
    membership, not visibility), a pending membership and an archived Verse.
  - Leaving drops the topic at the next sweep (≤ 60 s).
  - For android: subscribe only Verses the account joined or owns.
- **Cap:** 48 per connection (`RORA_REALTIME_MAX_TOPICS`, default 48).
  - The app's own topics are 6. With 8 `verse.stats` that makes 14; with an open conversation, 16. That leaves 32.
  - Over 48, the whole new set is refused (`limit_exceeded`) and the connection keeps its current set: it is not
    trimmed.
- **Fan-out:**
  - One count change is coalesced per post: the first goes out at once, then at most one per second.
  - The event is built with 3 DB round trips, whatever the audience.
  - It then goes out as one in-memory frame per connection holding the topic, with no read per recipient.
  - Cost: 3 reads + N sends, N being the members with that Verse on screen.
- **Changed (`2210d8129`), because the new use needed it:**
  - The authority runs on subscribe and again every 60 s (the re-authorization sweep), 2 reads per Verse topic: the
    Verse row and the membership.
  - The Verse read was `select *`: a live Verse row is 12.5 KB on average (max 23.5 KB), and 0.8 ms against 0.09 ms
    for the membership read.
  - So 8 topics per phone cost 16 reads and ≈ 100 KB a minute over the Tailnet.
  - The rule now reads `verse_id, owner_user_id, status` (`realtimeArch/realtimeTopics.js`, through an additive
    `columns` option on `verseModel.fetchVerseById`, default `*`). Same rule.
- **Proposed, not needed now:**
  - The sweep authorizes one topic at a time across all connections (≈ 18 ms a read), and has no overlap guard.
  - At ~200 phones each holding 8 Verse topics, one sweep would take longer than its 60 s interval.
  - A per-connection batch (Verses `IN (...)`, memberships `IN (...)`) would make it 2 reads per connection per
    sweep, and an in-progress guard would stop overlap. Worth doing before a large launch.

## 3. Ready for 2.2.19x

- `server/refine` `2210d8129` = `main` `5d2bbcd16` + the 22P02 fix + item 1 + item 2 (API only from the server).
- **Environment:** none. The presence cache uses the existing `REDIS_URL`.
- **Migration:** none.
- **Legal bindings:** `readFilter.js` and `verseModel.js` were re-recorded; integrity PASS.
- **New Redis keys:** `rora:presence:b:<id>` (24 h) and `rora:presence:w:<id>` (10 min); tens of bytes per active
  account. The production Redis is `noeviction`.
- **Smoke for the release:**
  - `user_presence` updates/h before and after (≈ 139/h with 2–3 phones before);
  - no `getUserReportedSubjectIds` 22P02 on `/s/verse-post`;
  - a profile's presence dot still "active" with the app open.

## Tests

- `npx vitest run tests/presenceRedisBeat.test.mjs`: 8/8. It covers:
  - writes once per 10 min;
  - status and lastActiveAt exact over 64 minutes;
  - the batch overlay;
  - an explicit status;
  - a failed write;
  - no Redis, not ready, and an erroring Redis.
- `node --test tests/presenceRedisBeat.redisproof.mjs`, against a real Redis 7.4 (docker): 4/4.
- `npx vitest run tests/verseStatsTopicAccess.test.mjs`: 8/8. With the old `realtimeTopics.js`, 1 fails (the
  column read).
- `npx vitest related` on `roraArch/contracts/presenceContract.js` + `roraArch/services/presenceCache.js`: 278 files,
  4392/4392.
- `npx vitest related` on `realtimeArch/realtimeTopics.js`: 278 files, 4392/4392.
- `npx vitest related` on `verseArch/verseModel.js`: 278 files, 4392/4392.
- `node tests/settingsContract.contract.mjs`: 76/76.
- `node tests/commandPanelFreeze.contract.mjs`: 9813/9813.
- `assertLegalArtifactIntegrity({verifySources:true})`: PASS.

Probes (read-only, kept on the server): `~/rora-refine/l04/` (`hbcost.mjs`, `stmts.mjs`, `vauth.mjs`). The temporary
SSH key was removed, and the container's temporary folder was deleted.
