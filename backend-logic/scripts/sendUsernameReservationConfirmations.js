/**
 * Send Username Reservation Confirmations
 *
 * For every reservation with `status = 'reserved'` AND
 * `confirmation_sent_at IS NULL`, send a one-time confirmation email via
 * Resend (or the configured EMAIL_SENDER_MODE).
 *
 * IMPORTANT: This script does NOT send a claim code. Reservations are
 * confirmed first, then the reopen-invite script generates a fresh one-time
 * code later when public signup opens.
 *
 * Usage:
 *   node backend-logic/scripts/sendUsernameReservationConfirmations.js
 *   node backend-logic/scripts/sendUsernameReservationConfirmations.js --dry-run
 *   node backend-logic/scripts/sendUsernameReservationConfirmations.js --limit=25
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { sendTransactionalEmail } from "../roraArch/services/emailSender.js";
import { RESERVATION_EMAIL_SELECT, openReservationEmail } from "../roraArch/contracts/reservationEmail.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function buildBodyText(reservation) {
  const name = reservation.reserved_for_name || "there";
  return (
    `Hi ${name},\n\n` +
    `Good news — your Rora username reservation is confirmed.\n\n` +
    `Reserved username: ${reservation.username}\n\n` +
    `Rora isn't open for public signups yet. When we reopen, we'll send you ` +
    `another email with your one-time claim code. You'll have 30 days from ` +
    `that reopen email to claim this username.\n\n` +
    `Thanks for backing Rora.\n\n— The Rora team\n`
  );
}

function buildBodyHtml(reservation) {
  const name = reservation.reserved_for_name || "there";
  return (
    `<p>Hi ${name},</p>` +
    `<p>Good news — your Rora username reservation is confirmed.</p>` +
    `<p><strong>Reserved username:</strong> ${reservation.username}</p>` +
    `<p>Rora isn't open for public signups yet. When we reopen, we'll send ` +
    `you another email with your one-time claim code. You'll have 30 days ` +
    `from that reopen email to claim this username.</p>` +
    `<p>Thanks for backing Rora.<br/>— The Rora team</p>`
  );
}

async function main() {
  const dryRun = hasFlag("dry-run");
  const limit = Number.parseInt(readFlag("limit") || "0", 10) || 500;

  const { data: reservations, error } = await supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name, status, confirmation_sent_at`)
    .eq("status", "reserved")
    .is("confirmation_sent_at", null)
    .order("id", { ascending: true })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "sendUsernameReservationConfirmations" }, "Fetch failed");
    process.exit(1);
  }

  logger.info(
    { context: "sendUsernameReservationConfirmations", pending: reservations.length, dryRun },
    "Sending confirmation emails",
  );

  const stats = { sent: 0, failed: 0, skipped: 0 };

  for (const reservation of reservations) {
    // The address is opened only for the send; a sealed copy that fails to open throws.
    const address = openReservationEmail(reservation);
    if (!address) {
      logger.warn(
        { context: "sendUsernameReservationConfirmations", id: reservation.id },
        "Skipping — no email on reservation",
      );
      stats.skipped += 1;
      continue;
    }

    if (dryRun) {
      logger.info(
        {
          context: "sendUsernameReservationConfirmations.dryRun",
          id: reservation.id,
          username: reservation.username,
        },
        "Would send confirmation",
      );
      stats.sent += 1;
      continue;
    }

    try {
      await sendTransactionalEmail({
        to: address,
        subject: `Your Rora username is reserved: ${reservation.username}`,
        text: buildBodyText(reservation),
        html: buildBodyHtml(reservation),
        purpose: "reservation_confirmation",
      });

      const { error: updateErr } = await supabase
        .from("username_reservations")
        .update({ confirmation_sent_at: new Date().toISOString() })
        .eq("id", reservation.id)
        .is("confirmation_sent_at", null);

      if (updateErr) {
        logger.error(
          { err: updateErr, context: "sendUsernameReservationConfirmations.mark", id: reservation.id },
          "Email sent but failed to mark confirmation_sent_at",
        );
        stats.failed += 1;
        continue;
      }

      stats.sent += 1;
    } catch (err) {
      logger.error(
        { err, context: "sendUsernameReservationConfirmations.send", id: reservation.id },
        "Email send failed",
      );
      stats.failed += 1;
    }
  }

  logger.info({ context: "sendUsernameReservationConfirmations", stats, dryRun }, "Done");
}

main().catch((err) => {
  logger.error({ err, context: "sendUsernameReservationConfirmations" }, "Script failed");
  process.exit(1);
});
