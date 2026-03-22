# Rora Backend — Fix Brief (One Pass)
**Agent:** Claude Code (Backend)
**Source:** Backend Audit Report (2026-03-22)
**Scope:** All P0 and P1 fixes from the audit, plus targeted P2 fixes that are low-effort
**Constraint:** Production is live. Do not modify any running cron job logic without
understanding its current operational state first. Read before touching.

---

## Pre-work — read these files before touching anything

Read the full backend audit report findings. Then read:
- `server.js` (full file)
- `feedService.js` (full file) — especially lines 74–82, 105, 115, 150
- `shellService.js` — lines 385, 458, 479
- `mainController.js` — lines 821–1071 (profile aggregation), and the 9 unvalidated endpoints
- `mainContentModel.js` — lines 115–161 (toggleLike), 71, 77
- `verseEventModel.js` — lines 55–213 (updateTagWeights, upsertUserVerseStats)
- `messagingModel.js` — lines 155–160 (listThreadsFromDb)
- `purgeVerseSubaccounts.js` (full file)
- `computeDailyStats.js` (full file)
- `reque_embed_jobs.js` (full file)
- `rateLimit.js` (full file)
- `identityModel.js` — lines 103–109
- `verseModel.js` — lines 708–732, 724
- `contentDeliveryService.js` — lines 71–72
- `roraArch/schemas/` — all schema files
- `verseArch/schemas/` — all schema files

Do not make any changes until all pre-work reading is done.

---

## Fix 1 — Paginate the main feed (P0 — highest priority in entire audit)

**Severity:** Critical
**File:** `feedService.js:115`

**Problem:** `allPostsWithUsersAndLikes()` loads the entire posts table with joins,
no LIMIT, no cursor, no pagination. Will cause memory exhaustion and request timeouts
at ~10K posts. This is the single most dangerous issue in the codebase.

**Fix:** Replace `allPostsWithUsersAndLikes()` with a cursor-paginated query.
Follow the same cursor pattern already used in `mainContentModel`, `contentDeliveryService`,
and `inboxModel` — composite `created_at|id` cursor.

The paginated query should:
- Accept `cursor` (optional, format: `created_at|id`) and `limit` (default 20, max 50)
- Return posts in descending `created_at` order
- Return a `nextCursor` in the response for the client to use on the next request
- Preserve the existing joins (users, likes) but only for the paginated subset

Update the controller that calls this service to:
- Accept `cursor` and `limit` from the request query params
- Pass them through to the service
- Return `{ posts, nextCursor }` in the response

Do not remove the friends-first sorting logic if it exists — apply it within the
paginated window, not across all posts.

**Verify:** After fix, no single feed request should load more than 50 posts from DB.
Add a comment above the new query noting the old unbounded version was removed and why.

---

## Fix 2 — Add health check endpoint (P0)

**Severity:** Critical for operations
**File:** `server.js` or a new `src/routes/healthRoute.js`

**Fix:** Add `GET /health` endpoint that checks:
1. Supabase connectivity — run a trivial query (`SELECT 1`) via the Supabase client
2. Session store connectivity — check `connect-pg-simple` pool is alive
3. Redis connectivity — ping Redis if `REDIS_URL` is set, skip if not
4. Returns `200 { status: 'ok', checks: { supabase, sessionStore, redis } }` if all pass
5. Returns `503 { status: 'degraded', checks: {...} }` if any fail, with per-service status

Mount this route before auth middleware so it is always reachable.
Do not log health check requests to reduce noise.

---

## Fix 3 — Add request ID propagation (P0)

**Severity:** High for debuggability
**Files:** `server.js`, and any fire-and-forget async paths

**Fix:** Add `X-Request-ID` middleware early in the Express stack:

```js
import { randomUUID } from 'crypto';

app.use((req, res, next) => {
  req.requestId = req.headers['x-request-id'] ?? randomUUID();
  res.setHeader('X-Request-ID', req.requestId);
  next();
});
```

Then pass `requestId` into Pino log calls on all request handlers so fire-and-forget
operations can be traced back to the originating request. Add it to the Pino child
logger pattern if one exists:

```js
req.log = logger.child({ requestId: req.requestId });
```

Do not thread `requestId` through every single function call — just make it available
on `req` and use `req.log` in handlers. The goal is traceability, not perfect propagation.

---

## Fix 4 — Stop leaking err.message to clients (P1)

**Severity:** Medium
**Files:** `feedService.js:105,150`, `shellService.js:385,458,479`

**Problem:** `err.message` is returned directly to clients, potentially exposing
database schema details, connection strings, and internal error information.

