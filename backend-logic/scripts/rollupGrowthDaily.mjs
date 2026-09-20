/**
 * Platform Growth — the nightly activity record.
 *
 *   node scripts/rollupGrowthDaily.mjs            the last 3 days, and today
 *   node scripts/rollupGrowthDaily.mjs --days=30  repair a longer gap
 *   node scripts/rollupGrowthDaily.mjs --dry-run  compute the days, write nothing
 *
 * Schedule: Railway cron service `growth daily`, 23:50 UTC — late enough that
 * the day it closes is nearly whole, early enough to finish inside it.
 *
 * WHY IT RE-WRITES MORE THAN ONE DAY. The figures come from evidence that
 * expires: a live session is dropped thirty idle days after its last use, and
 * `cleanupActivityRetention.js` deletes recorded events after fourteen. A night
 * this job misses is a day that can still be recovered tomorrow, but not next
 * month — so every run repairs the recent past rather than only closing
 * yesterday. The rollup keeps the LARGER of an existing and a recomputed
 * window count, so a later pass with less evidence can never shrink a number
 * that was true when it was first taken.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — the two variables whose
 * absence crashed the `audience daily` cron every night for five days. They
 * are asserted here by name before any work starts.
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

const CONTEXT = "growthDailyRollup";
/** Days of the recent past each run repairs, over and above today. */
const DEFAULT_REPAIR_DAYS = 3;

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--([\w-]+)(?:=(.+))?$/);
    if (match) args[match[1]] = match[2] ?? "1";
  }
  return args;
}

function utcDayKey(offsetDays = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

const args = parseArgs();
const days = Math.max(1, Math.min(Number.parseInt(args.days, 10) || DEFAULT_REPAIR_DAYS, 400));
const dryRun = args["dry-run"] === "1" || process.env.DRY_RUN === "1";

for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
  if (!process.env[name]) {
    logger.error({ context: CONTEXT, missing: name }, `Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

const from = utcDayKey(-days);
const to = utcDayKey(0);

try {
  if (dryRun) {
    // Compute the span a day at a time without writing, so a dry run says what
    // the record WOULD hold rather than only that it would have run.
    const preview = [];
    for (let offset = -days; offset <= 0; offset += 1) {
      const day = utcDayKey(offset);
      const { data, error } = await supabase.rpc("platform_activity_day_v1", { p_day: day });
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      preview.push(Array.isArray(data) ? data[0] : data);
    }
    logger.info({ context: CONTEXT, dryRun: true, from, to, days: preview.length, preview }, "Growth rollup dry run");
    process.exit(0);
  }

  const { data, error } = await supabase.rpc("platform_activity_rollup_v1", { p_from: from, p_to: to });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });

  // Read the record back. A job that reports success without looking is the
  // failure mode this whole feature exists because of.
  const { data: stored, error: readError } = await supabase
    .from("platform_activity_daily")
    .select("day, active_accounts, returning_accounts, active_7d, active_30d, inactive_accounts, accounts_total, verses_total, events, from_sessions, from_events")
    .eq("day", to)
    .maybeSingle();
  if (readError) throw Object.assign(new Error(readError.message), { code: readError.code });

  logger.info({ context: CONTEXT, from, to, daysWritten: data, today: stored }, "Growth rollup finished");
  process.exitCode = stored ? 0 : 1;
} catch (error) {
  // A missing function means the migration has not been applied on this
  // database — say which one, rather than a bare PostgREST code.
  const missing = error?.code === "PGRST202" || error?.code === "42883";
  logger.error({
    context: CONTEXT,
    err: error,
    migration: missing ? "scripts/sql/2026-09-20_platform_growth_activity.sql" : undefined,
  }, missing ? "Growth rollup cannot run: its migration is not applied" : "Growth rollup failed");
  process.exitCode = 1;
}
