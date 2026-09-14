/**
 * Process Username Reservations
 *
 * Consumes `username_reservation_requests` rows with status=pending and
 * converts them into real reservations in `username_reservations`.
 *
 * Priority order:
 *   1. reward_tier = 'username_priority', backer_number ASC
 *   2. reward_tier = 'username_standard', backer_number ASC
 *
 * For each request we:
 *   - test preferred_username first, then each backup in order
 *   - accept the first one that passes both real-user + active-reservation checks
 *   - create a reservation row without a claim code yet
 *   - mark the request row reserved (or needs_followup if none fit)
 *
 * Usage:
 *   node backend-logic/scripts/processUsernameReservations.js
 *   node backend-logic/scripts/processUsernameReservations.js --dry-run
 *   node backend-logic/scripts/processUsernameReservations.js --limit=50
 *   node backend-logic/scripts/processUsernameReservations.js --tier=username_priority
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { openReservationRequestEmail, reservationEmailColumns } from "../roraArch/contracts/reservationEmail.js";
import {
  normalizeUsernameKey,
  isUsernameAvailableForReservation,
} from "../roraArch/contracts/usernameReservation.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

const TIER_ORDER = ["username_priority", "username_standard"];

async function fetchPendingForTier(tier, limit) {
  let query = supabase
    .from("username_reservation_requests")
    .select("*")
    .eq("status", "pending")
    .eq("reward_tier", tier)
    .order("kickstarter_backer_number", { ascending: true });

  if (limit && Number.isFinite(limit) && limit > 0) {
    query = query.limit(limit);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function issueReservation(request, chosenUsername, { dryRun }) {
  const normalizedUsername = normalizeUsernameKey(chosenUsername);

  if (dryRun) {
    return {
      reservation: {
        id: null,
        username: chosenUsername,
        username_normalized: normalizedUsername,
      },
    };
  }

  const insertPayload = {
    source: request.source,
    reservation_type: "kickstarter_username",
    reward_tier: request.reward_tier,
    kickstarter_backer_number: request.kickstarter_backer_number,
    ...reservationEmailColumns(openReservationRequestEmail(request)),
    reserved_for_name: request.kickstarter_backer_name || null,
    username: chosenUsername,
    username_normalized: normalizedUsername,
    status: "reserved",
    metadata: {
      request_id: request.id,
    },
  };

  const { data, error } = await supabase
    .from("username_reservations")
    .insert(insertPayload)
    .select()
    .single();

  if (error) throw error;
  return { reservation: data };
}

async function markRequestReserved(request, reservation) {
  const { error } = await supabase
    .from("username_reservation_requests")
    .update({
      status: "reserved",
      reserved_username: reservation.username,
      reserved_username_normalized: reservation.username_normalized,
      reservation_id: reservation.id,
      processed_at: new Date().toISOString(),
    })
    .eq("id", request.id);

  if (error) throw error;
}

async function markRequestNeedsFollowup(request, notes) {
  const { error } = await supabase
    .from("username_reservation_requests")
    .update({
      status: "needs_followup",
      processed_at: new Date().toISOString(),
      notes,
    })
    .eq("id", request.id);

  if (error) throw error;
}

async function processRequest(request, { dryRun }) {
  const candidates = [request.preferred_username, ...(request.backup_usernames || [])];
  const attempts = [];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const check = await isUsernameAvailableForReservation(candidate);
    attempts.push({ candidate, ...check });
    if (check.available) {
      const { reservation } = await issueReservation(request, candidate, { dryRun });
      if (!dryRun) {
        await markRequestReserved(request, reservation);
      }
      return { outcome: "reserved", username: candidate };
    }
  }

  const noteLines = attempts.map((a) => `${a.candidate}: ${a.reason || "unavailable"}`);
  const notes = `No candidate available. Attempts: ${noteLines.join("; ")}`;

  if (!dryRun) {
    await markRequestNeedsFollowup(request, notes);
  }
  return { outcome: "needs_followup", notes };
}

async function main() {
  const dryRun = hasFlag("dry-run");
  const limit = Number.parseInt(readFlag("limit") || "0", 10) || 0;
  const tierFilter = readFlag("tier");

  const tiersToRun = tierFilter
    ? [tierFilter].filter((t) => TIER_ORDER.includes(t))
    : TIER_ORDER;

  if (tierFilter && tiersToRun.length === 0) {
    logger.error({ context: "processUsernameReservations", tierFilter }, "Invalid --tier");
    process.exit(1);
  }

  logger.info(
    { context: "processUsernameReservations", tiers: tiersToRun, dryRun, limit },
    "Starting reservation processing",
  );

  const stats = { reserved: 0, needs_followup: 0 };

  for (const tier of tiersToRun) {
    const requests = await fetchPendingForTier(tier, limit);
    logger.info(
      { context: "processUsernameReservations", tier, count: requests.length },
      "Processing tier",
    );

    for (const request of requests) {
      try {
        const result = await processRequest(request, { dryRun });
        stats[result.outcome] = (stats[result.outcome] || 0) + 1;
        logger.info(
          {
            context: "processUsernameReservations.request",
            request_id: request.id,
            tier,
            backer_number: request.kickstarter_backer_number,
            outcome: result.outcome,
            username: result.username || null,
          },
          "Request processed",
        );
      } catch (err) {
        logger.error(
          { err, context: "processUsernameReservations.request", request_id: request.id },
          "Request processing failed",
        );
      }
    }
  }

  logger.info(
    { context: "processUsernameReservations", stats, dryRun },
    "Processing complete",
  );
}

main().catch((err) => {
  logger.error({ err, context: "processUsernameReservations" }, "Script failed");
  process.exit(1);
});
