/**
 * Backer Claim Code Management — Inspect, Revoke, Reissue
 *
 * Usage:
 *   node backend-logic/scripts/manageBackerCodes.js --action=inspect --code=RORA-XXXX-XXXX-XXXX
 *   node backend-logic/scripts/manageBackerCodes.js --action=inspect --id=42
 *   node backend-logic/scripts/manageBackerCodes.js --action=revoke --id=42 --reason="Duplicate issued"
 *   node backend-logic/scripts/manageBackerCodes.js --action=stats
 *   node backend-logic/scripts/manageBackerCodes.js --action=cleanup-reservations
 */

import dotenv from "dotenv";
dotenv.config();

import crypto from "crypto";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function normalizeCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[\s\-]/g, "");
}

function hashCode(normalizedCode) {
  return crypto.createHash("sha256").update(normalizedCode).digest("hex");
}

async function inspectByCode(rawCode) {
  const normalized = normalizeCode(rawCode);
  const hash = hashCode(normalized);

  const { data, error } = await supabase
    .from("backer_claim_codes")
    .select("id, code_prefix, code_last4, badge_tier, grant_source, status, claimed_by_user_id, claimed_at, reserved_for_signup_token, reserved_at, reservation_expires_at, revoked_at, revoke_reason, created_at, updated_at")
    .eq("code_hash", hash)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function inspectById(id) {
  const { data, error } = await supabase
    .from("backer_claim_codes")
    .select("id, code_prefix, code_last4, badge_tier, grant_source, status, claimed_by_user_id, claimed_at, reserved_for_signup_token, reserved_at, reservation_expires_at, revoked_at, revoke_reason, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function revokeCode(id, reason) {
  const { data, error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "revoked",
      revoked_at: new Date().toISOString(),
      revoke_reason: reason || null,
    })
    .eq("id", id)
    .select("id, status, revoked_at, revoke_reason")
    .single();

  if (error) throw error;
  return data;
}

async function getStats() {
  const statuses = ["active", "reserved", "redeemed", "revoked", "expired"];
  const counts = {};

  for (const status of statuses) {
    const { count, error } = await supabase
      .from("backer_claim_codes")
      .select("id", { count: "exact", head: true })
      .eq("status", status);

    if (error) throw error;
    counts[status] = count;
  }

  return counts;
}

async function cleanupExpiredReservations() {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "active",
      reserved_for_signup_token: null,
      reserved_at: null,
      reservation_expires_at: null,
    })
    .eq("status", "reserved")
    .lt("reservation_expires_at", now)
    .select("id");

  if (error) throw error;
  return data || [];
}

async function main() {
  const action = readFlag("action");

  if (action === "inspect") {
    const rawCode = readFlag("code");
    const id = readFlag("id");

    let row;
    if (rawCode) {
      row = await inspectByCode(rawCode);
    } else if (id) {
      row = await inspectById(parseInt(id, 10));
    } else {
      logger.error({ context: "manageBackerCodes" }, "Provide --code=... or --id=...");
      process.exit(1);
    }

    if (!row) {
      logger.info({ context: "manageBackerCodes.inspect" }, "No matching claim code found.");
    } else {
      logger.info({ context: "manageBackerCodes.inspect", ...row }, "Claim code details:");
    }
    return;
  }

  if (action === "revoke") {
    const id = readFlag("id");
    const reason = readFlag("reason");
    if (!id) {
      logger.error({ context: "manageBackerCodes" }, "Provide --id=... for revocation.");
      process.exit(1);
    }

    const result = await revokeCode(parseInt(id, 10), reason);
    logger.info({ context: "manageBackerCodes.revoke", ...result }, "Code revoked.");
    return;
  }

  if (action === "stats") {
    const counts = await getStats();
    logger.info({ context: "manageBackerCodes.stats", ...counts }, "Claim code status breakdown:");
    return;
  }

  if (action === "cleanup-reservations") {
    const cleaned = await cleanupExpiredReservations();
    logger.info({ context: "manageBackerCodes.cleanup", count: cleaned.length }, "Expired reservations cleaned up.");
    return;
  }

  logger.error({ context: "manageBackerCodes" }, "Unknown --action. Use: inspect, revoke, stats, cleanup-reservations");
  process.exit(1);
}

main().catch((error) => {
  logger.error({ err: error, context: "manageBackerCodes" }, "Management operation failed.");
  process.exit(1);
});