**Fix:** In each catch block that currently returns `err.message` to the client,
replace with a generic message. Keep the full error logged server-side via Pino:

```js
// Before
return res.status(500).json({ error: err.message });

// After
logger.error({ err, requestId: req.requestId }, 'Feed fetch failed');
return res.status(500).json({ error: 'Something went wrong. Please try again.' });
```

Go through every catch block in `feedService.js` and `shellService.js` and apply this.
Do not change the HTTP status codes — only replace the exposed message content.

---

## Fix 5 — Add Zod schemas to 9 unvalidated write endpoints (P1)

**Severity:** Medium
**File:** `mainController.js` and relevant schema files in `roraArch/schemas/`

**The 9 endpoints missing validation:**
1. `POST /pullUser`
2. `POST /notifications`
3. `POST /updateTag`
4. `POST /remove`
5. `POST /friend-request/cancel`
6. `POST /inbox/read`
7. `POST /inbox/dismiss`
8. `POST /inbox/action`
9. `PATCH /settings`

**Fix:** For each endpoint:
1. Read the request body shape it currently expects (from the controller logic)
2. Create a Zod schema in `roraArch/schemas/` following the existing schema patterns
3. Add schema validation at the top of the controller handler using the same
   validation pattern already established in the codebase
4. Return `400` with a structured error if validation fails — match the existing
   error response format

Keep schemas minimal but correct — validate required fields and their types.
Do not add optional fields that aren't already used.

---

## Fix 6 — Rate limit missing endpoints (P1)

**Severity:** Medium
**Files:** `mainController.js`, `verseController.js`, `rateLimit.js`

**The ~15 endpoints missing rate limits (prioritized):**

**Immediate priority (DoS vectors):**
- `GET /rora/main/profile/:username` or equivalent profile aggregation endpoint — 10 req/min per user
- `POST /verses/join` — 5 req/min per user
- `POST /verses/event` — already has 120/min for feed events, apply same to verse event ingestion

**Secondary priority:**
- `POST /inbox/read`, `POST /inbox/dismiss`, `POST /inbox/action`
- `POST /saved/toggle`
- `POST /friends-corner/seen`
- `PATCH /presence/heartbeat`, `PATCH /presence/status`
- `POST /connectors/link`
- All `/cockpit/*` operations

**Fix:** Apply rate limiters using the existing `rateLimit.js` patterns.
Do not create new rate limit configurations from scratch — use or extend what already exists.
Apply the most permissive reasonable limit for secondary endpoints (30 req/min per user)
and the strict limits for DoS vectors as listed above.

---

## Fix 7 — Fix computeDailyStats transaction safety (P1)

**Severity:** Medium
**File:** `computeDailyStats.js`

**Problem A:** Delete+insert is not wrapped in a transaction. If the script crashes
between delete and insert, that day's stats are permanently lost.

**Problem B:** `.limit(50000)` cap silently drops events beyond that count with no warning.

**Fix A:** Wrap the delete and insert operations in a Supabase transaction or RPC.
If Supabase JS client transactions are not available, convert to a database RPC that
does both operations atomically.

**Fix B:** After the `.limit(50000)` query, check if the result count equals 50000.
If it does, log a structured warning via Pino (not console.log):
```js
if (events.length === 50000) {
  logger.warn({ date: targetDate }, 'computeDailyStats hit 50K event cap — stats may be incomplete');
}
```

---

## Fix 8 — Fix purgeVerseSubaccounts missing table cleanup (P1)

**Severity:** Medium
**File:** `purgeVerseSubaccounts.js`

**Problem:** The script purges deactivated subaccounts but misses cleanup of 5 dependent
tables, leaving orphaned rows that persist indefinitely:
- `verse_feed_events`
- `verse_feed_user_profiles`
- `verse_activity_events`
- `verse_board_items`
- `verse_chat_messages`

**Fix:** After the existing subaccount purge logic, add delete operations for each
of these tables where the `subaccount_id` (or equivalent FK column) matches the
purged subaccount IDs. Follow the existing pattern in the script — batched, with
per-table error handling that logs failures but continues to the next table.

Read the schema for each table first to confirm the correct FK column name before
writing the delete queries.

---

## Fix 9 — Create missing operational scripts (P1)

**Severity:** Medium-High
**Location:** Scripts directory (wherever `cleanupActivityRetention.js` lives)

Create 2 new scripts following the exact pattern of `cleanupActivityRetention.js`
(batched, idempotent, per-table error handling, Pino logging):

