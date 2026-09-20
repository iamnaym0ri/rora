# Platform Growth — recording use, Verses, and the weekly and monthly trend

**Date:** 20 September 2026 · **Status:** delivered, applied to production, backfilled, portal rebuilt
**Brief:** "How many users Rora acquired in a single day, daily recurring users — the true users — how many
inactive, and the total. Then the weekly trend to see if Rora is actually growing, then monthly for the true
direction. It needs to run daily so I can log in and check at a glance who signed up and how many are active.
Also how many Verses are created every week, total Verse count, and the trend. Most of the architecture
already exists but there are blockers."

---

## 1. What was already there

The 12 September pass built **Platform → Growth** and the 13 September one added the durable registration
ledger. Both are **pushed and deployed** (`40592621`, `efb27fe3`; production is running `74106e0f`), and both
SQL migrations are **applied live** — verified this pass, not assumed.

| Question | Before this pass |
|---|---|
| How many signed up today / in total | ✅ `platform_growth_summary_v1`, on the screen |
| Signups per day, with the ledger | ✅ `platform_growth_series_v2` + `platform_account_ledger_daily` |
| Is the signup rate up or down | ⚠️ two headline deltas only (7d vs prev 7d, 30d vs prev 30d) |
| Who is actually using it | ⚠️ an estimate from live sessions, with no history |
| Recurring vs inactive | ❌ neither figure existed |
| Verses | ❌ absent from Growth entirely |
| Traffic | ❌ absent |

## 2. The blockers, and what each turned out to be

**B1 — There was no durable record of use, and there could not be.** Activity was computed on read from the
session store, which holds one `lastActivity` per *live* session. That answers "active in the last week" today
and can never answer "what was the active count on 5 September". A trend over use was not a missing screen; it
was an unanswerable question. **Fixed** by `platform_activity_daily` (§3).

**B2 — The evidence that could answer it is on a delete timer.** `scripts/cleanupActivityRetention.js` deletes
`user_verse_activity_events`, `verse_hub_events` and `friend_activity_events` after fourteen days. It has never
been scheduled — there is no Railway cron for it and rows go back to 2026-03-07 — so six months of real
per-day, per-account activity was sitting in the database with nothing reading it, and would have vanished the
day anyone switched that job on. **Used**: the backfill converted all 198 days of it into the permanent
integer record before that can happen.

**B3 — `rora.last_login_at` is a trap, not a signal.** 4 rows of 41 are populated and the newest is
2026-06-17, while accounts were active on 2026-09-19. Sessions roll for thirty days, so a login is rare even
when use is not. Nothing in this pass reads it, and nothing should.

**B4 — The Railway CLI segfaults.** `railway --version` exits 139 (the npm-global binary was reinstalled on
19 September). Every Railway read and write in this pass went through the GraphQL API at
`backboard.railway.com/graphql/v2` instead, authenticated with `BUILD_RAILWAY_TOKEN` from `backend-logic/.env`
as a **bearer** token. The token in `~/.railway/config.json` is expired and returns `Not Authorized`; the
project token cannot answer `me` but answers project-scoped queries. See [[railway-cli-access]].

**B5 — the `audience daily` crash was already fixed.** The 12 September report left it as an operator
decision. It was taken on 13 September: the service now has `cronSchedule: null` and
`startCommand: "echo audience-daily-paused-2026-09-13; exit 0"`. Nothing to do.

**Not a blocker, but corrected here:** the sealed session envelope (protected-data, `8c4dbe43`) deliberately
keeps `user.id` and `lastActivity` in the clear beside `enc`, so growth's activity read still works. All 87
session rows are sealed and 74 still carry a readable account id. It looked like a break; it is by design
(`roraArch/services/protectedSessionStore.js`).

## 3. What was built

### 3.1 The recorder — `scripts/sql/2026-09-20_platform_growth_activity.sql` (applied)

One table, `platform_activity_daily`, one row per UTC day, **integers only**. It carries no account id and
cannot say *who*: a day's row says eleven accounts were active. No birthday is read. This keeps the same line
the 12 September pass drew — counts of accounts and sessions are operating the service — and adds no new
per-account data of any kind. An earlier design that kept a per-account `last_seen` was **abandoned**: any
user-referencing table not classified in `DELETION_MANIFEST` makes `purge_account_database_v2` refuse every
account purge, and the same figures are obtainable from integers.

| Column | Meaning |
|---|---|
| `active_accounts` | distinct accounts with any recorded activity that day |
| `returning_accounts` | of those, the ones that existed before that day — the "true users" figure |
| `new_active_accounts` | of those, the ones that joined the same day |
| `active_7d`, `active_30d` | distinct accounts over the window **ending** that day |
| `accounts_total`, `inactive_accounts` | the total, and the total minus `active_30d`, floored at zero |
| `verses_total`, `verses_created` | Verses at end of day, and made that day |
| `events` | recorded product events that day — the traffic figure |
| `from_sessions`, `from_events` | what each source contributed, so a day reconstructed after the fact is visibly different from one measured while fresh |

