# Redis session speed-ups (R1 throttled touch, R2 cached lookups): server, 22 Nov 2026

Request #2578 (owner-approved, after release 2.2.19u). Branch `server/refine`, from origin/main `aed4dd897`.
No environment change and no new infrastructure: the existing Railway Redis (8.2.9, `noeviction`, Lua available,
checked live) and the existing `REDIS_URL`. API only; no migration; no client change.

## What was found first (live, read-only)

The coordinator's figure ("about 42k touch writes a day") counts every request that carries a session. The live
statement counters show what those writes actually are:

| `public.session` statement (pg_stat_statements, lifetime) | calls |
|---|---|
| `SELECT sess …` (the lookup) | 1,237,615 |
| `UPDATE … SET sess, expire` (`set`: the whole sealed session) | 519,470 |
| `UPDATE … SET expire` (`touch`) | 240,729 |

So `set` writes outnumbered touches about 2 : 1. Two bookkeeping stamps cause them, each making express-session save
the whole session:

1. `validateSessionUser` (every `requireAuth` request) wrote its "validated a moment ago" stamp (`_validatedUserAt`)
   into the session every 15 s;
2. `sessionTimeout` wrote `lastActivity` every 60 s.

"Write to Postgres at most once per 10 min per session" therefore needed both stamps moved or slowed, not only the
touch. That is done below (R1 b and c), and it is flagged for the coordinator in the handoff.

## Fixed

### R1. At most one Postgres session write per 10 minutes per session

a. **Throttled touch** (`roraArch/services/protectedSessionStore.js` `touch`, `roraArch/services/sessionCache.js`
   `touchDue`). Marker `rora:session:t:<row key>` = `SET NX PX 600000`: the first touch in 10 minutes writes; the
   others answer at once (no Postgres round trip before the response). A `set` writes the expiry too, so it sets the
   marker. A failed touch write releases the marker. **Redis down or erroring: every touch writes, as before.**
b. **`lastActivity` every 10 minutes** (`middlewares/sessionTimeout.js` `ACTIVITY_WRITE_INTERVAL_MS` 60 s → 600 s).
   The 30-day idle expiry is exact to within 10 minutes (the stored `expire` is at most 10 minutes behind the
   cookie, and `lastActivity` at most 10 minutes old). Visible side effect: the account-security device list's
   "active Nm ago" is now exact to 10 minutes.
c. **The 15 s validation stamp lives in the process** (`roraArch/contracts/sessionGuard.js`): a `Map` keyed by
   SHA-256 of the session id (never the id), same 15 s window, same answers, cleared by `clearSessionUser`. It no
   longer modifies the session, so it no longer costs a whole-session write (and no longer re-opens the 2.2.15
   lost-update class). A restart, or a second instance, validates once more. Old sessions keep the dead
   `_validated*` fields until they end; nothing reads them.

### R2. Session lookups cached in Redis

- **Key:** `rora:session:e:<row key>`, the hashed row key (`sessionRowKey`), never the raw sid.
- **Value:** `<account id>:<account generation>:<expire epoch>:<sealed row>`, where the sealed row is the `sess`
  JSON exactly as stored (`{v, user:{id}, lastActivity, enc}`, still encrypted and bound to the row key). Never
  plaintext; the proof compares the cached value with the Postgres row byte for byte.
