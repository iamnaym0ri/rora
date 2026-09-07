# Platform Audience — daily signups, retention and age

**Date:** 7 September 2026 · **Status:** delivered, with one prepared migration and one job to schedule

A new admin-panel view — **Platform → Audience** — showing how the platform is
doing over time: new signups, returning users, the running total, inactive
accounts and the age distribution, all per day. Admin and root only.

---

## The finding that shaped it

Before writing anything I traced what each metric could honestly be made of.
**Two of the five requested figures had no historical source.**

| Metric | Source | History |
|---|---|---|
| New signups | `rora.created_at` | Complete. Derivable for any past day. |
| Total accounts | `rora`, cumulative | Complete, with one caveat below. |
| Average age | `rora.birth_date` | Complete for accounts that have one — currently a **partial** subset. |
| Active / returning | the `session` store | **Rolling 30-day window.** No history. |
| Inactive | derived from activity | Needs accumulated history. |

The session store is `connect-pg-simple` with `rolling: true`, a 30-day idle
expiry and a prune every 15 minutes. It answers *"who is active now"* exactly
and *"who was active in March"* not at all. `user_verse_activity_events` exists
but is Verse-scoped, so using it would have reported most of the main-app
population as inactive.

So the design is: **capture activity daily while it is still in the window, and
keep counts.** Signups, totals and ages are recomputed from account records
whenever they are asked for, and can be backfilled across all history.

Everything that follows is a consequence of that split.

---

## What was built

**Backend**

| File | What it does |
|---|---|
| `roraArch/contracts/audienceMetrics.js` | The definitions. Pure, testable, no DB — day keys, age arithmetic, band histogram, series gap-filling, range summaries. |
| `roraArch/models/audienceDailyModel.js` | The three sources, kept apart: account records, the session store, the daily record. |
| `roraArch/services/audienceMetricsService.js` | Composes a range for the panel; computes one day for the job. |
| `privilegeRouter.js` → `GET /platform/audience` | Read-only, `assertCan(actor, "view_platform_audience")`. |
| `privilegePolicyGate.js` | `view_platform_audience: "admin"` — root inherits. |
| `privPortalRouteAllowlist.js` | The path, from which the dev proxy is computed. |
| `roraArch/services/audienceScheduler.js` | The in-process hourly recorder — this codebase has no cron. |
| `scripts/computeAudienceDaily.mjs` | Backfill and manual single-day runs, with `--dry-run` and `--days=N`. |
| `scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql` | The table. **Prepared, deliberately unapplied.** |

**Frontend**

| File | What it does |
|---|---|
| `components/TimeSeriesChart.jsx` | An ordered time series. A gap **breaks the line** and is shaded. |
| `screens/AudienceScreen.jsx` | Five headline figures, four charts, the age distribution, a period picker. |
| `portal/destinations.js`, `App.jsx`, `AccessGate.jsx` | The destination, the route and the tier the denial names. |

---

## The rules this feature enforces

Consistent with the rest of the pass, and each one is tested:

* **A day nobody measured is not a day with a value of zero.** Gaps break the
  line and are shaded; the legend counts them. Drawing them at zero would put a
  trough in a growth chart that describes an outage.
* **`null` is not `0`.** An unmeasured figure renders as *unavailable*, in a
  different weight and colour from a measured one.
* **The average age always carries its denominator.** Coverage below 50% is
  badged `partial coverage`. An average over 38% of accounts is a real number
  about 38% of accounts.
* **Growth needs two known ends.** From one recorded day it is `null`, not 0.
* **Returning excludes first-day signups.** Counting them as both new and
  returning is how a growth chart flatters itself.
* **Inactivity cannot exceed the evidence.** The threshold is clamped to the
  session window; claiming "inactive for 60 days" from a store that forgets
  after 30 would be certainty it does not have.
* **Today is kept apart.** A partial day is shown separately and labelled, never
  merged into a chart of complete ones.
* **Before the migration is applied, the panel says so** — naming the SQL file
  and the job — rather than drawing an empty chart that reads as *no users*.

### And what it deliberately does not store

**Counts only.** No user ids, no per-user activity trail, no session
identifiers. A per-user activity log would be a new store of personal data with
its own retention and erasure obligations — and with account-deletion and legal
retention work in flight, adding one for a growth chart would create an
obligation to answer a question that aggregate counts already answer. Ages are
stored as a band histogram and a mean, never as a list.

---

## Two caveats worth knowing before reading the numbers

* **A historical total is the record as it stands today.** An erased account is
  purged — there is no soft-delete column — so a cumulative curve is not "what
  the total was on that day". Stated on the figure itself.
* **Age coverage is partial** while the birthday backfill is in progress. The
  distribution is a real shape for the accounts that have one, and the screen
  says so under the chart.

---

## Three defects found while building it

