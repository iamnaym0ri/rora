# #2956: activity-event retention isn't pruning (map, cause, fix; release BLOCKED by a 2 Dec build bug)

Request #2956 (owner, 4 Dec: "have the server fix that activity events gap"). Server agent, rora-Server.
Production reads: read-only (`default_transaction_read_only=on`), 4 Dec 2026 02:12Z–02:34Z.

## Status

| Step | State |
|---|---|
| 1. Map (read-only) | **Done** (§1, §2) |
| 2. Cause | **Done** (§3) |
| 3. Fix in code + test | **Done:** `039ecab21` (+ `6efd41627`, two legal tests that failed by the clock) |
| 3. API release 2.2.19z.18 | **BLOCKED before any production step.** Release head `1d11ba956` (`server/release-2219z18-r`): Backend Suites and Secret Scan green, **Baseline red**: "Frontend Lint And Build" fails on a calendar bug that started at 00:00 UTC on 2 Dec (§5). The deploy gate (`ciGate.mjs`) and the `main` pre-push freeze check both refuse. Nothing was deployed, tagged or pushed to `main`; `prod-pin` is unchanged |
| 4. Catch-up prune | **Not run** (the owner sequenced it after the release). SQL ready: `~/rora-release-2219z18/prod/catchup.sql` (+ `rehearse.sql`, rolled back) |
| 5. Verify | Pending the release |

## 1. Map: tables with a stated window

Windows "in code" are the ones the code already stated (`scripts/cleanupActivityRetention.js`, `server.js`,
`verseModel.js`, `operationalTelemetryService.js`). The deletion manifest (`roraArch/contracts/accountDeletion.js`)
states no windows: it lists every table here as `PURGE` at account erasure (except `verse_feed_events` and
`verse_seed_asset_events`, which are not in it).

Live Privacy Policy = **r20** (`privacy:2026-11-24.r20`, in effect since 2 Dec; `intendedSelection` in `release.json`)
+ the interim notices that apply to r20 (`backups-interim`, `provider-gifs-privacy`, `cloudflare-edge-check`): none of
the three mentions activity, telemetry or event retention.

