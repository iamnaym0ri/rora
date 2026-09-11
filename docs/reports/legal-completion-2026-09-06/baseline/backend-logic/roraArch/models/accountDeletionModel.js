/**
 * Account deletion — the hold record, and the erasure itself.
 *
 * The purge walks `DELETION_MANIFEST` rather than a hand-written list of
 * deletes. Anything the manifest does not know about is never touched, which
 * is why `tests/settingsContract.contract.mjs` scans the live schema and fails
 * when a new user-referencing table appears without a disposition — the
 * dangerous case is a table nobody classified, silently surviving a purge.
 */
import { supabase } from "../../shared/db.js";
import {
  DISPOSITION,
  DELETION_MANIFEST,
  flattenManifest,
} from "../contracts/accountDeletion.js";
import { logger } from "../../shared/logger.js";

const TABLE = "account_deletion_requests";

export async function findPendingRequest(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("user_id", userId)
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function createRequest({
  userId,
  purgeAfter,
  planSnapshot,
  requestedFrom,
  reason,
  additionalInfo,
  force = false,
}) {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      user_id: Number(userId),
      status: "pending",
      purge_after: purgeAfter,
      plan_snapshot: planSnapshot || {},
      requested_from: requestedFrom || null,
      reason_code: reason,
      additional_info: additionalInfo || null,
      forced: force === true,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function cancelRequest(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function markPurged(requestId) {
  const { error } = await supabase
    .from(TABLE)
    .update({ status: "purged", purged_at: new Date().toISOString() })
    .eq("id", requestId);
  if (error) throw error;
}

/** Pending holds whose window has elapsed. */
export async function listDueRequests(now = new Date()) {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("status", "pending")
    .lte("purge_after", now.toISOString());
  if (error) throw error;
  return data || [];
}

/**
 * Erase a user across every table the manifest declares.
 *
 * Order matters. `anonymise` runs FIRST: those rows must survive, and if the
 * run dies partway through it is better to have detached a few identities than
 * to have deleted rows that should have stayed. Purges then run table by table.
 *
 * A failure on one table is recorded and the sweep continues. Stopping at the
 * first error would leave an account permanently half-erased with no path
 * forward; carrying on means the report names exactly what still needs a hand.
 *
 * @returns {Promise<{ ok: boolean, steps: Array, failures: Array }>}
 */
export async function purgeUserData(userId) {
  const id = Number(userId);
  const steps = [];
  const failures = [];

  const run = async (table, column, disposition) => {
    try {
      const query = disposition === DISPOSITION.ANONYMISE
        ? supabase.from(table).update({ [column]: null }).eq(column, id)
        : supabase.from(table).delete().eq(column, id);

      const { error, count } = await query.select("*", { count: "exact", head: true });
      if (error) throw error;
      steps.push({ table, column, disposition, rows: count ?? null });
    } catch (error) {
      failures.push({ table, column, disposition, message: error?.message || String(error) });
      logger.error(
        { err: error, userId: id, table, column, disposition, context: "purgeUserData" },
        "Purge step failed; continuing so the rest of the account still clears",
      );
    }
  };

  const entries = flattenManifest();

  // 1. Detach identities that must outlive the account.
  for (const entry of entries.filter((e) => e.disposition === DISPOSITION.ANONYMISE)) {
    await run(entry.table, entry.column, entry.disposition);
  }

  // 2. Delete the user's own rows. `cascade` entries are skipped — the Verse
  //    erasure step owns those and has already run by this point.
  for (const entry of entries.filter((e) => e.disposition === DISPOSITION.PURGE)) {
    await run(entry.table, entry.column, entry.disposition);
  }

  // 3. Finally the account row itself. Last, so that if anything above failed
  //    the account still resolves and the failure can be chased down.
  if (failures.length === 0) {
    const { error } = await supabase.from("rora").delete().eq("id", id);
    if (error) {
      failures.push({ table: "rora", column: "id", disposition: DISPOSITION.PURGE, message: error.message });
    } else {
      steps.push({ table: "rora", column: "id", disposition: DISPOSITION.PURGE, rows: 1 });
    }
  }

  return { ok: failures.length === 0, steps, failures };
}

/** Manifest tables, for the sweep's dry-run report. */
export function describeManifest() {
  const counts = DELETION_MANIFEST.reduce((acc, entry) => {
    acc[entry.disposition] = (acc[entry.disposition] || 0) + entry.columns.length;
    return acc;
  }, {});
  return { entries: DELETION_MANIFEST.length, columns: flattenManifest().length, counts };
}