1. **`new Date(null)` is the epoch, not an invalid date.** An absent range bound
   would have become 1 January 1970 and requested a fifty-six-year range without
   erroring. Caught by a test written before the fix. *(This trap is already in
   the project's memory notes; it still landed.)*
2. **Growth from a single data point was reported as 0.** First and last were
   the same row. It is `null` now.
3. **The sticky page heading was 84% opaque**, not opaque — `--portal-panel` is
   `rgba(0,0,0,0.84)`, overriding a rule whose own comment said *"the background
   is opaque because content scrolls behind it"*. Content ghosted through the
   title on **every** screen in the portal; it only became visible on a page
   tall enough to scroll a chart behind it. Fixed portal-wide.

A fourth was found by looking at the render: signups (~100/day) and active users
(~7,000/day) shared a y-axis, so the signup line was flat against the bottom of
the plot — the number an operator most wants was the one they could not read.
They are separate charts now. A second y-axis was rejected: two axes let any two
series be drawn to look correlated.

---

## Verification

| Suite | Result |
|---|---|
| `tests/audienceMetrics.test.mjs` | **29 / 29** — definitions, gaps, coverage, epoch trap, band completeness |
| `tests/privilegeListContracts.test.mjs` | **42 / 42** — includes 8 audience route tests (tier gating, day-key parsing, window clamping, live/recorded separation) |
| `tests/audienceScheduler.test.mjs` | **10 / 10** — immediate run, same-day upsert, day close, activity preservation, missing-table stop, retry after an ordinary failure, no overlap |
| `harness/verify-audience.mjs` | **29 / 29** in a real browser |
| `verify-r7-routes.mjs` | **9 / 9** — now 45 routes × 3 tiers, 0 mismatches, 0 page errors |
| `verify-r7-visual.mjs` | **18 / 18** — 25 screens × 7 viewports, after the header fix |
| `verify-r2/r3/r4/r5` | unchanged and green |
| `privPortalProductionBoundary` | **9 / 9** against the rebuilt artifact |

The browser checks cover the states that are easy to get wrong, not a tidy
month of numbers: a mod refused *and* not offered the destination, three
unrecorded days, ten recorded days with no measurable activity, 38% age
coverage, and the pre-migration state.

The one remaining backend failure is the known third-party one in
`middlewares/requireAuth.js` — re-proved by stashing that file (74/74 without
it) and restored.

---

## To turn it on

```bash
# 1. Apply the table (an operator decision — this pass does not touch production)
psql "$DATABASE_URL" -f backend-logic/scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql

# 2. Backfill the history that CAN be recomputed
node backend-logic/scripts/computeAudienceDaily.mjs --backfill --days=365
```

That is the whole setup. **No cron is involved.**

Until step 1, the panel is reachable and explains exactly what is missing.

### What the backfill is for

Signups, totals and the age snapshot are recomputed from account records, so
they can be reconstructed for **any** past day at any time — `rora.created_at`
and `birth_date` are still there for every account ever created. Without the
backfill the chart shows one day on its first morning; with it, a year of
signup and growth history appears immediately.

It cannot backfill activity. Active, returning and inactive come from live
sessions, and a past day's sessions are gone — so a backfilled day carries
`activity_recorded: false` and the panel shows those days as *without a value*
rather than as zero. That is what stops a backfilled year from looking like a
year in which nobody used the product.

### Why there is no cron

`server.js` states it in its own words: **"this codebase has no cron config at
all."** There is no `railway.json`, no `Procfile`, no crontab. Every recurring
job here is either a `setInterval` in the listen callback (seed promotion, three
retention cleanups) or a `start*Scheduler()` module called from it (account
lifecycle, moderation review, interpretation, automation, observer).

So the recurring run is `roraArch/services/audienceScheduler.js`, following that
second shape. It runs **hourly**, not daily, for three reasons — and the third
is the one that matters:

1. `upsert` on the day key means a re-run refines rather than duplicates.
2. A restart or a deploy does not skip a day.
3. A process that only fires at midnight misses the day entirely if it restarts
   at 23:55 — and that day's activity is then unrecoverable.

It closes the previous day on the first tick after midnight, and **never
overwrites measured activity with a backfill's nulls**. Closing the previous day
runs in its own try/catch, so a failure there cannot cost today its record —
today's activity is the thing that cannot be recovered later.

A missing table stops it once with a log line naming the migration, rather than
erroring daily forever for a feature nobody turned on. `RORA_AUDIENCE_SCHEDULER=false`
disables it; `RORA_AUDIENCE_SCHEDULER_INTERVAL_MS` changes the cadence.

**One line of wiring is still outstanding.** `server.js` currently carries
uncommitted third-party work, so it was left alone. When it is free, the
scheduler needs the same two lines every other scheduler here has:

```js
import { startAudienceScheduler } from "./roraArch/services/audienceScheduler.js";
// …beside startAccountLifecycleScheduler() at server.js:395
startAudienceScheduler();
```

Until that line lands, run `node scripts/computeAudienceDaily.mjs` daily by hand
or from whatever scheduler you prefer — the script and the in-process recorder
write the same row.
