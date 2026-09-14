/**
 * Send Username Reservation Reopen Invites
 *
 * Run ONCE when Rora reopens to the public. For every reservation with
 * status='reserved' AND opening_invite_sent_at IS NULL, this:
 *
 *   1) Generates a fresh one-time claim code and stores only its hash
 *   2) Sends a Resend email with their username + raw claim code + 30-day instructions
 *   3) Sets opening_invite_sent_at    = now()
 *      Sets claim_window_started_at  = now()
 *      Sets claim_deadline_at        = now() + CLAIM_WINDOW_DAYS (default 30)
 *
 * Backers then enter `theirusername/THEIRCODE` in the signup username field
 * to claim. Raw codes are not stored server-side; only sha256 hashes plus
 * prefix/last4 are persisted.
 *
 * Usage:
 *   node backend-logic/scripts/sendUsernameReopenInvites.js
 *   node backend-logic/scripts/sendUsernameReopenInvites.js --dry-run
 *   node backend-logic/scripts/sendUsernameReopenInvites.js --days=30
 *   node backend-logic/scripts/sendUsernameReopenInvites.js --limit=100
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { sendTransactionalEmail } from "../roraArch/services/emailSender.js";
import { allocateReservationClaimCode } from "../roraArch/contracts/usernameReservation.js";
import { RESERVATION_EMAIL_SELECT, openReservationEmail } from "../roraArch/contracts/reservationEmail.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function buildBodyText(reservation, rawCode, deadlineStr) {
  const name = reservation.reserved_for_name || "there";
  return (
    `Hi ${name},\n\n` +
    `Rora is now open to the public. Your reserved username is ready to claim.\n\n` +
    `Reserved username: ${reservation.username}\n` +
    `Claim code: ${rawCode}\n` +
    `Claim deadline: ${deadlineStr}\n\n` +
    `How to claim:\n` +
    `  1. Go to the Rora signup page.\n` +
    `  2. In the username field, enter:\n` +
    `         ${reservation.username}/${rawCode}\n` +
    `  3. Finish the rest of signup as normal.\n\n` +
    `If you don't claim within 30 days, the username will be released.\n\n` +
    `Thanks for backing Rora.\n\n— The Rora team\n`
  );
}

function buildBodyHtml(reservation, rawCode, deadlineStr) {
  const name = reservation.reserved_for_name || "there";
  return (
    `<p>Hi ${name},</p>` +
    `<p>Rora is now open to the public. Your reserved username is ready to claim.</p>` +
    `<p><strong>Reserved username:</strong> ${reservation.username}<br/>` +
    `<strong>Claim code:</strong> <code>${rawCode}</code><br/>` +
    `<strong>Claim deadline:</strong> ${deadlineStr}</p>` +
    `<p><strong>How to claim:</strong></p>` +
    `<ol>` +
      `<li>Go to the Rora signup page.</li>` +
      `<li>In the username field, enter <code>${reservation.username}/${rawCode}</code>.</li>` +
      `<li>Finish the rest of signup as normal.</li>` +
    `</ol>` +
    `<p>If you don't claim within 30 days, the username will be released.</p>` +
    `<p>Thanks for backing Rora.<br/>— The Rora team</p>`
  );
}

async function main() {
  const dryRun = hasFlag("dry-run");
  const days = Number.parseInt(readFlag("days") || "30", 10);
  const limit = Number.parseInt(readFlag("limit") || "0", 10) || 500;

  if (!Number.isFinite(days) || days <= 0 || days > 365) {
    logger.error({ context: "sendUsernameReopenInvites", days }, "Invalid --days (1-365)");
    process.exit(1);
  }

  const { data: reservations, error } = await supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name, status, opening_invite_sent_at`)
    .eq("status", "reserved")
    .is("opening_invite_sent_at", null)
    .order("id", { ascending: true })
    .limit(limit);

  if (error) {
    logger.error({ err: error, context: "sendUsernameReopenInvites" }, "Fetch failed");
    process.exit(1);
  }

  logger.info(
    { context: "sendUsernameReopenInvites", pending: reservations.length, days, dryRun },
    "Sending reopen invites",
  );

  const stats = { sent: 0, failed: 0, skipped: 0 };

  for (const reservation of reservations) {
    // The address is opened only for the send; a sealed copy that fails to open throws.
    const address = openReservationEmail(reservation);
    if (!address) {
      logger.warn(
        { context: "sendUsernameReopenInvites", id: reservation.id },
        "Skipping — no email on reservation",
      );
      stats.skipped += 1;
      continue;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const deadline = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const deadlineStr = deadline.toUTCString();
    let issuedCode;

    try {
      issuedCode = await allocateReservationClaimCode();
    } catch (err) {
      logger.error(
        { err, context: "sendUsernameReopenInvites.allocate", id: reservation.id },
        "Failed to allocate a unique claim code for reopen invite",
      );
      stats.failed += 1;
      continue;
    }

    if (dryRun) {
      logger.info(
        {
          context: "sendUsernameReopenInvites.dryRun",
          id: reservation.id,
          username: reservation.username,
          deadline: deadline.toISOString(),
          claim_code_prefix: issuedCode.prefix,
          claim_code_last4: issuedCode.last4,
        },
        "Would issue a fresh claim code and send reopen invite",
      );
      stats.sent += 1;
      continue;
    }

    try {
      const { data: prepared, error: prepareErr } = await supabase
        .from("username_reservations")
        .update({
          claim_code_hash: issuedCode.codeHash,
          claim_code_prefix: issuedCode.prefix,
          claim_code_last4: issuedCode.last4,
          claim_window_started_at: nowIso,
          claim_deadline_at: deadline.toISOString(),
        })
        .eq("id", reservation.id)
        .eq("status", "reserved")
        .is("opening_invite_sent_at", null)
        .select("id")
        .maybeSingle();

      if (prepareErr) {
        logger.error(
          { err: prepareErr, context: "sendUsernameReopenInvites.prepare", id: reservation.id },
          "Failed to store claim code hash before sending invite",
        );
        stats.failed += 1;
        continue;
      }

      if (!prepared) {
        logger.warn(
          { context: "sendUsernameReopenInvites.prepare", id: reservation.id },
          "Skipping — reservation was already processed by another worker",
        );
        stats.skipped += 1;
        continue;
      }

      await sendTransactionalEmail({
        to: address,
        subject: `Rora is open — claim your reserved username (${reservation.username})`,
        text: buildBodyText(reservation, issuedCode.rawCode, deadlineStr),
        html: buildBodyHtml(reservation, issuedCode.rawCode, deadlineStr),
        purpose: "reservation_reopen_invite",
      });

      const { data: marked, error: updateErr } = await supabase
        .from("username_reservations")
        .update({
          opening_invite_sent_at: nowIso,
        })
        .eq("id", reservation.id)
        .eq("status", "reserved")
        .eq("claim_code_hash", issuedCode.codeHash)
        .is("opening_invite_sent_at", null)
        .select("id")
        .maybeSingle();

      if (updateErr) {
        logger.error(
          { err: updateErr, context: "sendUsernameReopenInvites.mark", id: reservation.id },
          "Email sent and claim code is active, but failed to mark opening_invite_sent_at",
        );
        stats.failed += 1;
        continue;
      }

      if (!marked) {
        logger.error(
          { context: "sendUsernameReopenInvites.mark", id: reservation.id },
          "Email sent and claim code is active, but invite state was not marked",
        );
        stats.failed += 1;
        continue;
      }

      stats.sent += 1;
    } catch (err) {
      logger.error(
        { err, context: "sendUsernameReopenInvites.send", id: reservation.id },
        "Email send failed after preparing a fresh claim code",
      );
      stats.failed += 1;
    }
  }

  logger.info({ context: "sendUsernameReopenInvites", stats, dryRun, days }, "Done");
}

main().catch((err) => {
  logger.error({ err, context: "sendUsernameReopenInvites" }, "Script failed");
  process.exit(1);
});