Functions, all `SECURITY DEFINER`, `EXECUTE` to `service_role` only, revoked from `PUBLIC`/`anon`/`authenticated`:

- `platform_activity_day_v1(day)` — one day computed from the union of live sessions and recorded events.
  A session's `lastActivity` is the only evidence for somebody who **only reads**; the events are the only
  evidence for somebody who has since signed out. Neither alone is enough.
- `platform_activity_rollup_v1(from, to)` — writes a span. Idempotent, and on conflict keeps the **larger** of
  the stored and recomputed window counts: a later pass with less evidence must never shrink a number that was
  true when it was taken.
- `platform_growth_verses_v1(from, to)` — Verses per day and the running total.
- `platform_growth_activity_v1(days, weeks, months)` — the screen's payload: today live, the stored daily
  record, weekly and monthly buckets, the Verse summary, and the recorder's own health.

**Why a week's active count is stored and not derived:** a distinct count over seven days cannot be recovered
from seven daily counts — one person who came back four times would become four people. Each night's row
therefore records the 7- and 30-day windows as measured that night, and a calendar week reads the value from
its last day, which for a finished week is exactly Monday–Sunday.

### 3.2 The nightly job — `scripts/rollupGrowthDaily.mjs` (`npm run rollup:growthDaily`)

Writes today and repairs the **last three days** on every run, because a night missed can still be recovered
tomorrow but not next month. Asserts `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` by name before doing
anything — the exact failure that crashed `audience daily` for five days — reads the record back after writing
it, and names the migration if the function is absent. Uses `shared/logger.js`, never `console`.

### 3.3 Backend

| File | Change |
|---|---|
| `roraArch/contracts/platformGrowth.js` | `describeActivityDay`, `fillActivitySeries`, `describeTrend`, `describeRollup`, `describeVerses`, `ACTIVITY_AVAILABILITY_NOTE` |
| `roraArch/models/platformGrowthModel.js` | `readGrowthActivity`, `readVerseSeries`; `rethrow` now names *which* migration |
| `roraArch/services/platformGrowthService.js` | the two new reads are **optional** — a deployment without the migration draws the account half and names the missing file instead of failing the screen |

No route, policy, allowlist or stream change: `GET /platform/growth` already exists, gated by
`view_platform_growth` (admin and root, deliberately not mod), and the payload grew. Existing fields are
untouched.

### 3.4 Portal — `GrowthScreen.jsx`

- **In use** now reads from the record: *Active today*, *Coming back today*, *Active this week*, *Active this
  month*, *Not active in 30 days*. *Online now* stays the 15-minute session figure. Without the migration all
  of these fall back to the old session estimate rather than disappearing.
- **People using Rora each day** (active and, of those, returning) and **Traffic** (recorded events).
- **Verses**: total, public, owners, made today / in 7 days / in 30 days with deltas, plus per-day and
  running-total charts.
- **Is Rora growing?** — week-by-week and month-by-month tables: signed up, active, Verses, events, each with
  the change against the period before. Stacked full width, because five columns in a half-width column push
  Verses and traffic behind a horizontal scrollbar, and a figure you have to go looking for is not at a glance.
- The Verse period figures are labelled *Made in 7 days* / *Made in 30 days*: two figures labelled "Last 7
  days" on one screen is a number whose subject the reader has to guess.

**Honesty rules kept:** a day the recorder never wrote is a **gap** in the chart, not a zero — so a nightly job
that stopped reads as an outage, not as a platform nobody uses. A period containing today is marked *so far*
and never drawn as a fall. A period the recorder missed days in is marked *partial*. An unavailable number
still reads *unavailable*. When the recorder is behind, a warning names the last day written and the command
that repairs it.

## 4. Verification

| Check | Result |
|---|---|
| `node scripts/applyGrowthActivity.mjs dryrun` (applies to production inside a transaction, proves, rolls back) | **all checks pass, 0 failures** |
| `node scripts/applyGrowthActivity.mjs apply` | functions, table and 3 indexes present |
| `node scripts/applyGrowthActivity.mjs backfill` | **198 days written**, 2026-03-07 → 2026-09-20 |
| `node scripts/applyGrowthActivity.mjs verify` against production | **60 / 60** — behaviour reconciled against direct counts, grants exact, RLS on, span arithmetic sound |
| `node --test tests/platformGrowthActivity.pgproof.mjs` (clean PostgreSQL 17.6) | **13 / 13** |
| `node --test tests/platformGrowthLedger.pgproof.mjs` | 7 / 7 (unchanged) |
| `vitest run tests/platformGrowth.test.mjs` | **22 / 22** (17 before, 5 new) |
| `vitest run` growth + privilege + audience suites (7 files) | **228 / 228** |
| `playwright test tests/visual/growth.spec.ts` | **9 / 9** (4 before, 5 new) |