**Script A: `cleanupInboxRetention.js`**
- Delete `inbox_events` rows older than 30 days where status is `dismissed` or `archived`
- Delete `inbox_events` rows older than 90 days regardless of status
- Batch size: 5000 rows per iteration
- Schedule: daily (document the recommended cron time in a comment at the top)

**Script B: `reapStaleEmbedJobs.js`**
- Find `verse_embedding_jobs` rows where status is `locked` and `updated_at` is
  older than 30 minutes
- Reset their status back to `pending` so they can be reprocessed
- Log the count of reset jobs per run
- Batch size: 100 rows per iteration (smaller batch — these are high-value jobs)
- Schedule: every 15 minutes (document in comment)

Do not add these to any cron schedule in code — document the recommended schedule
in a comment at the top of each file. Cron configuration lives in Railway dashboard.

---

## Fix 10 — Fix reque_embed_jobs.js issues (P1)

**Severity:** Low-Medium
**File:** `reque_embed_jobs.js`

**Problem A:** No default LIMIT — fetches all qualifying posts into memory.
**Problem B:** Stray `1` on line 309.

**Fix A:** Add a `.limit(500)` to the initial fetch query. Add a comment explaining
this is a safety cap — if more than 500 jobs need requeuing, the script should be
run multiple times or the cap raised deliberately.

**Fix B:** Remove the stray `1` on line 309. Read the surrounding context first
to confirm it is genuinely orphaned and not part of an expression.

---

## Fix 11 — Sanitize PostgREST filter inputs (P1)

**Severity:** Medium
**Files:** `identityModel.js:103–109`, `verseModel.js:724`, `mainContentModel.js:71,77`,
`contentDeliveryService.js:71–72`

**Problem:** User input is interpolated directly into Supabase `.or()` filter strings.
PostgREST filter syntax characters (commas, periods, parentheses, colons) in user input
can alter query filter logic.

**Fix:** Add a sanitization helper that escapes PostgREST special characters before
interpolation. Place it in `shared/` or equivalent:

```js
// Escape characters that have meaning in PostgREST filter syntax
export function sanitizePostgrestValue(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/[(),]/g, '');  // remove filter-syntax chars
}
```

Apply this to every place user-supplied values are interpolated into `.or()`,
`.filter()`, or `.ilike()` calls with dynamic values. Read each call site to
understand what the user input is before applying — do not blindly apply to
system-generated values.

---

## Fix 12 — Fix rate limiter fail-open behavior (P1)

**Severity:** Medium
**File:** `rateLimit.js:107–121`

**Problem:** If Redis connection fails, the rate limiter fails open — all rate limits
are bypassed. An attacker who causes Redis failure bypasses all rate limiting.

**Fix:** Read the current fail-open logic first. Then add a fallback in-memory
store that activates when Redis is unavailable, rather than bypassing entirely:
- When Redis ping fails, log a `logger.error` alert and switch to the in-memory
  store for that request
- The in-memory store is per-process and resets on restart, but it prevents
  total bypass
- Log each Redis failure once per minute (not per request) to avoid log flooding

If the existing rate limiter library already supports a fallback store option,
use that rather than building custom logic.

---

## Fix 13 — Fix realtimeTokenService config leak (Low)

**Severity:** Low
**File:** `realtimeTokenService.js:63`

**Problem:** Returns `"SUPABASE_JWT_SECRET is not set"` revealing configuration details.

**Fix:** Replace with a generic message:
```js
// Before
throw new Error('SUPABASE_JWT_SECRET is not set');

// After
throw new Error('Realtime token service is not configured correctly');
```

Keep the specific message in a server-side log:
```js
logger.error('SUPABASE_JWT_SECRET environment variable is missing');
throw new Error('Realtime token service is not configured correctly');
```

---

## Fix 14 — Create top 5 missing database indexes (P0)

**Severity:** High
**Location:** A new migration file

**Create a migration** that adds composite indexes for the 5 highest-traffic
unindexed query patterns identified in the audit:

```sql
-- 1. Inbox events — most queried by user + status + time
CREATE INDEX IF NOT EXISTS idx_inbox_events_user_status_created
  ON inbox_events (user_id, status, created_at DESC);

-- 2. Inbox events — idempotency key lookup
CREATE INDEX IF NOT EXISTS idx_inbox_events_idempotency
  ON inbox_events (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 3. Friends — user_id lookup
CREATE INDEX IF NOT EXISTS idx_friends_user_id
  ON friends (user_id);

-- 4. Post likes — post + user lookup (also needed for UNIQUE constraint)
CREATE INDEX IF NOT EXISTS idx_rora_post_likes_post_user
  ON rora_post_likes (post_id, user_id);

-- 5. DM messages — thread + time
CREATE INDEX IF NOT EXISTS idx_dm_messages_thread_created
  ON dm_messages (thread_id, created_at DESC);
```

