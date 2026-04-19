/**
 * Release Expired Username Reservations
 *
 * Finds reservations with:
 *   - status = 'reserved'
 *   - claim_deadline_at < now()
 *
 * and flips them to `released`, records released_at + release_reason, and
 * updates the linked `username_reservation_requests` row to `released` too.
 *
 * Once released, the underlying `username_normalized` value is freed up for
 * public signup because the active-reservation unique index is partial
 * (WHERE status IN ('reserved','claimed')).
 *
 * Usage:
 *   node backend-logic/scripts/releaseExpiredUsernameReservations.js
 *   node backend-logic/scripts/releaseExpiredUsernameReservations.js --dry-run
 *   node backend-logic/scripts/releaseExpiredUsernameReservations.js --reason=claim_window_expired
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

async function main() {
  const dryRun = hasFlag("dry-run");
  const reason = readFlag("reason") || "claim_window_expired";
  const nowIso = new Date().toISOString();

  const { data: expired, error } = await supabase
    .from("username_reservations")
    .select("id, username, reserved_for_email, claim_deadline_at")
    .eq("status", "reserved")
    .not("claim_deadline_at", "is", null)
    .lt("claim_deadline_at", nowIso);

  if (error) {
    logger.error({ err: error, context: "releaseExpiredUsernameReservations" }, "Fetch failed");
    process.exit(1);
  }

  logger.info(
    {
      context: "releaseExpiredUsernameReservations",
      count: expired.length,
      dryRun,
      reason,
    },
    "Found expired reservations",
  );

  if (expired.length === 0) return;

  if (dryRun) {
    for (const row of expired) {
      logger.info(
        {
          context: "releaseExpiredUsernameReservations.dryRun",
          id: row.id,
          username: row.username,
          deadline: row.claim_deadline_at,
        },
        "Would release",
      );
    }
    return;
  }

  const stats = { released: 0, request_updated: 0, failed: 0 };

  for (const row of expired) {
    try {
      const { data: updated, error: updateErr } = await supabase
        .from("username_reservations")
        .update({
          status: "released",
          released_at: nowIso,
          release_reason: reason,
        })
        .eq("id", row.id)
        .eq("status", "reserved")
        .select("id")
        .maybeSingle();

      if (updateErr) {
        logger.error(
          { err: updateErr, context: "releaseExpiredUsernameReservations.update", id: row.id },
          "Release failed",
        );
        stats.failed += 1;
        continue;
      }

      if (!updated) {
        // Already transitioned by another worker — non-fatal.
        continue;
      }
      stats.released += 1;

      // Sync linked request row (non-fatal if it fails).
      try {
        const { error: requestErr } = await supabase
          .from("username_reservation_requests")
          .update({ status: "released" })
          .eq("reservation_id", row.id);
        if (!requestErr) stats.request_updated += 1;
      } catch (err) {
        logger.warn(
          { err, context: "releaseExpiredUsernameReservations.requestSync", id: row.id },
          "Failed to sync linked request row",
        );
      }
    } catch (err) {
      logger.error(
        { err, context: "releaseExpiredUsernameReservations.row", id: row.id },
        "Unexpected failure",
      );
      stats.failed += 1;
    }
  }

  logger.info({ context: "releaseExpiredUsernameReservations", stats }, "Done");
}

main().catch((err) => {
  logger.error({ err, context: "releaseExpiredUsernameReservations" }, "Script failed");
  process.exit(1);
});
