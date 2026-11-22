
---

# Part 4 (request #2555): owner decisions

Commits: `9e029ec30` (items 7 and 8), `45ec7b196` (r18). No deploy, no env change, no migration applied. Production was
only read, through temporary key `rora-l03d-ops`, removed at the end of part 5.

## 1. Privacy r18: PREPARED and rehearsed, not applied

- **The record.** `privacy:2026-11-22.r18:16df9baed99b52cd` (sha256 `16df9bae…cebb607`) = r17 with the owner-approved
  sentence, verbatim, after "…feature caches." in §p9 "Cookies, browser storage and device choices", plus one changelog
  line. Same 2 December 2026 date, no notice, no acceptance (as r10–r17). Terms stay r11.
- **Files** (`docs/reports/release-2219u-2026-11-22/legal/`): `r18-wording.json`, `build-r18.mjs` (run once; refuses to
  run twice), `legal-r18-notice.gen.mjs`, and the generated step L18 `legal-r18-notice.sql` plus `.rollback.sql`.
- **What changed.**
  - The catalog's upcoming pair and `release.json` select r11 + r18.
  - Every interim notice that covered r17 also covers r18, and the PhotoDNA notice lists r18.
  - The older R11–R17 tests, `legalInterimNotices` and `photoDnaNotice` restate the successor.
  - New: `legalR18Correction.test.mjs` and `legalR18NoticeStep.pgproof.mjs`.
- **Rehearsal.**
  - Step L18 on disposable PostgreSQL 17: **6/6**. Forward, a refused second run, rollback, rerun, a refused drifted
    record, and the append-only check.
  - Live precondition (read-only, 22 Nov): the notice record is exactly the L17 state (r11 + r17, `/legal/upcoming`, 31
    days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02); r18 is not yet in
    `legal_documents`.
- **Tests.** All legal suites 406 files / 5,703 tests; L17 proof 6/6; L18 proof 6/6. Legal integrity PASS.
- **For 2.2.19u.**
  - Apply L18 after the API and website deploys (`apply.mjs` with a verify).
  - The website's legal pages gain r18's page, so the release's phone freeze record picks it up, as it did r17's.
- **Sparse worktree.** These legal docs folders are now materialized (`git sparse-checkout add`) so the R tests can
  read their wording files.

## 2. Session DB encryption: the path is encrypted end to end; Postgres itself has no TLS

- **The path** (both `SESSION_DATABASE_URL` and `DATABASE_URL`: the same host and port, 6543, `sslmode=disable`): API
  → **Railway private network** (`.railway.internal`, resolving to IPv6 ULA and RFC1918 addresses; Railway's private
  network runs over WireGuard) → **Rora's Tailscale bridge** (`infra/rora-tail-bridge`: a Railway service that splices
  TCP into the Tailnet; its one destination is compiled in) → **Tailnet** (WireGuard; this hop crosses the public
  internet, encrypted) → Supavisor :6543 on the data VPS.
- There is no hop where Postgres bytes travel unencrypted over the public internet. The container has no `tailscale0`
  interface; the bridge does the Tailscale work.
- **TLS:** none at the pooler.
  - The endpoint answers **`N`** to the Postgres SSLRequest.
  - `sslmode=require` and verify-full both fail with "The server does not support SSL connections".
  - Port 5432 is not reachable through the bridge (refused).
  - There is no certificate to report.