- **TTL:** `min(60 s, the row's remaining life)` (the lookup now also returns the row's expiry as epoch seconds).
- **Decoding:** a cached row goes through the same `decodeSessionRow` (authenticated against its row key). An entry
  that fails is dropped from Redis only, logged by class (`session_cache_entry_rejected`), and Postgres answers.
- **Invalidation** (every Postgres write first, Redis second):

| How a session ends or changes | Where | Redis step |
|---|---|---|
| logout (`POST /logout` → `signOut`) | store `signOut` | invalidate the row key |
| regenerate: sign-in, sign-out-and-switch, account switch; idle expiry; express-session `destroy` | store `destroy` | invalidate |
| `set` (any session change), `touch` write | store `set` / `touch` | invalidate (+ touch marker on `set`) |
| revoke one device (settings) | store `deleteForUser` | invalidate both key forms |
| sign out everywhere else, password change, account deletion request, deactivation, "secure my account" | store `deleteOthersForUser` | **account generation** |
| moderation ban/suspend (`revoke_user_sessions`) | `moderationArch/privilege/privilegeRouter.js` | account generation after the RPC |
| admin restriction (control plane, `revoke_user_sessions`) | `controlPlaneArch/adapters/usersAdapter.js` | account generation after the RPC |
| known-content match, and its two recovery replays (`revoke_user_sessions`) | `mediaArch/knownContent/matchHandling.js` | account generation after the RPC |
| deletion purge (`purge_account_database_v2`) | `roraArch/models/accountDeletionModel.js` | account generation after the RPC |
| unreadable Postgres row dropped; legacy row upgraded | store internals | invalidate |

- **Account-wide revocation:** `rora:session:g:<account id>` takes a new value of a global sequence; every cached read
  compares the entry's stamped generation with the current one inside the same Lua call, so all of an account's
  entries die at once. The kept session (the one that asked) simply re-reads Postgres.
- **The race closed:** a lookup snapshots its session mark `n:<row key>` and the revocation mark `a` before reading
  Postgres; the populate (one Lua script) writes only if both are unchanged and the snapshot is under 10 s old.
  Values come from one sequence and never repeat, so a mark that expires and returns cannot match an old snapshot.
- **Redis down, hung or erroring:** any failure makes this process read Postgres (and touch every time) for one
  entry lifetime (60 s), after which nothing it could have missed is still cached. Commands time out at 250 ms and
  never queue while disconnected. Revocation steps are still attempted. Nothing from the cache can grant a session:
  a miss, an error, a timeout or a bad entry all go to Postgres.

### Revocations that cannot reach Redis (worst case: 60 s)

Live catalog (read-only, 23:15Z): the only SQL functions that delete session rows are `prune_legal_expired_records_v1`,
`purge_account_database_v2` and `revoke_user_sessions`.

1. `revoke_user_sessions` or `purge_account_database_v2` run **outside the API** (an operator in SQL): the cached
   lookups survive until their TTL, **at most 60 s**. (Through the API both are followed by the account generation.)
2. `prune_legal_expired_records_v1` and the store's `prune()`: expired rows only; an entry never outlives its row's
   expiry, so nothing to revoke.
3. Any row deleted by hand in SQL, and `shared/restorePrivacy.js` (restore quarantine `DELETE FROM session`):
   **at most 60 s**.
4. A revocation made while Redis is unreachable from that instance: that instance reads Postgres for the next 60 s;
   another instance that can reach Redis could serve the old entry for **at most 60 s**. (Today the API runs one
   instance.)

## Tests

| Command | Result |
|---|---|
| `node --test tests/sessionRedisCache.pgproof.mjs` (new; real Redis 7.4 + PostgreSQL 17, real express-session) | **16/16** |
| `npx vitest run tests/sessionValidationStamp.test.mjs` (new) | 6/6 |
| `npx vitest run` on the 45 suites importing a changed module (store, sessionGuard, sessionTimeout, the RPC callers) | **661/661** |
| `node --test tests/protectedSessionStore.pgproof.mjs` (store, real PG 17.6, no Redis) | 16/16 |
| `node --experimental-test-module-mocks --test` pushAccountReplacement / pushLogoutRegistrationRace pgproofs | 20/20, 19/19 |
| `node --test` pushAccountBoundaries, pushRegistration, realtimeSessionRevocation, sessionlessRoutes | 5, 49, 12, 3 pass |
| `node tests/commandPanelFreeze.contract.mjs` | 9813/9813 |
| contracts: childSafetyAuditCoverage, realtimeGateway, intelligenceMutations, settingsContract | pass |
| `assertLegalArtifactIntegrity({verifySources:true})` after re-recording 5 bound files | PASS |

The acceptance list, in the new proof: logout (old cookie refused on the next request); regenerate by sign-in and by
account switch (old id refused); sign out everywhere else (both other sessions refused at once, the caller kept,
another account untouched); the SQL revoke plus the account generation (refused at once); the helper from outside the
API process; the SQL purge without a Redis step (refused within the TTL: 1.5 s in the test, 60 s in production;
`PTTL` of a production entry ≤ 60,000 ms); Redis hung (`docker pause`) and Redis refusing: correct answers from
Postgres, every touch writes, a logout during the outage refused at once, no Redis wait once marked unusable; 40
ordinary requests after sign-in make 0 Postgres session writes; a lapsed marker lets exactly one touch through and
the marker is ~600,000 ms; populate-after-invalidation and populate-after-account-revoke are refused; an entry copied
under another key is never served. Test changes: `release2215SignIn` and `sessionlessRoutes` fixtures move their
"stale activity" from 2 min to 11 min (the interval is now 10).

Not run: five schema-proof pgproofs that import the RPC callers need `--state` from `currentSchemaProofDatabase.mjs`
(publicationGateEdits, accountLifecycleWorker, deletionWorkerRun, moderatorReview, reviewedPostDecisions); the vitest
route suites above cover those callers. Known unrelated: `databaseOutageResilience.contract` (a frontend axios
assertion) and `verseContainmentCoverage` 1 fail on main as well.

## Live numbers

**Before** (production 2.2.19u, deployment 285e3cd7, read-only; probes kept in `~/rora-refine/rs1/`):

- Postgres session writes: **2,150 per hour** (680 `set` + 1,465 `touch` + 4 delete; 23:03–23:17Z, 9 signed-in
  sessions); session lookups 2,409 per hour.
- Authenticated `GET /rora/main/calls/incoming` (200s, upstream duration, Railway HTTP logs): **p50 193 ms, p95
  242 ms** (n = 213, 22:44–23:16Z). The same route on 2.2.19t (b3bd5ad5): p50 256 ms, p95 321 ms (n = 8,036).

**Expected after:** at most 6 Postgres session writes per active session-hour (plus sign-ins and sign-outs); at most
about 60 lookups per active session-hour reach Postgres (one per minute, plus one after each write); per request
about −16 ms (lookup from Redis, 1.7 ms instead of 18 ms) and −18 ms on the responses that touched before the
response was sent: about −30 ms p50.

**After:** to be measured by the release that ships this (`snap.mjs` before/after the deploy, `stats.mjs` on the
new deployment's HTTP logs; same route, same filter). The boot log line `[session] Using the protected Postgres
session store` now carries `redisSessionCache: true` when the cache is on.

## Files

- New: `backend-logic/roraArch/services/sessionCache.js`; `backend-logic/tests/sessionRedisCache.pgproof.mjs`;
  `backend-logic/tests/sessionValidationStamp.test.mjs`; `backend-logic/tests/helpers/disposableRedis.mjs`.
- Changed: `backend-logic/roraArch/services/protectedSessionStore.js`, `backend-logic/middlewares/sessionTimeout.js`,
  `backend-logic/roraArch/contracts/sessionGuard.js`, `backend-logic/controlPlaneArch/adapters/usersAdapter.js`,
  `backend-logic/moderationArch/privilege/privilegeRouter.js`, `backend-logic/mediaArch/knownContent/matchHandling.js`,
  `backend-logic/roraArch/models/accountDeletionModel.js`, `backend-logic/server.js` (log field only),
  `shared/legal/release.json` (5 source hashes), two test fixtures.

## Deferred / for the coordinator

1. R1 b and c go beyond the touch itself (the activity stamp to 10 minutes; the validation stamp out of the session):
   both are needed for "at most once per 10 min per session". The device list's "active" time is now exact to 10
   minutes. Reverting either is one line.
2. Release: API-only; no migration, no env change. After the deploy: run the live "after" numbers above.

## Follow-up after release 2.2.19v (23 Nov, 00:3xZ)

Live after 2.2.19v the touches went to 0, but whole-session saves continued about every 30 s per active session.
Cause: a third bookkeeping stamp this report missed, `requireAuth`'s 30 s account-block verdict
(`_accountBlockState/_accountBlockUserId/_accountBlockAt` written into the session). Fixed on `server/refine`, not
yet released:

- `backend-logic/middlewares/requireAuth.js`: the "clean" verdict is kept in a process `Map` keyed by SHA-256 of the
  session id, same 30 s window; a found ban clears it; a read error still falls back only to a clean verdict within
  the window (else 503 `account_status_unavailable`). A verdict stamped in the session by the earlier version is
  still honoured within its window (read only, never written), so in-flight sessions and existing fixtures behave
  as before. `shared/legal/release.json`: its source hash re-recorded.
- Tests: `tests/accountBlockVerdict.test.mjs` (new) 4/4: one read per 30 s per session and the session unmodified;
  per session and per account; a ban found after the window is refused (403); read error past the window is 503;
  the old in-session verdict honoured, never written. `npx vitest related middlewares/requireAuth.js --run`: 57 files,
  1154/1154. Legal integrity PASS; Command Panel freeze 9813/9813.
- Expected after its release: at most about 6 Postgres session writes per active session-hour (the 10-minute
  activity stamp), touches 0 while the session is active.