Run this migration. Use `CREATE INDEX CONCURRENTLY` if the tables already have
significant data and the DB supports it, to avoid locking.

After running, add 5 more indexes in a second migration for:
- `verse_feed_events(subaccount_id, verse_type)`
- `rora_comments(post_id, created_at DESC)`
- `verse_chat_messages(verse_type, channel_key, created_at DESC)`
- `verse_activity_events(recipient_sub_acc_id, verse_type)`
- `friend_activity_events(friend_user_id, created_at DESC)`

---

## Fix 15 — Add UNIQUE constraint for post likes (Low)

**Severity:** Low
**Location:** Migration file (can be same migration as Fix 14)

**Problem:** `rora_post_likes(post_id, user_id)` UNIQUE constraint is required by
`toggleLike` logic but no migration creates it. Concurrent like requests can create
duplicates.

**Fix:** Add to the migration:
```sql
ALTER TABLE rora_post_likes
  ADD CONSTRAINT uq_rora_post_likes_post_user
  UNIQUE (post_id, user_id);
```

Run this after the index in Fix 14 since the index already covers this column pair.

---

## Fix 16 — Replace pollSpotifyActivity duplicate crypto helpers (Low)

**Severity:** Low
**File:** `pollSpotifyActivity.js:33–64`

**Problem:** Encryption helpers are duplicated from the main codebase. Format changes
in main code would silently break token decryption.

**Fix:** Import the shared encryption helpers from their canonical location in the
main codebase instead of redefining them. Read both implementations first to confirm
they are identical before removing the duplicate. If they diverge for any reason,
document why before choosing which to keep.

---

## What this patch does NOT do

These are intentionally deferred — do not attempt them:

- **No FK cascade constraints** — application-level cleanup works at beta scale.
  User deletion flow doesn't exist yet. Address post-beta.
- **No caching layer** — user profile/settings/verse metadata caching needs
  architectural decisions about invalidation. Address when approaching 1K users.
- **No overview poll optimization** — can reduce polling frequency as interim measure
  if needed. Queue-based approach is post-beta work.
- **No friend activity fan-out queue** — inline fan-out works at beta scale.
- **No full test suite** — expand post-beta.
- **No RLS enablement** — service-role key is secure as long as middleware is correct.
  Enable as defense-in-depth post-beta.
- **No like toggle atomicity via RPC** — the UNIQUE constraint in Fix 15 prevents
  duplicates at DB level. Full atomic RPC is a post-beta optimization.
- **No `updateTagWeights` batch conversion** — N+1 pattern is acceptable at beta
  scale. Convert to batch RPC when tag volume becomes measurable.
- **No `listThreadsFromDb` pagination** — 3000-row limit is fine for beta user count.
- **No in-memory cache migration to Redis** — `runtimeStore.js` filesystem JSON
  works in single-process Railway deployment. Address when horizontally scaling.

---

## Verification checklist — run before submitting

- [ ] `npm run build` (or equivalent) — succeeds with no errors
- [ ] `GET /health` returns `200` with supabase/session/redis checks
- [ ] Feed endpoint returns paginated response with `nextCursor` — confirm max 50 posts per request
- [ ] `npm audit` on backend — no new high/critical vulnerabilities introduced
- [ ] All 9 previously unvalidated endpoints now return `400` with structured error on bad input
- [ ] Migration ran successfully — confirm indexes exist via `\d inbox_events` or equivalent
- [ ] `computeDailyStats.js` — manually verify transaction wrapping is correct by reading the diff
- [ ] `purgeVerseSubaccounts.js` — confirm the 5 new table cleanups are present in the diff
- [ ] Both new scripts (`cleanupInboxRetention.js`, `reapStaleEmbedJobs.js`) exist and are readable
- [ ] No `err.message` returned to clients in `feedService.js` or `shellService.js`

## Output — write a report when done

Structure the report as follows so it can be used for cross-system analysis:

```
# Rora Backend Fix Report

## Fixes Completed
[List each fix number, what was done, files changed, line numbers]

## Fixes Partially Completed
[Anything that couldn't be fully implemented and why]

## Fixes Skipped
[Anything from the brief that was not attempted and why]

## New Issues Found During Implementation
[Anything discovered while reading/fixing that wasn't in the original audit]

## Verification Results
[Results of each checklist item]

## Files Changed
[Complete list of every file modified]
```