- **The exact change.**
  - **Do not change `sslmode` today.** Any `sslmode` other than `disable` breaks every database connection, an outage,
    until the pooler offers TLS.
  - VPS step (the owner's; not done): give Supavisor a certificate and key (from a private CA), mount them into the
    `supavisor` service in `/opt/rora-data/supabase`'s compose file, set `GLOBAL_DOWNSTREAM_CERT_PATH` and
    `GLOBAL_DOWNSTREAM_KEY_PATH` (Supavisor's downstream-TLS settings; confirm the names against the deployed
    Supavisor version), and restart `supavisor` (a few seconds of pooler downtime). Verify that the SSLRequest answers
    `S`.
  - Then the env (the owner's): both `SESSION_DATABASE_URL` and `DATABASE_URL` change `sslmode=disable` →
    `sslmode=no-verify` (encrypts, no certificate check).
  - Or → `sslmode=verify-full&sslrootcert=<CA path>`, which needs the CA file shipped in the API image (a code change)
    and a SAN matching the bridge's `.railway.internal` name.
  - node-postgres 8.17 treats `require` and `verify-ca` as `verify-full`, so a private certificate fails with them.
  - The bridge splices TCP, so TLS would run end to end, API ↔ Supavisor.
- **Recommendation:** optional hardening (defence in depth inside the Tailnet). Confidentiality on the wire is already
  provided by two WireGuard layers.

## 3. Item 7, `essential.account_deletion` = failed: cause found, code fixed; the owner verifies

- **Cause (live, read-only):**
  - all 7 deletion requests are `purged`;
  - their 7 `account_deletion_verifications` rows are `pending`: completed, alerted, oldest 6 Nov, awaiting the
    operator's verification;
  - the worker's code has been `deletion_review_pending` since 2026-11-07 23:26Z (last success 23:24Z that day).
  - By design (PS-LEGAL-API-DEL-ALERT) that is not a healthy end state, and the job stays failed until each completed
    deletion is verified. Nothing is broken and no deletion is stuck.
- **Code fix:** `/health` now says **`awaiting_review`** for that state instead of `failed`
  (`workerObservability.recordWorkerAwaitingReview`, `accountLifecycleScheduler.js`). The lease still records the code,
  so the durable state, the warning and the no-repeat-alert rule are unchanged. A real cleanup failure still reads
  `failed`.
- **Owner action:** verify the 7 completed deletions in the admin portal (Deletion requests → verifications; `POST
  /p/<token>/deletion-requests/verifications/:requestId`). The job then returns to `ok`.
- **Tests:** `list03DeletionHealth` 1/1; with the scheduler and alert suites, 66/66; the worker-health contract 8/8.

## 4. Item 8, Verse 328 media 404: a refusal, not lost bytes; fixed in the reads

- **Which:** 1 object, Verse 328's banner (`browseAnimationUrl`, an animated WebP Resource), requested 10 times on
  22 Nov (04:50–19:53Z), all from the iPhone.
- **Why:** the Resource's `moderation_status` is `removed`.
  - The bytes are kept: the storage object is present, 414 KB. The key, the reference and the row are all intact.
  - The gateway refuses a removed Resource, hence the 404.
  - The Verse's hero and background (both JPEG) are clean and present.
- **Where it came from:** the Verses section. `GET /overview/poll`'s membership payloads handed out the banner
  (`identity.browseAnimationUrl` and `carouselBackground.src`) without the dead-picture filter the cards already use.
- **Fix** (`withoutDeadMembershipVisuals`, called from `buildMembershipPayloads`):
  - a picture nobody can be served (removed, deleted, unscreened) is sent as null;
  - the carousel falls back to the Verse's own hero, else black;
  - it applies to user-created Verses only (a predefined Verse's art is operator media);
  - one batched read per overview.
- **Not done:** no row or object was changed. Verse 328's config still names the removed banner (the owner's design).
  Re-pointing it to another picture would change that Verse's look, so its owner can set a new banner.
- **Tests:** `list03DeadMembershipVisuals` 3/3, plus the listing-picture suites (14/14 together) and the payload and
  overview suites 153/153.

---

# Part 5 (request #2558): is Redis worth more?

## Latency, measured from the API container (production, read-only)

The API runs in Railway **us-west2**. Redis (8.2.9) is a Railway service on the private network. Postgres is reached
over the bridge and the Tailnet, through Supavisor :6543 on the data VPS.

| Path | p50 | p95 | n |
|---|---|---|---|
| Redis PING | **1.7 ms** | 2.9 ms | 300 |
| Redis GET / SET (2 KB) | 1.7 / 1.7 ms | 2.2 / 2.1 ms | 200 |
| Postgres warm `SELECT 1` (Supavisor :6543, `DATABASE_URL`) | **17.8 ms** | 19.5 ms | 200 |
| Postgres warm `SELECT 1` (`SESSION_DATABASE_URL`) | 17.8 ms | 20.1 ms | 200 |
| Postgres fresh connect (both URLs) | 73 ms | 98–100 ms | 30 |
| The session lookup query (a miss) | 18.3 ms | 19.6 ms | 100 |
| supabase-js point read (PostgREST over HTTP, also via the private network) | 23.5 ms | 30.8 ms | 60 |
| Direct Postgres (5432) | not reachable: the bridge only forwards 6543 | | |

So a database round trip costs about 16–22 ms more than a Redis one.

## Per authenticated request, before this part

| Cost | Size |
|---|---|
| Session lookup | ~18 ms |
| `requireAuth` | **~110–116 ms**: account 23 ms + lifecycle 23 ms + legal status 69 ms, in sequence; the legal status itself was 3 reads in sequence |
| Session `touch` (`rolling: true`: an UPDATE of `expire` before every response is written) | ~18 ms |
| `validateSessionUser` | ~23 ms, once per 15 s per session |
| Requests carrying a session | 42,294 in 24 h (p50 279 ms) |

## Candidates

| # | Candidate | Volume / day | DB cost now | Redis (or other) gain | Risk | Decision |
|---|---|---|---|---|---|---|
| 1 | `requireAuth`'s account, lifecycle and legal reads (found while measuring) | 42,294 | 110 ms p50, in sequence | **No Redis needed:** the same fresh reads run in parallel. Live: **110 → 24 ms p50 (−86 ms per request, about 61 min of request time a day)** | None to semantics: same reads, same order of evaluation, same answers | **DO NOW: done** (`e03ad5486`) |
| 2 | The session `touch` on every response | 42,294 writes | 18 ms before each response | A Redis marker (`SET NX PX 600000`) so the DB `expire` is refreshed at most once per 10 min per session: −18 ms per response, about 42k fewer DB writes a day; Redis down → touch as now | The server-side idle expiry becomes accurate to 10 minutes instead of to the request (30-day window) | **PROPOSE** |
| 3 | The session lookup (`get`) | 42,294 | 18 ms; pooler stalls (38/day) | A Redis copy of the sealed row: −16 ms per request, and the auth path no longer waits on the pooler | Session storage: every revoker (sign-out, sign out everywhere, the account-deletion purge in SQL, admin revocations) must invalidate, or a revoked session survives up to the TTL; a full Redis store needs persistence (the volume saves every 60 s) | **PROPOSE** |
| 4 | `validateSessionUser`'s account and profile reads | ≤ 1 per 15 s per session, plus `/me` (166) | 23 ms, parallel | −21 ms on those requests only | Bans, eligibility, age and legal freshness are deliberate fresh reads; already cached 15 s in the session | **LEAVE** |
| 5 | Unread count and summary | 2,109 + 1,509 | 603 / 464 ms avg | Counters would need every writer (including the database-side release drainer) to invalidate | Stale badges | **LEAVE**: the doorbells (`inbox.changed`, `messages.unread.changed`) are the fix (client) |
| 6 | Verse hub, metadata and settings bodies | 46 + 326 + 1,501 | 1–3 reads each | Small; per-user bodies with many writers | Stale settings or hub | **LEAVE**: ETags already save the bytes |
| 7 | Engagement and counts aggregates (`content/counts`, `verses/engagement`) | 2,122 + 670 | 748 / 343 ms avg | Needs every like, comment, view, share and block writer | Wrong counts | **LEAVE**: `verse.stats` plus imac's 120 s covered poll (2.2.19u) cut the polls |
| 8 | Per-user ETag 304 without Postgres | the ETag reads | 1–3 reads per 304 | −18 to 54 ms on a 304 | Needs a per-user version bumped by every writer of each body (some in SQL); a stale 304 hides a real change | **LEAVE** for now |
| 9 | `calls/incoming` (the largest poll) | 18,366 | 265 ms avg | A Redis "no ring anywhere" fast path | A failed Redis write at ring start would hide a real ring for up to 90 s | **LEAVE**: the `calls.incoming` doorbell (2.2.19u) removes most polls |

## Implemented: #1, the overlapping auth reads

- `middlewares/requireAuth.js`: the account, lifecycle and legal-status reads start together (`Promise.allSettled`) and
  are evaluated in the old order. Every refusal (401, 403 review, 403 pending deletion, 403 legal) and every 503 is
  unchanged. The legal read starts only where it is consulted (not on a recovery route).
- `roraArch/services/legalConsentService.js`: `getLegalStatusForUser`'s settings, current-documents and
  acceptance-events reads start together and are used, and their errors thrown, in the old order.
- Gain, measured live with the deployed modules and the same queries (n=50): **110.1 → 23.8 ms p50 (p95 118.8 → 28.9
  ms)**. The database load is unchanged (the same reads, plus at most one extra legal read on a refused request).
- Tests:
  - `list03AuthReadsParallel` 3/3: one round trip's wait instead of three; precedence kept; recovery routes never start
    the legal read. Against the old file the timing check fails (150 ms).
  - Every suite using the real `requireAuth`, the legal consent service or the routers (80 files): 1,507/1,507.
  - Legal integrity PASS (both files re-recorded).
- Not Redis. The measurements show Postgres round trips are about 18 ms, so overlapping them gave more than any cache
  without touching what auth decides.

## Unresolved (parts 4 and 5)

1. Owner: verify the 7 completed deletions in the admin portal (item 7).
2. Owner: optional Postgres TLS on Supavisor, then the env edit (part 4 §2). Don't change `sslmode` before the pooler
   offers TLS.
3. Owner: proposals #2 (throttled session touch) and #3 (session read cache or store in Redis).
4. Verse 328's owner can replace the removed banner. Nothing was rewritten.
