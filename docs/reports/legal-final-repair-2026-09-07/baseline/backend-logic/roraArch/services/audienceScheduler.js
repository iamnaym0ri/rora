// The daily audience record, kept up to date in-process.
//
// WHY IN-PROCESS AND NOT CRON.
//
// The first version of this feature shipped only as `scripts/computeAudienceDaily.mjs`
// with "schedule it daily" in the docs. That was wrong for this deployment, and
// `server.js` says why in its own words: *"this codebase has no cron config at
// all."* There is no `railway.json`, no `Procfile`, no crontab — the two
// retention cleanups and the seed-promotion job are all `setInterval` in the
// listen callback, and `startAccountLifecycleScheduler` is the module shape for
// anything larger. A job that needs infrastructure nobody has is a job that
// never runs.
//
// This matters more here than for a cleanup: the session store forgets after
// 30 days, so a day this job misses is activity history that CANNOT be
// recovered afterwards. Signups, totals and ages can be backfilled at any time;
// activity cannot.
//
// The script stays, because backfilling and re-running a specific day by hand
// are both genuinely useful and neither belongs on a timer.
//
// ─── WHAT IT DOES NOT DO ───────────────────────────────────────────────────
//
// It does not create its table, and it does not retry forever against a
// missing one. If the prepared migration has not been applied it says so once
// and stops — a daily error in the logs for a feature nobody turned on is
// noise, and the panel already tells an operator exactly what to apply.

import { logger } from "../../shared/logger.js";
import { dayKey } from "../contracts/audienceMetrics.js";
import * as service from "./audienceMetricsService.js";
import * as model from "../models/audienceDailyModel.js";

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000;   // hourly

/**
 * Start the audience recorder.
 *
 * Runs HOURLY, not daily, and writes the same row repeatedly through the day.
 * Three reasons, and the third is the one that matters:
 *
 *   1. `upsert` on the day key means a re-run refines rather than duplicates.
 *   2. A restart or a deploy does not skip a day.
 *   3. A process that only fires at midnight misses the day entirely if it is
 *      restarted at 23:55 — and that day's activity is then unrecoverable.
 *
 * It also closes yesterday on the first tick after midnight, so the last row of
 * a day is written from that day's evidence rather than left at whatever the
 * final hourly sample happened to be.
 *
 * ON by default. The panel is useless without it and the cost is three counting
 * queries an hour; set `RORA_AUDIENCE_SCHEDULER=false` to turn it off.
 */
export function startAudienceScheduler({
  enabled = String(process.env.RORA_AUDIENCE_SCHEDULER || "true") !== "false",
  intervalMs = Number.parseInt(process.env.RORA_AUDIENCE_SCHEDULER_INTERVAL_MS, 10) || DEFAULT_INTERVAL_MS,
  compute = service.computeDay,
  write = model.upsertDaily,
  read = model.readDailyRange,
  now = () => new Date(),
  // The first run normally happens on start, so a deploy does not wait an hour
  // for the panel to have today's row. A caller that wants to control when the
  // first tick lands can turn it off.
  runImmediately = true,
} = {}) {
  if (!enabled) return { enabled: false, stop() {} };

  let running = false;
  let stopped = false;
  let lastClosedDay = null;

  const tick = async () => {
    if (running || stopped) return;
    running = true;
    try {
      const today = dayKey(now());

      // Close yesterday once, on the first tick of a new day, so its final row
      // reflects the whole day rather than the last hourly sample before
      // midnight.
      //
      // In its OWN try/catch on purpose: closing yesterday is a refinement, and
      // a failure in it must not cost today its record. Today's activity is the
      // thing that cannot be recovered later; yesterday's signups can be
      // recomputed at any time.
      if (lastClosedDay && lastClosedDay !== today) {
        const yesterday = dayKey(new Date(Date.parse(`${today}T00:00:00.000Z`) - 86_400_000));
        try {
          const { row } = await compute(yesterday, { backfill: true });
          const existing = await read(yesterday, yesterday);
          const measured = existing?.rows?.[0];
          // Do NOT overwrite measured activity with a backfill's nulls. The
          // backfill recomputes what it can; what was measured stays measured.
          if (measured?.activity_recorded) {
            row.active_users = measured.active_users;
            row.returning_users = measured.returning_users;
            row.inactive_users = measured.inactive_users;
            row.inactive_window_days = measured.inactive_window_days;
            row.activity_recorded = true;
          }
          await write(row);
        } catch (error) {
          logger.warn({ err: error, context: "audience.scheduler", day: yesterday },
            "Closing the previous day failed; today's record is unaffected");
        }
      }

      const { row } = await compute(today);
      await write(row);
      lastClosedDay = today;

      logger.info(
        {
          context: "audience.scheduler",
          day: row.day,
          newUsers: row.new_users,
          totalUsers: row.total_users,
          activeUsers: row.active_users,
          activityRecorded: row.activity_recorded,
        },
        "Audience daily record updated",
      );
    } catch (error) {
      if (error?.code === "audience_table_missing") {
        // Said once, then stop. A daily error for a feature nobody turned on is
        // noise, and the panel already names the migration to apply.
        stopped = true;
        clearInterval(timer);
        logger.warn(
          { context: "audience.scheduler" },
          "Audience recorder stopped: platform_audience_daily does not exist."
          + " Apply scripts/sql/PREPARED_2026-09-07_platform_audience_daily.sql and restart to enable it.",
        );
        return;
      }
      logger.error({ err: error, context: "audience.scheduler" }, "Audience daily record update failed");
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, Math.max(60_000, intervalMs));
  // Never keeps the process alive on its own, matching every other timer here.
  timer.unref?.();
  if (runImmediately) void tick();

  return {
    enabled: true,
    intervalMs,
    stop() { stopped = true; clearInterval(timer); },
    tick,
  };
}
