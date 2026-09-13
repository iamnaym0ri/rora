// PLATFORM GROWTH — the three reads, kept apart.
//
// Two are RPCs, because "signups per day" is a GROUP BY the PostgREST client
// cannot express and paging every account through the API to bucket it in
// JavaScript is a design that works at forty accounts and fails at forty
// thousand. The third is a plain ordered read.
//
// The functions live in `scripts/sql/2026-09-12_platform_growth.sql`. A
// missing function is reported by name, so the screen can say which migration
// has not been applied rather than drawing a chart of zeros.

import { supabase } from "../../shared/db.js";

const ACCOUNTS_TABLE = "rora";
export const GROWTH_MIGRATION = "scripts/sql/2026-09-12_platform_growth.sql and scripts/sql/2026-09-13_platform_growth_ledger.sql";

function missingFunction(error) {
  // PostgREST answers an unknown function with PGRST202; Postgres itself with
  // 42883. Either means the migration above has not been applied.
  const code = String(error?.code || "");
  return code === "PGRST202" || code === "42883";
}

function rethrow(error, fn) {
  if (missingFunction(error)) {
    throw Object.assign(
      new Error(`The growth function ${fn} does not exist yet. Apply ${GROWTH_MIGRATION}.`),
      { status: 503, code: "growth_migration_missing", fn },
    );
  }
  throw Object.assign(new Error(error?.message || `The growth read ${fn} failed.`), {
    status: 502,
    code: error?.code || "growth_read_failed",
  });
}

/**
 * `{ day, new_users, registrations, deletions, total_users, measured }` for
 * every UTC day from `from` to `to`.
 *
 * `new_users`/`total_users` are the RECONSTRUCTION from surviving accounts
 * (every day); `registrations`/`deletions` are the transactional daily
 * ledger, present only for days on or after the baseline (`measured`).
 * See scripts/sql/2026-09-13_platform_growth_ledger.sql.
 */
export async function readGrowthSeries(from, to) {
  const { data, error } = await supabase.rpc("platform_growth_series_v2", { p_from: from, p_to: to });
  if (error) rethrow(error, "platform_growth_series_v2");
  return data || [];
}

/** When reliable daily measurement began and how many accounts existed then; null before the ledger migration. */
export async function readGrowthBaseline() {
  const { data, error } = await supabase.rpc("platform_growth_baseline_v1");
  if (error) rethrow(error, "platform_growth_baseline_v1");
  return data && typeof data === "object" ? data : null;
}

/** Totals, period counts, channel histogram and live activity, taken now. */
export async function readGrowthSummary() {
  const { data, error } = await supabase.rpc("platform_growth_summary_v1");
  if (error) rethrow(error, "platform_growth_summary_v1");
  return data || null;
}

/**
 * The newest accounts. Handle, when, and how they signed up — the fields an
 * operator already sees on the Users screen, and nothing more.
 */
export async function readRecentSignups(limit) {
  const { data, error } = await supabase
    .from(ACCOUNTS_TABLE)
    .select("id, username, created_at, created_via")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) rethrow(error, "recent signups");
  return data || [];
}

/**
 * A cheap fingerprint of "has anyone signed up since last time".
 *
 * Index-backed on the primary key, so the stream watcher can ask every few
 * seconds without a table scan. A deletion does not move it — the screen's
 * own periodic refresh covers that, and a departure is not the event an
 * operator watching growth needs to hear about within three seconds.
 */
export async function readGrowthRevision() {
  const { data, error } = await supabase
    .from(ACCOUNTS_TABLE)
    .select("id, created_at")
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw Object.assign(new Error(error.message), { code: error.code || "growth_revision_failed" });
  const latest = data?.[0] || null;
  return { latestId: latest?.id ?? null, latestSignupAt: latest?.created_at ?? null };
}
