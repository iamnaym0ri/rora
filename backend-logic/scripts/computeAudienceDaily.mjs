#!/usr/bin/env node
/**
 * Batch job: compute the daily audience record.
 *
 *   node scripts/computeAudienceDaily.mjs                  today, with activity
 *   node scripts/computeAudienceDaily.mjs --day=2026-09-05 one specific day
 *   node scripts/computeAudienceDaily.mjs --backfill --days=365
 *   node scripts/computeAudienceDaily.mjs --dry-run        compute, write nothing
 *
 * THIS IS THE SCHEDULED JOB. It runs in production as the Railway cron service
 * "audience daily" (`55 23 * * *` UTC), alongside "verse rec worker" and
 * "scrapper", from `/backend-logic` on `main`.
 *
 * WHY 23:55 AND NOT MIDNIGHT. Activity for a day means "sessions whose last
 * activity fell on that day", read from a store that only holds live sessions.
 * A midnight run would compute a day that had just started and record it as
 * measured — a real number for four seconds of a day, presented as the day.
 * At 23:55 the day is essentially complete and the sessions are still there.
 *
 * A missed run cannot be made up: the session store forgets after 30 days, and
 * `--backfill` recomputes only what account records can answer. It never
 * overwrites activity that WAS measured — `upsertDailyPreservingActivity`
 * owns that rule.
 *
 * ─── WHY --backfill IS A DIFFERENT MODE, NOT A LONGER RANGE ────────────────
 *
 * Signups, totals and the age snapshot come from account records and can be
 * computed for any past day. Activity comes from the session store, which is a
 * rolling 30-day window that prunes every fifteen minutes: it cannot answer for
 * a day it has forgotten. Backfill therefore computes the first three and
 * writes NULL for the rest with `activity_recorded: false`, which is what stops
 * a backfilled year from looking like a year in which nobody used the product.
 *
 * Run it at least once a day. A gap longer than the session window is activity
 * history that cannot be recovered afterwards.
 */

import { dayKey, dayRange } from "../roraArch/contracts/audienceMetrics.js";
import * as service from "../roraArch/services/audienceMetricsService.js";
import * as model from "../roraArch/models/audienceDailyModel.js";

function parseArgs(argv) {
  const args = { day: null, days: 1, backfill: false, dryRun: false, help: false };
  for (const arg of argv.slice(2)) {
    if (arg === "--backfill") args.backfill = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg.startsWith("--day=")) args.day = arg.slice(6);
    else if (arg.startsWith("--days=")) args.days = Math.max(1, Number.parseInt(arg.slice(7), 10) || 1);
  }
  return args;
}

function usage() {
  console.log(`
compute the daily audience record

  --day=YYYY-MM-DD   compute this day (default: today)
  --days=N           compute N days ending at --day (default: 1)
  --backfill         signups, totals and ages only; activity left unmeasured
  --dry-run          compute and print, write nothing
`);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) { usage(); return 0; }

  const end = dayKey(args.day || new Date());
  if (!end) {
    console.error(`[audience] --day must be a valid date, got: ${args.day}`);
    return 2;
  }

  const start = dayKey(new Date(Date.parse(`${end}T00:00:00.000Z`) - (args.days - 1) * 86_400_000));
  const days = dayRange(start, end);

  // A range that reaches back past the session window cannot have its activity
  // measured, whatever mode was asked for. Say so once, up front, rather than
  // writing rows that quietly claim less than the operator expected.
  const today = dayKey(new Date());
  const stale = days.filter((day) => day !== today);
  if (!args.backfill && stale.length) {
    console.warn(
      `[audience] ${stale.length} of ${days.length} day(s) are in the past. The session store only knows`
      + " today's activity, so those days get signup and total figures with activity left unmeasured.",
    );
  }

  console.log(`[audience] ${args.backfill ? "backfilling" : "computing"} ${days.length} day(s): ${days[0]} → ${days[days.length - 1]}`);
  if (args.dryRun) console.log("[audience] dry run — nothing will be written");

  let written = 0;
  let withActivity = 0;
  let failed = 0;

  for (const day of days) {
    try {
      // Only TODAY can have its activity measured; every other day in the range
      // is treated as a backfill regardless of the flag, because the evidence
      // for it no longer exists.
      const backfill = args.backfill || day !== today;
      const { row, activity } = await service.computeDay(day, { backfill });

      const summary = [
        `new=${fmt(row.new_users)}`,
        `total=${fmt(row.total_users)}`,
        `active=${fmt(row.active_users)}`,
        `returning=${fmt(row.returning_users)}`,
        `inactive=${fmt(row.inactive_users)}`,
        `avgAge=${fmt(row.average_age)}`,
        `ageCoverage=${row.age_coverage === null ? "—" : `${Math.round(row.age_coverage * 100)}%`}`,
      ].join(" ");
      console.log(`[audience] ${day} ${summary}${row.activity_recorded ? "" : "  (activity not measured)"}`);
      if (activity) {
        console.log(`[audience]   ${activity.sessions} live session(s) across ${activity.distinctUsers} account(s)`);
      }

      if (!args.dryRun) {
        // Preserving, not plain: re-running a day whose activity was already
        // measured must refine the recomputable figures and leave the
        // unrecoverable ones alone.
        await model.upsertDailyPreservingActivity(row);
        written += 1;
      }
      if (row.activity_recorded) withActivity += 1;
    } catch (error) {
      failed += 1;
      if (error?.code === "audience_table_missing") {
        console.error(`[audience] ${error.message}`);
        return 3;
      }
      console.error(`[audience] ${day} failed: ${error?.message || error}`);
    }
  }

  console.log(`[audience] done — ${written} written, ${withActivity} with activity, ${failed} failed`);
  return failed ? 1 : 0;
}

function fmt(value) {
  return value === null || value === undefined ? "—" : String(value);
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error("[audience] unhandled failure:", error?.message || error);
    process.exit(1);
  });
