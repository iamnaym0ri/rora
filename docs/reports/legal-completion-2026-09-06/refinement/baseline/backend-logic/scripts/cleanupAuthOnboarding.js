/**
 * Auth Onboarding Cleanup — cron-friendly maintenance script
 *
 * Railway cron setup:
 * - Start command: npm run cleanup:authOnboarding
 * - Schedule: daily during off-peak (for example 03:40 UTC)
 *
 * Usage:
 * - node scripts/cleanupAuthOnboarding.js
 * - node scripts/cleanupAuthOnboarding.js --dryRun=1
 * - node scripts/cleanupAuthOnboarding.js --daysCodes=14
 * - node scripts/cleanupAuthOnboarding.js --batchSize=5000
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS_CODES = 30;
const DEFAULT_BATCH_SIZE = 5000;

function parseArgs() {
  const out = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--([A-Za-z0-9_]+)=(.+)$/);
    if (!match) continue;
    out[match[1]] = match[2];
  }
  return out;
}

function parsePositiveInt(value, fallback) {
  const next = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(next) || next <= 0) return fallback;
  return next;
}

function parseBool(value) {
  const clean = String(value || "").trim().toLowerCase();
  return clean === "1" || clean === "true" || clean === "yes" || clean === "on";
}

async function countRowsPending(nowIso) {
  const { count, error } = await supabase
    .from("pending_signups")
    .select("token", { count: "exact", head: true })
    .lt("expires_at", nowIso);
  if (error) throw error;
  return Number(count || 0);
}

function buildCodeFilter(nowIso, codesCutoffIso) {
  return `expires_at.lt.${nowIso},consumed_at.not.is.null,created_at.lt.${codesCutoffIso}`;
}

async function countRowsCodes(nowIso, codesCutoffIso) {
  const { count, error } = await supabase
    .from("email_verification_codes")
    .select("id", { count: "exact", head: true })
    .or(buildCodeFilter(nowIso, codesCutoffIso));
  if (error) throw error;
  return Number(count || 0);
}

async function deletePendingSignups(nowIso, batchSize) {
  let totalDeleted = 0;
  let batch = 0;

  while (true) {
    const { data, error } = await supabase
      .from("pending_signups")
      .select("token")
      .lt("expires_at", nowIso)
      .order("expires_at", { ascending: true })
      .limit(batchSize);

    if (error) throw error;
    if (!data || data.length === 0) break;

    const tokens = data
      .map((row) => String(row?.token || "").trim())
      .filter(Boolean);
    if (tokens.length === 0) break;

    const { error: deleteErr } = await supabase
      .from("pending_signups")
      .delete()
      .in("token", tokens);
    if (deleteErr) throw deleteErr;

    batch += 1;
    totalDeleted += tokens.length;
    console.log(`[cleanup:auth] pending_signups batch ${batch}: deleted ${tokens.length} (total ${totalDeleted})`);

    if (tokens.length < batchSize) break;
  }

  return totalDeleted;
}

async function deleteVerificationCodes(nowIso, codesCutoffIso, batchSize) {
  let totalDeleted = 0;
  let batch = 0;

  while (true) {
    const { data, error } = await supabase
      .from("email_verification_codes")
      .select("id")
      .or(buildCodeFilter(nowIso, codesCutoffIso))
      .order("created_at", { ascending: true })
      .limit(batchSize);

    if (error) throw error;
    if (!data || data.length === 0) break;

    const ids = data
      .map((row) => Number(row?.id))
      .filter((id) => Number.isFinite(id));
    if (ids.length === 0) break;

    const { error: deleteErr } = await supabase
      .from("email_verification_codes")
      .delete()
      .in("id", ids);
    if (deleteErr) throw deleteErr;

    batch += 1;
    totalDeleted += ids.length;
    console.log(`[cleanup:auth] email_verification_codes batch ${batch}: deleted ${ids.length} (total ${totalDeleted})`);

    if (ids.length < batchSize) break;
  }

  return totalDeleted;
}

async function main() {
  const args = parseArgs();
  const daysCodes = parsePositiveInt(args.daysCodes, DEFAULT_DAYS_CODES);
  const batchSize = parsePositiveInt(args.batchSize, DEFAULT_BATCH_SIZE);
  const dryRun = parseBool(args.dryRun) || parseBool(process.env.DRY_RUN);

  const now = new Date();
  const nowIso = now.toISOString();
  const codesCutoffIso = new Date(now.getTime() - daysCodes * DAY_MS).toISOString();

  console.log("=== Auth Onboarding Cleanup ===");
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE"}`);
  console.log(`Cutoff pending_signups.expires_at < ${nowIso}`);
  console.log(`Cutoff email_verification_codes.created_at < ${codesCutoffIso} (daysCodes=${daysCodes})`);
  console.log(`Batch size: ${batchSize}`);

  if (dryRun) {
    const [pendingCount, codesCount] = await Promise.all([
      countRowsPending(nowIso),
      countRowsCodes(nowIso, codesCutoffIso),
    ]);
    console.log(`[cleanup:auth][dry-run] pending_signups: ${pendingCount} rows would be deleted`);
    console.log(`[cleanup:auth][dry-run] email_verification_codes: ${codesCount} rows would be deleted`);
    process.exit(0);
  }

  const pendingDeleted = await deletePendingSignups(nowIso, batchSize);
  const codesDeleted = await deleteVerificationCodes(nowIso, codesCutoffIso, batchSize);

  console.log("=== Auth Onboarding Cleanup Summary ===");
  console.log(`pending_signups deleted: ${pendingDeleted}`);
  console.log(`email_verification_codes deleted: ${codesDeleted}`);
  process.exit(0);
}

main().catch((error) => {
  console.error("[cleanup:auth] fatal:", error?.message || error);
  process.exit(1);
});