| Table | Column | Window (code) | Job before #2956 | Policy line (r20) | Rows | Oldest | Past window |
|---|---|---|---|---|---|---|---|
| `friend_activity_events` | `created_at` | 14 d | none (cron never created) | §3 "Activity. Participation produces … membership activity and event counts"; §10 "as long as its purpose needs it" | 6,304 | 2026-08-24 | **5,815** |
| `user_verse_activity_events` | `created_at` | 14 d | none (cron never created) | same | 2,254 | **2026-03-10** | **2,076** |
| `connector_activity` | `created_at` | 30 d | none | §10 "Other operational and security records: some use 30-, 90-, 180- or 365-day limits" | 0 | – | 0 |
| `verse_classification_tripwire` | `timestamp` | 60 d | weekly timer, **never ran** | §3 "We keep diagnostics to a minimum"; §10 "30-, 90-, 180- or 365-day limits" (60 is not one of the named examples) | 157 | 2026-06-07 | 5 |
| `verse_taste_update_tripwire` | `timestamp` | 60 d | weekly, never ran | same | 42 | 2026-09-01 | 14 |
| `verse_feed_score_tripwire` | `timestamp` | 60 d | weekly, never ran | same | 13 | 2026-09-01 | 13 |
| `verse_tracker_tripwire` | `timestamp` | 60 d | weekly, never ran | same | 2,335 | 2026-09-01 | **1,622** |
| `verse_explore_engagement_tripwire` | `timestamp` | 60 d | weekly, never ran | same | 0 | – | 0 |
| `verse_feed_impressions` | `shown_at` | 30 d | daily timer, **works** (50 runs since 6 Sep, last 3 Dec 03:47Z) | §3 learning "impressions"; §10 "Recommendations: … related history stay until a reset or account erasure" (30 d is shorter) | 8,094 | 2026-11-03 | 264 (one day's lag; next daily run) |
| `verse_operational_events` | `created_at` | 90 d | daily on first emit, **works** | §10 "30-, 90-, …" | 48,992 | 2026-09-05 | 68 (one day's lag) |

**To be deleted by the catch-up** (counts at 02:12Z; they grow by about a day's rows until it runs): friend 5,815,
user-verse 2,076, tripwires 1,654 (5 + 14 + 13 + 1,622) = **9,545 rows**. Impressions and operational events are kept
by their own working jobs and are not in the catch-up.

## 2. Tables with no stated window (not deleted; owner to decide)

| Table | Rows / oldest | Policy coverage |
|---|---|---|
| `verse_hub_events` | 2,353 / 2026-03-07 | **Covered explicitly:** r20 §7 "Verse Hub personalisation and learning … the Hub event history … stay until you reset them or delete your account"; §10 "Recommendations: … until a reset or account erasure". The learning reset (`run_learning_cleanup_v1`) deletes it. Read by the `verse rec worker` cron (7-day window) and the growth rollup |
| `verse_feed_events` | 11,254 / **2026-01-28** | Covered by §3 learning ("impressions, clicks, … likes, saves, searches") and §10 "until a reset or account erasure". **Gap for the owner:** `run_learning_cleanup_v1` does not touch it, and the deletion manifest does not list it (it keys on `subaccount_id`, all 11,254 rows set) |
| `self_verse_signal_events` | 0 | §7 taste learning (user can turn it off). Manifest: PURGE. Not in the learning reset |
| `verse_seed_asset_events` | 56 / 2026-03-27 (all that day) | All rows carry a `subaccount_id`; §3 learning interactions. Not in the manifest |
| `verse_activity_events` (22), `verse_events` (341), `rora_post_views` (198) | – | §3 "Activity" / published content "as long as … needed". No window |

**Never touched (as instructed):** `verse_user_verse_stats`, `verse_user_tag_weights` (incremental upserts written with
each Hub event, not recomputed from these tables), taste profiles and checkpoints, audit/legal/moderation tables,
`platform_activity_daily`, `platform_account_ledger_daily`. **No derived table loses meaning:**
`platform_activity_daily` was designed around the 14-day prune (its SQL says "deleted within a fortnight" and keeps
the larger window count on re-runs); the `growth daily` cron repairs only the last 3 days; `computeDailyStats` reads
`verse_hub_events` (not pruned).

## 3. Cause

1. **The job was never scheduled.** `scripts/cleanupActivityRetention.js` says "Designed to run as a Railway cron job
   (daily at 03:30 UTC)", but no such service exists. Railway's production services with a cron are `builder`,
   `verse rec worker`, `growth daily` and `scrapper` (read 02:20Z). `server.js` says "this codebase has no cron config
   at all". No env flag disables it, and it never failed: it never ran. **Logs** (API deployment `76f1c831`,
   29 Nov 03:40Z – 4 Dec 02:40Z, `logs-check.txt`): "Impression cleanup completed" 4 (daily, as expected),
   "Tripwire cleanup" 0, activity retention 0 ("Activity Retention", "Retention Cleanup", `activity_retention`).
2. **The tripwire pass never fired.** A 7-day `setInterval` in `server.js`; the API never lived 7 days, so
   `platform_process_runs` has 0 `tripwire_cleanup` runs (impressions, message signals and taste checkpoints: 50 each).
3. **Silent by design.** `cleanupTripwireTables` swallows errors, and the observer's `retention.logs` collector shows a
   never-run job as `never_observed`, which raises no anomaly.

## 4. Fix (`039ecab21`, small diff)

- **`roraArch/services/activityRetention.js` (new):** one list of tables and windows (unchanged: 14, 14, 30, and 60
  for the five tripwires). Batched deletes (1,000 ids per batch, at most 50 per table per run). The cutoff is repeated
  on the delete. A failing table never stops the others.
- **One log line per run:** info "Activity retention run completed" with `tables: [{table, days, cutoff, deleted}]`.
- **Fails loudly:** warn "Activity retention run failed" (the same fields + the failing table's code), then throws
  `activity_retention_failed`.
- **`server.js`:** `retentionJob("activity_retention")` 10 min after every start, then every 24 h. It writes a
  `platform_process_runs` row: rows affected, per-table counts and `nextRunAt`. The weekly tripwire timer is folded
  into it.
- **Observer (`observerArch/collectors/closureCollector.js`):** `retention.logs` declares `activity_retention` (daily),
  and **a failed last run is `degraded`** (an earlier success no longer hides it). This produces the observer signal:
  an anomaly candidate. None of the existing 5 jobs has a failed run (checked), so no anomaly is raised today.
- **`scripts/cleanupActivityRetention.js`:** a thin manual entry over the same module (its `--dryRun` and `--days*`
  flags are gone; it had no caller).
- **Legal binding:** `server.js` re-hashed in `shared/legal/release.json`. Integrity PASS (`verifySources:true`).
- No migration, env var, client file or contract change.

**Tests:**

| Check | Result |
|---|---|
| `tests/activityRetention.test.mjs` (new) | **6/6.** Windows pinned. Past-window rows pruned and newer kept in every table (boundaries 13.99 vs 14.01 d, 59 vs 61 d, 29 vs 31 d), in batches of 1. A second run deletes 0. A failing table: warn + `activity_retention_failed`, the others still pruned. Collector: never_observed → healthy → degraded after a failed run. The `server.js` schedule |
| `tests/embedHeartbeatIdle.test.mjs` (same collector file) | 6/6 |
| `node tests/commandPanelFreeze.contract.mjs` | 9813/9813 |
| Whole backend vitest | 429/431 files; the 2 red were `legalRelease` and `photoDnaNotice`. Both are **calendar failures from 2 Dec**: they assert the pre-switch legal state, and they pass with `Date` = 1 Dec. **Fixed in `6efd41627`:** both read `Date` as of the day before `release.effectiveDate` (test-only; 15/15) |
| Hosted CI, `1d11ba956` | Backend Suites **47251307750 green** (whole vitest, security node suites, embed proofs, legal integrity). Secret Scan **47251307848 green**. Baseline **47251307830 red**: only "Frontend Lint And Build" |

## 5. The blocker: the website build has failed by the calendar since 00:00 UTC on 2 Dec

- **What fails:** the build-time prerender `rora-public-documents`
  (`rora-frontend/scripts/publicDocumentsPlugin.mjs`) renders `/terms`, `/privacy` and the legal history and upcoming
  pages with no server answer.
  - Since the bundled upcoming pair's effective date (2 Dec), `legalSelectionPending()`
    (`src/pages/legal/currentLegal.js`, #2700) is true.
  - So `CurrentPolicy` returns its "Loading the version in effect…" frame.
  - That frame calls `useAuth()` with no AuthProvider and throws `Cannot destructure property 'user'`.
- **Effect:** every website build fails: the hosted Baseline job, **the `main` pre-push freeze check** (reproduced
  locally: "PHONE UI FREEZE: ERROR", `freeze-check-pre.log`) and any website deploy. The API deploy gate requires the
  Baseline job, so **no release of any kind can pass** until this is fixed. Production is unaffected: the website live
  now was built on 1 Dec.
- **Not this change:** no client byte changed. z.17's CI on `18f08d1e4` (1 Dec) was green.

**Two ways out (coordinator, with the owner if B):**

- **A. Pin the prerender's clock** (build script only, not in the app bundle). Diff, in `renderPublicDocuments`:
  ```js
  const realNow = Date.now; Date.now = () => Date.parse('2026-12-01T12:00:00Z');
  let markup; try { markup = renderPublicDocument(route.url); } finally { Date.now = realNow; }
  ```
  - Prototyped locally and reverted (not committed): **freeze check PASS, byte-identical:** app 151 files
    `59f3e3c688cdcc3b`, web-phone 206 files `4a546cf3fda02ed4`, against `release/2.2.19z.7`. No re-record.
  - Cost: the static `public-legal/*.html` keep describing the pre-switch pair. That is exactly what production serves
    today, and the app reads the server's pair (r20) once it loads.
  - The server can carry it in 2.2.19z.18 in minutes, if the coordinator assigns the file.
- **B. Render the pair in effect (r20) in the static pages.** The website output changes, so it needs an
  owner-approved `phone:freeze-record-web-phone` and a website release. The file is in the shared client lane.
- **Either way, a second calendar trap:** `InfoPageFrame` prints `© {new Date().getFullYear()}`, so the web-phone hash
  changes on 1 Jan 2027 (freeze check fails again).

## 6. Catch-up prune (ready, not run)

- `catchup.sql`:
  - before and after counts per table;
  - one `DO` block that deletes in batches of 1,000 ids, each batch in its own transaction (`COMMIT` in the loop);
  - the cutoff is `now() - window`, repeated on the delete;
  - it touches only the 8 tables of §1.
- `rehearse.sql`: the same, inside `BEGIN … ROLLBACK`.
- To run as postgres on the data VPS right after the API deploy, under `check_go production-migration`, before the
  job's first scheduled run (10 min after start).
- No triggers and no foreign keys on the 8 tables (checked).
- `friend_activity_events`, `user_verse_activity_events` and `connector_activity` are in the `supabase_realtime`
  publication, so the deletes send delete events (doorbells only) to subscribed clients.

**Note for the owner:**
- The 4 Dec state report already captured the history these rows held (the monthly actives).
- After the prune, that history can't be rebuilt from these tables. `platform_activity_daily` keeps its stored daily
  figures.

## 7. Unresolved (out of scope, not touched)

- **The 2 Dec website-build bug (§5):** the release needs decision A or B.
- **`platform_process_runs`:** 18,424 rows past `retain_until`. `processRunModel.pruneExpired()` has no caller.
- **`platform_probe_observations`:** 14,201 rows past `retain_until`. Its prune is only in
  `scripts/pruneOperationalTelemetry.mjs`, which nothing schedules. Heartbeats are pruned (0 past).
- **`verse_feed_events`:** no window, not in the learning reset, not in the deletion manifest (§2).
- **`verseModel.cleanupOldImpressions`:** it logs a failure at warn and never fails the run, so a failure would not
  show on the observer.
- **`verseModel.cleanupTripwireTables`:** now unused (left in place: `verseModel.js` is a bound file).

## Outcome (4 Dec, #2959)
- **Option A** was chosen by the coordinator, and the release went out as **2.2.19z.18**: `main`/tag `abcaf55fb`,
  API `b90df727`.
- The first run, the catch-up and the verification are in `release-2219z18-2026-12-04.md`.
- **Removed:** 42,182 rows.
- Every pruned table is now inside its window, and the observer reads `retention.logs` healthy.
