#!/usr/bin/env node
/**
 * Phase 0B — Identity Data Repair (Option A).
 *
 * Narrowly scoped live repair for the 3 membership/subaccount mismatches found
 * in Phase 0. For each affected membership it creates the correct self-verse
 * subaccount for the exact (user_id, verse_id) via the blessed
 * `createSelfVerseIdentity` helper, then surgically points ONLY that membership
 * row (by id) at the new subaccount.
 *
 * Targets (and ONLY these):
 *   membership 303 -> user 28 / verse 138 / owner
 *   membership 318 -> user 28 / verse 139 / member
 *   membership 320 -> user 28 / verse 140 / owner
 *
 * Subaccount 192 (user 28 / verse 137) is read but NEVER mutated.
 *
 * Default mode is a DRY RUN that re-validates preflight and stops before any
 * write. Pass --apply to perform the mutation.
 *
 * Usage:
 *   node scripts/audits/phase0bIdentityRepair.mjs            # dry run
 *   node scripts/audits/phase0bIdentityRepair.mjs --apply    # mutate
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

const APPLY = process.argv.includes("--apply");

const TARGETS = [
  { membershipId: 303, userId: 28, verseId: 138, role: "owner" },
  { membershipId: 318, userId: 28, verseId: 139, role: "member" },
  { membershipId: 320, userId: 28, verseId: 140, role: "owner" },
];
const PROTECTED_SUBACCOUNT_ID = 192;
const PROTECTED_SUBACCOUNT_VERSE = 137;
const PROTECTED_SUBACCOUNT_USER = 28;

function out(value = "") {
  process.stdout.write(`${value}\n`);
}

function isActiveSubaccount(row) {
  if (!row) return false;
  if (row.deactivated_at != null) return false;
  if (row.purged_at != null) return false;
  return true;
}

async function snapshot(supabase) {
  const { data: memberships, error: mErr } = await supabase
    .from("verse_memberships")
    .select("id, verse_id, user_id, role, subaccount_id, status")
    .in("id", TARGETS.map((t) => t.membershipId))
    .order("id", { ascending: true });
  if (mErr) throw mErr;

  const { data: subaccounts, error: sErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, deactivated_at, purged_at")
    .eq("user_id", PROTECTED_SUBACCOUNT_USER)
    .in("verse_id", [137, 138, 139, 140])
    .order("id", { ascending: true });
  if (sErr) throw sErr;

  return { memberships: memberships || [], subaccounts: subaccounts || [] };
}

async function validatePreflight(supabase) {
  const problems = [];
  const snap = await snapshot(supabase);

  // Memberships must match the expected Phase 0 shape exactly.
  for (const t of TARGETS) {
    const m = snap.memberships.find((row) => Number(row.id) === t.membershipId);
    if (!m) { problems.push(`membership ${t.membershipId} not found`); continue; }
    if (Number(m.verse_id) !== t.verseId) problems.push(`membership ${t.membershipId} verse_id ${m.verse_id} != ${t.verseId}`);
    if (Number(m.user_id) !== t.userId) problems.push(`membership ${t.membershipId} user_id ${m.user_id} != ${t.userId}`);
    if (String(m.role) !== t.role) problems.push(`membership ${t.membershipId} role ${m.role} != ${t.role}`);
    if (Number(m.subaccount_id) !== PROTECTED_SUBACCOUNT_ID) problems.push(`membership ${t.membershipId} subaccount_id ${m.subaccount_id} != ${PROTECTED_SUBACCOUNT_ID}`);
    if (String(m.status) !== "active") problems.push(`membership ${t.membershipId} status ${m.status} != active`);
  }

  // No ACTIVE subaccount may already exist for any target (user, verse).
  for (const t of TARGETS) {
    const existing = snap.subaccounts.filter(
      (s) => Number(s.user_id) === t.userId && Number(s.verse_id) === t.verseId
    );
    const active = existing.filter(isActiveSubaccount);
    if (active.length > 0) {
      problems.push(`unexpected active subaccount already exists for user ${t.userId} / verse ${t.verseId}: ${active.map((r) => r.id).join(",")}`);
    }
  }

  // Subaccount 192 must still be user 28 / verse 137 / active.
  const sub192 = snap.subaccounts.find((s) => Number(s.id) === PROTECTED_SUBACCOUNT_ID);
  if (!sub192) {
    problems.push("subaccount 192 not found in snapshot");
  } else {
    if (Number(sub192.user_id) !== PROTECTED_SUBACCOUNT_USER) problems.push(`subaccount 192 user_id ${sub192.user_id} != ${PROTECTED_SUBACCOUNT_USER}`);
    if (Number(sub192.verse_id) !== PROTECTED_SUBACCOUNT_VERSE) problems.push(`subaccount 192 verse_id ${sub192.verse_id} != ${PROTECTED_SUBACCOUNT_VERSE}`);
    if (!isActiveSubaccount(sub192)) problems.push("subaccount 192 is not active");
  }

  // No duplicate active memberships for the target (user, verse) pairs.
  const { data: dupMem, error: dmErr } = await supabase
    .from("verse_memberships")
    .select("id, user_id, verse_id, status")
    .eq("user_id", 28)
    .in("verse_id", TARGETS.map((t) => t.verseId))
    .eq("status", "active");
  if (dmErr) throw dmErr;
  const dupCounts = {};
  for (const r of dupMem || []) {
    const key = `${r.user_id}:${r.verse_id}`;
    dupCounts[key] = (dupCounts[key] || 0) + 1;
  }
  for (const [key, count] of Object.entries(dupCounts)) {
    if (count > 1) problems.push(`duplicate active memberships for ${key}: ${count}`);
  }

  return { snap, problems };
}

async function main() {
  const { supabase } = await import("../../backend-logic/shared/db.js");
  const { createSelfVerseIdentity } = await import("../../backend-logic/verseArch/selfVerse/selfVerseIdentity.js");
  const { findUserById } = await import("../../backend-logic/roraArch/models/identityModel.js");

  const checkedAt = new Date().toISOString();
  out(`Phase 0B Identity Repair — mode=${APPLY ? "APPLY" : "DRY-RUN"}`);
  out(`Checked at: ${checkedAt}`);
  out("");

  const { snap: beforeSnapshot, problems } = await validatePreflight(supabase);

  out("Preflight validation:");
  if (problems.length === 0) {
    out("  PASSED — target rows match Phase 0 and repair is safe.");
  } else {
    out("  FAILED — aborting before any mutation:");
    for (const p of problems) out(`    - ${p}`);
    out("");
    out("No mutation performed.");
    process.exit(1);
  }
  out("");
  out("Before snapshot:");
  out(JSON.stringify(beforeSnapshot, null, 2));
  out("");

  if (!APPLY) {
    out("DRY RUN complete. Re-run with --apply to perform the repair.");
    return;
  }

  // ---- Mutation phase (Option A) ----
  const results = [];
  for (const t of TARGETS) {
    const user = await findUserById(t.userId);
    if (!user?.id) throw new Error(`could not load user ${t.userId}`);

    const { data: verseRow, error: vErr } = await supabase
      .from("verses")
      .select("verse_id, template_key, is_predefined")
      .eq("verse_id", t.verseId)
      .maybeSingle();
    if (vErr) throw vErr;
    if (!verseRow) throw new Error(`could not load verse ${t.verseId}`);
    if (verseRow.is_predefined === true) throw new Error(`verse ${t.verseId} is predefined — refusing self-verse identity`);

    // Create the correct subaccount for the exact (user_id, verse_id) and link
    // the membership keyed on (verse_id, user_id) via the blessed helper.
    const subaccount = await createSelfVerseIdentity(
      user,
      { verse_id: verseRow.verse_id, template_key: verseRow.template_key },
      t.role
    );

    // Authoritative, surgical: point ONLY membership id t.membershipId at the
    // new subaccount, guarded by user_id + verse_id so a mis-id can't escape.
    const { data: updatedMembership, error: updErr } = await supabase
      .from("verse_memberships")
      .update({ subaccount_id: subaccount.id })
      .eq("id", t.membershipId)
      .eq("user_id", t.userId)
      .eq("verse_id", t.verseId)
      .select("id, verse_id, user_id, role, subaccount_id, status")
      .single();
    if (updErr) throw updErr;

    results.push({
      membershipId: t.membershipId,
      userId: t.userId,
      verseId: t.verseId,
      role: t.role,
      newSubaccountId: subaccount.id,
      membershipAfter: updatedMembership,
    });
    out(`  repaired membership#${t.membershipId} (user ${t.userId}/verse ${t.verseId}) -> subaccount#${subaccount.id}`);
  }

  out("");
  const afterSnapshot = await snapshot(supabase);

  // Re-verify subaccount 192 is untouched.
  const sub192After = afterSnapshot.subaccounts.find((s) => Number(s.id) === PROTECTED_SUBACCOUNT_ID);
  const sub192Ok = !!sub192After
    && Number(sub192After.user_id) === PROTECTED_SUBACCOUNT_USER
    && Number(sub192After.verse_id) === PROTECTED_SUBACCOUNT_VERSE
    && isActiveSubaccount(sub192After);

  out("After snapshot:");
  out(JSON.stringify(afterSnapshot, null, 2));
  out("");
  out(`Subaccount 192 unchanged (user 28 / verse 137 / active): ${sub192Ok}`);
  out("");
  out("Repair results:");
  out(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  process.stderr.write(`phase0bIdentityRepair failed: ${error?.stack || error?.message || error}\n`);
  process.exit(1);
});
