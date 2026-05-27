/**
 * Dedupe Predefined Subaccounts — One-shot cleanup
 *
 * Finds users with multiple `verse_sub_accounts` rows for the same
 * predefined verse (e.g. two rows with versetype='aesthetics') and
 * collapses them into one canonical row, re-parenting any dependent
 * FK rows so nothing is orphaned.
 *
 * Predefined verses are defined as rows in `verses` with
 * `is_predefined = true`. A subaccount row is treated as belonging to
 * a predefined verse if either:
 *   - its `verse_id` references a predefined verse, OR
 *   - its `versetype` matches the template_key of any predefined verse
 *     (catches legacy rows where `verse_id IS NULL`).
 *
 * Canonical row selection (per (user_id, versetype)):
 *   1. Prefer a row with non-null `verse_id` (Phase 2 instance row).
 *   2. Among ties, prefer the most recent `last_active_at`.
 *   3. Among ties, prefer the lowest `id` (oldest row, stable identity).
 *
 * Usage:
 *   Dry run (default):    node backend-logic/scripts/dedupePredefinedSubaccounts.js
 *   Apply changes:        node backend-logic/scripts/dedupePredefinedSubaccounts.js --apply
 *
 * After applying, run the SQL in
 *   `backend-logic/scripts/sql/2026-05-27_predefined_subaccount_uniqueness.sql`
 * to add the partial unique indexes that prevent re-introduction.
 */

import { supabase } from "../shared/db.js";

const APPLY = process.argv.includes("--apply");

// Dependent tables and the FK column that references verse_sub_accounts.id.
// Mirrored from `purgeVerseSubaccounts.js` plus `verse_memberships` which is
// the most important re-parenting target.
const DEPENDENT_TABLES = [
  { table: "verse_memberships", column: "subaccount_id" },
  { table: "verse_user_settings", column: "subaccount_id" },
  { table: "dm_members", column: "sub_account_id" },
  { table: "verse_search_history", column: "subaccount_id" },
  { table: "verse_chat_memberships", column: "subaccount_id" },
  { table: "verse_chat_presence", column: "subaccount_id" },
  { table: "verse_feed_events", column: "subaccount_id" },
  { table: "verse_feed_user_profiles", column: "subaccount_id" },
  { table: "verse_chat_messages", column: "sender_subaccount_id" },
];

function pickCanonical(rows) {
  return [...rows].sort((left, right) => {
    const leftHasVerse = left.verse_id != null;
    const rightHasVerse = right.verse_id != null;
    if (leftHasVerse !== rightHasVerse) return leftHasVerse ? -1 : 1;
    const leftTime = left.last_active_at ? new Date(left.last_active_at).getTime() : 0;
    const rightTime = right.last_active_at ? new Date(right.last_active_at).getTime() : 0;
    if (leftTime !== rightTime) return rightTime - leftTime;
    return Number(left.id) - Number(right.id);
  })[0];
}

async function loadPredefinedTemplateKeys() {
  const keys = new Set();
  const { data, error } = await supabase
    .from("verses")
    .select("template_key, versetype")
    .eq("is_predefined", true);
  if (error) throw error;
  for (const row of data || []) {
    const candidates = [row?.template_key, row?.versetype];
    for (const value of candidates) {
      const cleaned = String(value || "").trim().toLowerCase();
      if (cleaned) keys.add(cleaned);
    }
  }
  // Aesthetics is the canonical example; include it explicitly so the
  // script remains correct even if the `verses` lookup returns no rows
  // for it on a fresh database.
  keys.add("aesthetics");
  return keys;
}

async function loadSubaccountsForUserVersetype(userId, versetype) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, verse_id, last_active_at, deactivated_at, profiledata, acc_settings, is_default, is_pinned")
    .eq("user_id", userId)
    .eq("versetype", versetype);
  if (error) throw error;
  return data || [];
}

