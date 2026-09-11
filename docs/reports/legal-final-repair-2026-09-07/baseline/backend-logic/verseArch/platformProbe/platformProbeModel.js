// COMMAND PANEL V2 — Phase 7.2 §3.5. The probe plane's only database boundary.
//
// Three operations and no more: record one observation, read the latest one per
// declared target, age out what is past retention. Every one returns a typed
// outcome rather than throwing, because the only writer that matters is a
// background timer and a scheduler that throws is a scheduler that stops.
//
// ─── WHY THIS IS ITS OWN TABLE, AND NOT A COORDINATE ────────────────────────
//
// §3.4's constraint is the whole reason: "Do not let a probe silently become the
// only observer. If probe observations and traffic observations fold into the
// same rows indistinguishably, then a Verse with a probe always looks like a
// Verse with traffic, and every rate this surface computes is diluted by a
// denominator nobody experienced."
//
// A 5c COORDINATE is exactly the wrong shape for that, and not by a little: a
// coordinate PARTITIONS the whole-Verse row. `('observer','probe')` would place
// probe observations INSIDE `('verse','all')`, which is the one row every rate
// in this surface is computed from. The dilution would be structural.
//
// The existing HEALTH ROWS are wrong for a second, independent reason:
// `verse_operational_rollups` is keyed by `verse_id` and `recipe_instance_id`,
// and these probes are platform-scoped. Storing them there would need a
// synthetic Verse — the exact move Phase 7 §E1 refused for the heartbeat,
// because it corrupts the ownership model this program has preserved.
//
// So: its own store, beside `platform_heartbeats`, with the same posture. The
// §3.4 constraint then costs nothing to maintain, because no code has to
// REMEMBER not to fold probe rows into a Verse's denominator — there is no join
// that could.

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { PROBE_CADENCE_SECONDS, PROBE_TARGET_KEYS } from "./platformProbeContract.js";

export const PROBE_TABLE = "platform_probe_observations";

export function createPlatformProbeModel({ db = supabase, logger = defaultLogger } = {}) {
  /**
   * Record one observation.
   *
   * `ignoreDuplicates` is the point of the composite key: a retry, a
   * double-armed timer or a clock nudge lands on the same slot and is a no-op
   * rather than a second unit of evidence. Expressed as an upsert with
   * duplicates ignored rather than a plain insert so a 23505 is not reported as
   * a runner failure — the runner DID its job.
   */
  async function recordObservation(row) {
    if (!row) return { ok: false, code: "PROBE_ROW_INVALID" };
    const { error } = await db
      .from(PROBE_TABLE)
      .upsert(row, { onConflict: "probe_key,tick_at,writer_id", ignoreDuplicates: true });
    if (error) {
      logger.error({ err: error, probeKey: row.probe_key, tickAt: row.tick_at },
        "Platform probe observation write failed");
      return { ok: false, code: "PROBE_WRITE_FAILED", reason: error.message };
    }
    return { ok: true, probeKey: row.probe_key, tickAt: row.tick_at };
  }

  /**
   * The newest observation for each declared target.
   *
   * ONE BOUNDED READ PER DECLARED TARGET, issued in parallel — four today, and
   * the count is a fixed property of the declaration rather than of the fleet.
   * The alternative shapes were measured against what this has to answer:
   *
   *   a single windowed read      cannot distinguish `never_ran` from an
   *                               observation older than the window, which is
   *                               precisely the distinction §8 asks for;
   *   a grouped read              PostgREST has no DISTINCT ON and no GROUP BY,
   *                               so it would need a view — more DDL for a
   *                               question four indexed `limit 1` reads already
   *                               answer exactly.
   *
   * O(declared targets), never O(Verses). A per-Verse probe read is the
   * multiplier §2.4 warns about and this design never pays it: every Verse's
   * diagnostics read asks the same four questions and gets the same four rows.
   */
  async function readLatestObservations({ probeKeys = PROBE_TARGET_KEYS } = {}) {
    const keys = [...new Set((Array.isArray(probeKeys) ? probeKeys : []).map(String))];
    try {
      const results = await Promise.all(keys.map(async (probeKey) => {
        const { data, error } = await db
          .from(PROBE_TABLE)
          .select("probe_key,tick_at,observed_at,outcome,reason,latency_ms,writer_id,cadence_seconds")
          .eq("probe_key", probeKey)
          .order("tick_at", { ascending: false })
          .order("observed_at", { ascending: false })
          .limit(1);
        if (error) return { probeKey, error };
        return { probeKey, row: Array.isArray(data) ? data[0] ?? null : null };
      }));
      const failed = results.find((result) => result.error);
      if (failed) {
        logger.error({ err: failed.error, probeKey: failed.probeKey }, "Platform probe latest-observation read failed");
        return { ok: false, code: "PROBE_READ_FAILED" };
      }
      const observations = new Map();
      // A key with NO row is left ABSENT rather than mapped to null. The
      // freshness evaluator distinguishes "no entry" from "an entry with no
      // timestamp", and a null placeholder would make the two the same thing.
      for (const result of results) if (result.row) observations.set(result.probeKey, result.row);
      return { ok: true, observations };
    } catch (error) {
      logger.error({ err: error }, "Platform probe latest-observation read threw");
      return { ok: false, code: "PROBE_READ_THREW" };
    }
  }

  /** Age out observations past `retain_until`. The same walk every retained table here uses. */
  async function pruneExpired({ now = new Date() } = {}) {
    try {
      const { data, error } = await db
        .from(PROBE_TABLE)
        .delete()
        .lt("retain_until", new Date(now).toISOString())
        .select("probe_key");
      if (error) {
        logger.error({ err: error }, "Platform probe retention pass failed");
        return { ok: false, code: "PROBE_PRUNE_FAILED" };
      }
      return { ok: true, observationsDeleted: Array.isArray(data) ? data.length : 0 };
    } catch (error) {
      logger.error({ err: error }, "Platform probe retention pass threw");
      return { ok: false, code: "PROBE_PRUNE_THREW" };
    }
  }

  return Object.freeze({
    recordObservation,
    readLatestObservations,
    pruneExpired,
    cadenceSeconds: PROBE_CADENCE_SECONDS,
  });
}

export const platformProbeModel = createPlatformProbeModel();
