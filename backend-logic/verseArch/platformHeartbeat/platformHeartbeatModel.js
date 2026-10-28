// COMMAND PANEL V2 — Phase 7.1 §4. The heartbeat's only database boundary.
//
// Three operations and no more: write one tick, read the slots in a window,
// age out what is past retention. Every one of them returns a typed outcome
// rather than throwing, because the only caller that matters is a background
// timer and a scheduler that throws is a scheduler that stops.

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { HEARTBEAT_CADENCE_SECONDS } from "./platformHeartbeatContract.js";

export const HEARTBEAT_TABLE = "platform_heartbeats";

/**
 * How many rows one coverage read will pull.
 *
 * ROWS, NOT SLOTS, and the difference is the trap. A slot written by three live
 * instances is THREE rows — 5c's law in a new place: a sliced counter partitions,
 * but writers MULTIPLY. 36 days of baseline at a 300s cadence is 10,368 slots;
 * at three instances that is 31,104 rows, and at a 20,000 cap a perfectly healthy
 * three-instance deployment would silently exceed it and render coverage
 * permanently unattested — the feature disabling itself by growing.
 *
 * 50,000 narrow rows (two columns) is in line with the budget this surface
 * already spends: the same diagnostics request reads up to 100,000 rollup rows.
 * And exceeding it is no longer a failure — see `readCoversFrom` below.
 */
export const MAX_COVERAGE_ROWS = 50_000;

function componentsColumnMissing(error) {
  const text = `${error?.code || ""} ${error?.message || ""}`;
  return /PGRST204|42703/.test(text) && /components/.test(text);
}

export function createPlatformHeartbeatModel({ db = supabase, logger = defaultLogger } = {}) {
  /**
   * Record one tick.
   *
   * `ignoreDuplicates` is the whole point of the composite key: a retry, a
   * double-armed timer or a clock nudge lands on the same slot and is a no-op
   * rather than a second unit of evidence. It is expressed as an upsert with
   * duplicates ignored rather than a plain insert so that a 23505 is not
   * reported as a writer failure — the writer DID its job.
   */
  async function recordTick(row) {
    if (!row) return { ok: false, code: "HEARTBEAT_ROW_INVALID" };
    let { error } = await db
      .from(HEARTBEAT_TABLE)
      .upsert(row, { onConflict: "tick_at,writer_id", ignoreDuplicates: true });
    // CHILD-SAFETY-L1: a schema without the `components` column (migration 03
    // not applied, or rolled back) still gets its tick: the summary is dropped,
    // never the evidence of liveness.
    if (error && row.components !== undefined && componentsColumnMissing(error)) {
      const { components: _dropped, ...bare } = row;
      ({ error } = await db
        .from(HEARTBEAT_TABLE)
        .upsert(bare, { onConflict: "tick_at,writer_id", ignoreDuplicates: true }));
      if (!error) logger.warn({ context: "platformHeartbeat.components" }, "Heartbeat components column unavailable; tick written without it");
    }
    if (error) {
      logger.error({ err: error, tickAt: row.tick_at, writerId: row.writer_id }, "Platform heartbeat write failed");
      return { ok: false, code: "HEARTBEAT_WRITE_FAILED", reason: error.message };
    }
    return { ok: true, tickAt: row.tick_at, writerId: row.writer_id };
  }

  /**
   * Read the slots inside a window, plus the earliest tick the store holds
   * ANYWHERE.
   *
   * The second half is not an optimisation — it is what separates "the platform
   * was down for 29 days" from "the heartbeat is one day old". Without it, a
   * 30-day window over a one-day-old store computes 3% coverage and renders a
   * new feature as a catastrophic outage.
   */
  async function readCoverageWindow({ from, to, limit = MAX_COVERAGE_ROWS }) {
    try {
      const earliest = await db
        .from(HEARTBEAT_TABLE)
        .select("tick_at")
        .order("tick_at", { ascending: true })
        .limit(1);
      if (earliest.error) {
        logger.error({ err: earliest.error }, "Platform heartbeat earliest-tick read failed");
        return { ok: false, code: "HEARTBEAT_READ_FAILED" };
      }
      const earliestRetainedAt = earliest.data?.[0]?.tick_at ?? null;
      if (!earliestRetainedAt) {
        return { ok: true, slots: [], writersInWindow: 0, earliestRetainedAt: null, readCoversFrom: null, truncated: false };
      }

      // DESCENDING, deliberately. If the range holds more rows than the cap, the
      // rows worth keeping are the NEWEST ones: the current hour and the selected
      // window are what a reader is looking at, and the baseline is the part that
      // can afford to be refused.
      let query = db.from(HEARTBEAT_TABLE).select("tick_at,writer_id").order("tick_at", { ascending: false });
      if (from) query = query.gte("tick_at", new Date(from).toISOString());
      if (to) query = query.lte("tick_at", new Date(to).toISOString());
      const { data, error } = await query.limit(limit);
      if (error) {
        logger.error({ err: error }, "Platform heartbeat coverage read failed");
        return { ok: false, code: "HEARTBEAT_READ_FAILED" };
      }
      const rows = Array.isArray(data) ? data : [];

      // A truncated read is not a failed read HERE, and it is not a smaller one
      // either — it is a read with a HORIZON. Phase 3 treated rollup truncation
      // as failure because a partial window under-counts and manufactures an
      // outage; the same danger exists here and is answered differently, by
      // reporting exactly how far back this read can speak for. A window that
      // starts before `readCoversFrom` is refused BY NAME rather than evaluated
      // against rows that were never fetched.
      const truncated = rows.length >= limit;
      const readCoversFrom = truncated && rows.length > 0
        ? rows[rows.length - 1].tick_at
        : (from ? new Date(from).toISOString() : earliestRetainedAt);
      if (truncated) {
        logger.warn({ limit, readCoversFrom }, "Platform heartbeat coverage read hit its row cap; older windows will report their horizon");
      }
      return {
        ok: true,
        slots: rows.map((row) => row.tick_at),
        writersInWindow: new Set(rows.map((row) => row.writer_id)).size,
        earliestRetainedAt,
        readCoversFrom,
        truncated,
      };
    } catch (error) {
      logger.error({ err: error }, "Platform heartbeat coverage read threw");
      return { ok: false, code: "HEARTBEAT_READ_THREW" };
    }
  }

  /** Age out ticks past `retain_until`. The same walk shape every retained table in this program uses. */
  async function pruneExpired({ now = new Date() } = {}) {
    try {
      const { data, error } = await db
        .from(HEARTBEAT_TABLE)
        .delete()
        .lt("retain_until", new Date(now).toISOString())
        .select("tick_at");
      if (error) {
        logger.error({ err: error }, "Platform heartbeat retention pass failed");
        return { ok: false, code: "HEARTBEAT_PRUNE_FAILED" };
      }
      return { ok: true, ticksDeleted: Array.isArray(data) ? data.length : 0 };
    } catch (error) {
      logger.error({ err: error }, "Platform heartbeat retention pass threw");
      return { ok: false, code: "HEARTBEAT_PRUNE_THREW" };
    }
  }

  return Object.freeze({
    recordTick,
    readCoverageWindow,
    pruneExpired,
    cadenceSeconds: HEARTBEAT_CADENCE_SECONDS,
  });
}

export const platformHeartbeatModel = createPlatformHeartbeatModel();
