/**
 * Purge Verse Subaccounts — Daily Cron Job
 *
 * Finds verse_sub_accounts where:
 *   - deactivated_at IS NOT NULL
 *   - purge_after < NOW()
 *   - purged_at IS NULL
 *
 * For each: deletes dependent data, scrubs profile, marks purged_at.
 * Uses Strategy B (tombstone): keeps the row to preserve FK integrity,
 * but scrubs profile fields and deletes dependent data.
 *
 * Schedule: daily at 03:00 UTC via Railway cron
 * Command: node backend-logic/scripts/purgeVerseSubaccounts.js
 */

import { supabase } from "../shared/db.js";

async function findPurgeable(limit = 100) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, deactivated_at, purge_after")
    .not("deactivated_at", "is", null)
    .is("purged_at", null)
    .lt("purge_after", now)
    .limit(limit);

  if (error) throw error;
  return data || [];
}

function relationMissing(error) {
  const msg = String(error?.message || "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("relation");
}

async function purgeDependents(subaccountId) {
  const counts = {};
  const tables = [
    { table: "verse_user_settings", column: "subaccount_id" },
    { table: "dm_members", column: "sub_account_id" },
    { table: "verse_search_history", column: "subaccount_id" },
    { table: "verse_chat_memberships", column: "subaccount_id" },
    { table: "verse_chat_presence", column: "subaccount_id" },
  ];

  for (const { table, column } of tables) {
    try {
      const { count, error } = await supabase
        .from(table)
        .delete({ count: "exact" })
        .eq(column, subaccountId);
      if (error && !relationMissing(error)) {
        console.warn(`[purge] ${table}: ${error.message}`);
      }
      counts[table] = count || 0;
    } catch (e) {
      console.warn(`[purge] ${table}: ${e.message}`);
      counts[table] = 0;
    }
  }

  return counts;
}

async function markPurged(subaccountId) {
  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({
      purged_at: new Date().toISOString(),
      profiledata: {},
      acc_settings: {},
    })
    .eq("id", subaccountId);

  if (error) throw error;
}

async function main() {
  console.log("[purgeVerseSubaccounts] starting...");

  const purgeable = await findPurgeable(200);
  console.log(`[purgeVerseSubaccounts] found ${purgeable.length} subaccounts to purge`);

  if (purgeable.length === 0) {
    console.log("[purgeVerseSubaccounts] nothing to purge, exiting");
    process.exit(0);
  }

  let purged = 0;
  let failed = 0;

  for (const row of purgeable) {
    try {
      const counts = await purgeDependents(row.id);
      await markPurged(row.id);
      purged++;
      console.log(
        `[purgeVerseSubaccounts] purged id=${row.id} user=${row.user_id} verse=${row.versetype}`,
        counts
      );
    } catch (e) {
      failed++;
      console.error(
        `[purgeVerseSubaccounts] FAILED id=${row.id} user=${row.user_id} verse=${row.versetype}:`,
        e.message
      );
    }
  }

  console.log(`[purgeVerseSubaccounts] done: purged=${purged} failed=${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("[purgeVerseSubaccounts] fatal:", e);
  process.exit(1);
});