async function loadDuplicateGroups(predefinedKeys) {
  // Step 1: pull every row matching a predefined versetype. We then group
  // in memory because Supabase JS doesn't expose GROUP BY HAVING directly.
  const versetypes = [...predefinedKeys];
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype")
    .in("versetype", versetypes);
  if (error) throw error;

  const groups = new Map(); // "userId|versetype" -> [{id, ...}]
  for (const row of data || []) {
    const key = `${row.user_id}|${String(row.versetype || "").toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  const dupes = [];
  for (const [key, rows] of groups.entries()) {
    if (rows.length <= 1) continue;
    const [userId, versetype] = key.split("|");
    dupes.push({ userId: Number(userId), versetype, count: rows.length });
  }
  return dupes;
}

async function reparentDependents(fromId, toId) {
  let totalMoved = 0;
  const issues = [];

  for (const { table, column } of DEPENDENT_TABLES) {
    if (!APPLY) {
      // In dry-run mode we still count what would move.
      const { count, error } = await supabase
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq(column, fromId);
      if (error) {
        const msg = String(error?.message || "").toLowerCase();
        // If the table doesn't exist in this environment, skip it.
        if (msg.includes("does not exist") || msg.includes("relation")) continue;
        issues.push({ table, error: error.message });
        continue;
      }
      if (count) {
        console.log(`    [dry-run] would move ${count} row(s) from ${table}.${column} ${fromId} -> ${toId}`);
        totalMoved += count;
      }
      continue;
    }

    const { data, error } = await supabase
      .from(table)
      .update({ [column]: toId })
      .eq(column, fromId)
      .select("id");
    if (error) {
      const msg = String(error?.message || "").toLowerCase();
      if (msg.includes("does not exist") || msg.includes("relation")) continue;
      // Likely a unique constraint conflict (e.g. two memberships for the
      // same (user_id, verse_id)). Resolve by deleting the conflicting
      // "from" row — the canonical "to" row is the survivor.
      if (msg.includes("duplicate key") || msg.includes("23505") || msg.includes("unique")) {
        console.warn(`    [apply] unique-conflict moving ${table}.${column} ${fromId} -> ${toId}; deleting redundant rows on ${fromId}`);
        const { error: delErr } = await supabase
          .from(table)
          .delete()
          .eq(column, fromId);
        if (delErr) {
          issues.push({ table, error: `delete-on-conflict failed: ${delErr.message}` });
          continue;
        }
        continue;
      }
      issues.push({ table, error: error.message });
      continue;
    }
    const moved = (data || []).length;
    if (moved) {
      console.log(`    [apply] moved ${moved} row(s) in ${table}.${column} ${fromId} -> ${toId}`);
      totalMoved += moved;
    }
  }

  return { totalMoved, issues };
}

async function deleteSubaccount(id) {
  if (!APPLY) {
    console.log(`    [dry-run] would delete verse_sub_accounts row ${id}`);
    return;
  }
  const { error } = await supabase.from("verse_sub_accounts").delete().eq("id", id);
  if (error) throw error;
  console.log(`    [apply] deleted verse_sub_accounts row ${id}`);
}

async function processGroup(userId, versetype) {
  const rows = await loadSubaccountsForUserVersetype(userId, versetype);
  if (rows.length <= 1) return { skipped: true };

  const canonical = pickCanonical(rows);
  const duplicates = rows.filter((row) => row.id !== canonical.id);

  console.log(`\nuser=${userId} versetype=${versetype} rows=${rows.length} canonical=${canonical.id} (verse_id=${canonical.verse_id ?? "NULL"})`);
  for (const dup of duplicates) {
    console.log(`  duplicate id=${dup.id} verse_id=${dup.verse_id ?? "NULL"} last_active_at=${dup.last_active_at || "—"}`);
    const { issues } = await reparentDependents(dup.id, canonical.id);
    if (issues.length) {
      console.warn(`    issues moving dependents from ${dup.id}:`, issues);
    }
    await deleteSubaccount(dup.id);
  }

  // If canonical lacks profile data but a duplicate had it, merge the most
  // populated profiledata onto the canonical so we don't drop user data.
  if (APPLY) {
    const richest = [canonical, ...duplicates].sort((left, right) => {
      const leftCount = Object.keys(left?.profiledata || {}).length;
      const rightCount = Object.keys(right?.profiledata || {}).length;
      return rightCount - leftCount;
    })[0];
    if (richest && richest.id !== canonical.id) {
      const { error } = await supabase
        .from("verse_sub_accounts")
        .update({
          profiledata: { ...(canonical.profiledata || {}), ...(richest.profiledata || {}) },
          acc_settings: { ...(canonical.acc_settings || {}), ...(richest.acc_settings || {}) },
        })
        .eq("id", canonical.id);
      if (error) {
        console.warn(`    profile merge into canonical ${canonical.id} failed:`, error.message);
      } else {
        console.log(`    merged richer profiledata from duplicate(s) into canonical ${canonical.id}`);
      }
    }
  }

  return { processed: true, kept: canonical.id, removed: duplicates.map((row) => row.id) };
}

async function main() {
  console.log(`Mode: ${APPLY ? "APPLY (writes enabled)" : "DRY RUN (no writes)"}\n`);

  const predefinedKeys = await loadPredefinedTemplateKeys();
  console.log(`Predefined versetypes considered: [${[...predefinedKeys].join(", ")}]`);

  const dupes = await loadDuplicateGroups(predefinedKeys);
  console.log(`Found ${dupes.length} duplicate group(s).`);

  let totalProcessed = 0;
  for (const group of dupes) {
    const result = await processGroup(group.userId, group.versetype);
    if (result?.processed) totalProcessed += 1;
  }

  console.log(`\nProcessed ${totalProcessed} group(s).`);
  if (!APPLY) {
    console.log("Re-run with --apply to commit changes.");
  } else {
    console.log("Done. Now apply the SQL in backend-logic/scripts/sql/2026-05-27_predefined_subaccount_uniqueness.sql to lock in the constraints.");
  }
}

main().catch((err) => {
  console.error("dedupePredefinedSubaccounts failed:", err);
  process.exit(1);
});