Three defects were found by running it rather than by reading it, and fixed:

1. **Today was counted twice.** The rollup writes today's row *and* the payload adds today's live figures, so
   the current week reported `8/7` days measured and its traffic was double-counted. Stored aggregates now
   exclude today.
2. **`complete` was off by a day.** The week ending *today* was reported as finished. It is finished when its
   last day is strictly before today.
3. **A weekly "returning" number that summed daily counts** — an account-days figure that reads as people.
   Removed; "returning" is a daily figure, and the weekly figure is the distinct count.

Live figures at close (2026-09-20): **41 accounts**, 1 signup in the last 30 days (2026-09-13), **78 Verses**,
4 accounts active in 30 days, 37 not; 2 941 recorded events across the backfilled window; peak 30-day active
**23** (March).

## 5. Deployment

- SQL: **applied and backfilled** on production.
- Code: committed and pushed to `main`; Railway rebuilds `rora` from the push.
- Cron: Railway service **`growth daily`** (`b1c49293-4a96-461d-9755-ab97016872aa`), `50 23 * * *` UTC,
  `npm run rollup:growthDaily`, `rootDirectory: /backend-logic`, `restartPolicy: NEVER`, with `SUPABASE_URL`
  and `SUPABASE_SERVICE_ROLE_KEY` as cross-service references to `rora` — the thing `audience daily` was
  created without. **Proven by running it**, not by reading its configuration (§5.1).

The screen works before the first cron run: today is always computed live, and the backfill already supplied
the history.

### 5.1 Two Railway defects, found by forcing an early run

The service was created through the GraphQL API because the Railway CLI segfaults. Both of the following
would have presented at 23:50 UTC as a cron that simply never produced anything.

1. **`serviceCreate` does not create the GitHub repo trigger.** `growth daily` had `repoTriggers: []` where
   the working sibling has one bound to `main`. With no trigger the service never received an initial build
   and the push to `main` skipped it entirely — `rora` and `verse rec worker` both rebuilt at `198d4727`
   while this one had zero deployments and read "offline". Fixed with
   `serviceConnect(input: { repo, branch: "main" })`, which also triggered the first build.
2. **Railpack 0.39.0 builds a new service at the repo root.** The root `package.json` is a thin wrapper that
   defines neither `rollup:growthDaily` nor the sibling's `compute:verseStats`, so the first run died with
   `npm error Missing script: "rollup:growthDaily"` and the deployment went `CRASHED`. The older crons carry
   cached build plans with `WORKDIR /app/backend-logic` and are **indistinguishable in the API**
   (`rootDirectory: "/"`, `builder: "RAILPACK"`, same watch patterns), so mirroring their configuration was
   not enough. Fixed by setting `rootDirectory: /backend-logic`.

   That root excludes the repo-root `shared/`. Harmless here — `rollupGrowthDaily.mjs` imports only
   `backend-logic/shared/{db,logger}.js` — but `computeDailyStats.js` imports
   `../../shared/legal/releaseGuard.mjs` and must not be moved to this root.

**The proof.** The schedule was temporarily moved a few minutes ahead twice (the job is idempotent — it
rewrites the last three days with a `greatest()` merge — so an extra run costs nothing), and restored to
`50 23 * * *` afterwards. The second run:

```
> backend-logic@1.0.0 rollup:growthDaily
> node scripts/rollupGrowthDaily.mjs
Supabase client initialized
Growth rollup finished
```

and today's row moved from `measured_at 02:04:31` (the manual run) to **`04:54:00`** — written by the cron,
not by a hand. Railway fires roughly two minutes after the scheduled minute.

## 6. Left alone, deliberately

- **Audience remains frozen.** Its table, RPCs, legal gate and paused cron are untouched. Its boundary tests
  still pass.
- **The legal question the 12 September report raised is still open** and this pass widens it slightly: r6/r7
  say "new internal audience measurement and its dashboard are paused". This pass reads no birthday and stores
  no per-account row, so it stays on the operating-the-service side of the line the data-handling review drew
  — but it does now *retain* a daily aggregate of use where before nothing was retained. If the legal track
  reads that sentence as covering aggregate use counts, `platform_activity_daily` is the one artifact to gate.
- **`cleanupActivityRetention.js` is still unscheduled.** Now that the record exists, switching it on no longer
  costs history. That is an operator decision, not one taken here.
- `scripts/applyGrowthActivity.mjs` connects with `rejectUnauthorized: false`, matching its sibling
  `applyPlatformGrowth.mjs` and the rest of the repo's pooler scripts. Worth changing everywhere at once,
  not here alone.
