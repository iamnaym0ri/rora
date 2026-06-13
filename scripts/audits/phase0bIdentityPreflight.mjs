#!/usr/bin/env node
/**
 * Phase 0B — Identity Data Repair preflight + snapshot.
 *
 * READ-ONLY. Reproduces the required Phase 0B preflight checks against live
 * data and prints them as a labelled human summary plus a machine-readable
 * JSON block. Never inserts, updates, deletes, or archives anything.
 *
 * Usage:
 *   node scripts/audits/phase0bIdentityPreflight.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.LOG_LEVEL = process.env.LOG_LEVEL || "silent";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eq = withoutExport.indexOf("=");
    if (eq <= 0) continue;
    const key = withoutExport.slice(0, eq).trim();
    let value = withoutExport.slice(eq + 1).trim();
    if (!key || process.env[key] != null) continue;
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, "\n");
  }
  return true;
}

loadEnvFile(path.join(REPO_ROOT, "backend-logic", ".env"));
loadEnvFile(path.join(REPO_ROOT, ".env"));

const TARGET_MEMBERSHIP_IDS = [303, 318, 320];
const TARGET_USER_ID = 28;
const TARGET_VERSE_IDS = [138, 139, 140];
const SUBACCOUNT_VERSE_IDS = [137, 138, 139, 140];
const PROTECTED_SUBACCOUNT_ID = 192;

function out(value = "") {
  process.stdout.write(`${value}\n`);
}

function isActiveSubaccount(row) {
  if (!row) return false;
  if (row.deactivated_at != null) return false;
  if (row.purged_at != null) return false;
  return true;
}

async function main() {
  const { supabase } = await import("../../backend-logic/shared/db.js");
  const checkedAt = new Date().toISOString();

  // 1. Membership snapshot for the 3 target rows.
  const { data: membershipSnapshot, error: mErr } = await supabase
    .from("verse_memberships")
    .select("id, verse_id, user_id, role, subaccount_id, status")
    .in("id", TARGET_MEMBERSHIP_IDS)
    .order("id", { ascending: true });
  if (mErr) throw mErr;

  // 2. Affected subaccount snapshot (user 28 / verses 137-140).
  const { data: subaccountSnapshot, error: sErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, profiledata, acc_settings, deactivated_at, purged_at")
    .eq("user_id", TARGET_USER_ID)
    .in("verse_id", SUBACCOUNT_VERSE_IDS)
    .order("id", { ascending: true });
  if (sErr) throw sErr;

  // 3. Do correct subaccounts already exist for (28, 138/139/140)?
  const existingCorrectSubaccounts = {};
  for (const verseId of TARGET_VERSE_IDS) {
    const rows = (subaccountSnapshot || []).filter((r) => Number(r.verse_id) === verseId);
    existingCorrectSubaccounts[verseId] = {
      anyRow: rows.length > 0,
      rows: rows.map((r) => ({
        id: r.id,
        active: isActiveSubaccount(r),
        deactivated_at: r.deactivated_at,
        purged_at: r.purged_at,
      })),
    };
  }

  // 4. Duplicate active subaccounts for (28, verse) pairs.
  const { data: dupSubRows, error: dsErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, deactivated_at, purged_at")
    .eq("user_id", TARGET_USER_ID)
    .in("verse_id", TARGET_VERSE_IDS);
  if (dsErr) throw dsErr;
  const dupSubCounts = {};
  for (const r of dupSubRows || []) {
    if (!isActiveSubaccount(r)) continue;
    const key = `${r.user_id}:${r.verse_id}`;
    dupSubCounts[key] = (dupSubCounts[key] || 0) + 1;
  }

  // 5. Duplicate active memberships for (28, verse) pairs.
  const { data: dupMemRows, error: dmErr } = await supabase
    .from("verse_memberships")
    .select("id, user_id, verse_id, status")
    .eq("user_id", TARGET_USER_ID)
    .in("verse_id", TARGET_VERSE_IDS)
    .eq("status", "active");
  if (dmErr) throw dmErr;
  const dupMemCounts = {};
  for (const r of dupMemRows || []) {
    const key = `${r.user_id}:${r.verse_id}`;
    dupMemCounts[key] = (dupMemCounts[key] || 0) + 1;
  }

  // 6. Subaccount 192 verification.
  const { data: sub192, error: s192Err } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, deactivated_at, purged_at")
    .eq("id", PROTECTED_SUBACCOUNT_ID)
    .maybeSingle();
  if (s192Err) throw s192Err;

  const sub192Ok = !!sub192
    && Number(sub192.user_id) === 28
    && Number(sub192.verse_id) === 137
    && isActiveSubaccount(sub192);

  const summary = {
    checkedAt,
    membershipSnapshot: membershipSnapshot || [],
    subaccountSnapshot: (subaccountSnapshot || []).map((r) => ({
      id: r.id,
      user_id: r.user_id,
      verse_id: r.verse_id,
      versetype: r.versetype,
      active: isActiveSubaccount(r),
      deactivated_at: r.deactivated_at,
      purged_at: r.purged_at,
    })),
    existingCorrectSubaccounts,
    duplicateActiveSubaccountCounts: dupSubCounts,
    duplicateActiveMembershipCounts: dupMemCounts,
    subaccount192: sub192,
    subaccount192Ok: sub192Ok,
  };

  out("Phase 0B Identity Repair Preflight (READ-ONLY)");
  out(`Checked at: ${checkedAt}`);
  out("");
  out("1. Membership snapshot (303, 318, 320):");
  for (const m of summary.membershipSnapshot) {
    out(`   membership#${m.id} verse=${m.verse_id} user=${m.user_id} role=${m.role} subaccount_id=${m.subaccount_id} status=${m.status}`);
  }
  out("");
  out("2. Affected subaccount snapshot (user 28 / verses 137-140):");
  for (const s of summary.subaccountSnapshot) {
    out(`   subaccount#${s.id} user=${s.user_id} verse=${s.verse_id} versetype=${s.versetype} active=${s.active} deactivated_at=${s.deactivated_at} purged_at=${s.purged_at}`);
  }
  out("");
  out("3. Existing correct subaccounts for (28, 138/139/140):");
  for (const verseId of TARGET_VERSE_IDS) {
    const info = summary.existingCorrectSubaccounts[verseId];
    out(`   verse ${verseId}: anyRow=${info.anyRow} rows=${JSON.stringify(info.rows)}`);
  }
  out("");
  out("4. Duplicate active subaccount counts (user 28, verses 138/139/140):");
  out(`   ${JSON.stringify(summary.duplicateActiveSubaccountCounts)}`);
  out("");
  out("5. Duplicate active membership counts (user 28, verses 138/139/140):");
  out(`   ${JSON.stringify(summary.duplicateActiveMembershipCounts)}`);
  out("");
  out("6. Subaccount 192 verification:");
  out(`   ${JSON.stringify(summary.subaccount192)}`);
  out(`   sub192Ok (user 28 / verse 137 / active) = ${summary.subaccount192Ok}`);
  out("");
  out("JSON_SUMMARY_START");
  out(JSON.stringify(summary, null, 2));
  out("JSON_SUMMARY_END");
}

main().catch((error) => {
  process.stderr.write(`phase0bIdentityPreflight failed: ${error?.stack || error?.message || error}\n`);
  process.exit(1);
});
