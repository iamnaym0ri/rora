/**
 * Reissue Username Reservation Claim Code
 *
 * Support/operator utility for replacing the current claim code on an
 * existing username reservation with a fresh one-time code.
 *
 * Lookup:
 *   - by reservation id, or
 *   - by reserved email
 *
 * Safe order:
 *   1) allocate fresh code
 *   2) replace stored hash/prefix/last4 + update metadata audit trail
 *   3) send email unless --no-email
 *
 * If email send fails, the newly stored code remains the valid one. The
 * operator can retry intentionally or deliver it manually.
 *
 * Usage:
 *   node backend-logic/scripts/reissueUsernameReservationClaimCode.js --reservation-id=42
 *   node backend-logic/scripts/reissueUsernameReservationClaimCode.js --email=user@example.com --dry-run
 *   node backend-logic/scripts/reissueUsernameReservationClaimCode.js --reservation-id=42 --no-email
 *   node backend-logic/scripts/reissueUsernameReservationClaimCode.js --reservation-id=42 --json
 */

import dotenv from "dotenv";
dotenv.config();

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

const TERMINAL_STATUSES = new Set(["released", "expired", "cancelled"]);
const SELECT_FIELDS = [
  "id",
  "source",
  "reservation_type",
  "reward_tier",
  "kickstarter_backer_number",
  "reserved_for_email",
  "reserved_for_email_enc",
  "reserved_for_email_bidx",
  "reserved_for_name",
  "username",
  "username_normalized",
  "claim_code_hash",
  "claim_code_prefix",
  "claim_code_last4",
  "status",
  "reserved_at",
  "opening_invite_sent_at",
  "claim_window_started_at",
  "claim_deadline_at",
  "claimed_by_user_id",
  "claimed_at",
  "released_at",
  "release_reason",
  "metadata",
].join(", ");

// The reservation address codec, loaded with the script's other dependencies
// (after LOG_LEVEL is settled). Every read of the address goes through it.
let codec = null;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function parseReservationId(raw) {
  const parsed = Number.parseInt(String(raw || "").trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function safeMetadata(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {};
}

function buildDeadlineInfo(deadlineValue) {
  if (!deadlineValue) {
    return {
      exists: false,
      iso: null,
      utc: null,
      expired: false,
      remainingMs: null,
      remainingLabel: null,
    };
  }

  const deadline = new Date(deadlineValue);
  if (!Number.isFinite(deadline.getTime())) {
    return {
      exists: false,
      iso: null,
      utc: null,
      expired: false,
      remainingMs: null,
      remainingLabel: null,
    };
  }

  const remainingMs = deadline.getTime() - Date.now();
  return {
    exists: true,
    iso: deadline.toISOString(),
    utc: deadline.toUTCString(),
    expired: remainingMs < 0,
    remainingMs,
    remainingLabel: formatRemainingTime(remainingMs),
  };
}

function formatRemainingTime(ms) {
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return "expired";

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (ms >= day) {
    const days = Math.ceil(ms / day);
    return `${days} day${days === 1 ? "" : "s"} remaining`;
  }

  if (ms >= hour) {
    const hours = Math.ceil(ms / hour);
    return `${hours} hour${hours === 1 ? "" : "s"} remaining`;
  }

  const minutes = Math.ceil(ms / minute);
  return `${minutes} minute${minutes === 1 ? "" : "s"} remaining`;
}

function summarizeReservation(row) {
  const deadline = buildDeadlineInfo(row?.claim_deadline_at);
  return {
    reservationId: row?.id ?? null,
    username: row?.username || null,
    email: codec.openReservationEmail(row) || null,
    status: row?.status || null,
    claimDeadlineAt: deadline.iso,
    claimDeadlineUtc: deadline.utc,
    claimWindowRemaining: deadline.remainingLabel,
    openingInviteSentAt: row?.opening_invite_sent_at || null,
    claimWindowStartedAt: row?.claim_window_started_at || null,
  };
}

function makeMetadataUpdate(row, { reason, reissuedBy, nowIso }) {
  const metadata = safeMetadata(row.metadata);
  const previousCount = Number.parseInt(String(metadata.reissue_count ?? "0"), 10);
  const reissueCount = Number.isFinite(previousCount) && previousCount >= 0 ? previousCount + 1 : 1;

  const next = {
    ...metadata,
    reissue_count: reissueCount,
    last_reissued_at: nowIso,
    last_reissue_reason: reason,
  };

  if (reissuedBy) {
    next.last_reissued_by = reissuedBy;
  }

  return next;
}

function buildReissueEmailText(reservation, rawCode, deadlineInfo) {
  const name = reservation.reserved_for_name || "there";
  const deadlineBlock = deadlineInfo.exists
    ? `Claim deadline: ${deadlineInfo.utc}${deadlineInfo.remainingLabel ? ` (${deadlineInfo.remainingLabel})` : ""}\n\n`
    : "";

  return (
    `Hi ${name},\n\n` +
    `Support has issued a new Rora username reservation claim code for you.\n\n` +
    `Reserved username: ${reservation.username}\n` +
    `New claim code: ${rawCode}\n\n` +
    `${deadlineBlock}` +
    `How to claim:\n` +
    `  1. Go to the Rora signup page.\n` +
    `  2. In the username field, enter:\n` +
    `         ${reservation.username}/${rawCode}\n` +
    `  3. Finish the rest of signup as normal.\n\n` +
    `Your previous claim code is no longer valid.\n\n` +
    `— The Rora team\n`
  );
}

function buildReissueEmailHtml(reservation, rawCode, deadlineInfo) {
  const name = reservation.reserved_for_name || "there";
  const deadlineHtml = deadlineInfo.exists
    ? `<p><strong>Claim deadline:</strong> ${deadlineInfo.utc}${deadlineInfo.remainingLabel ? ` (${deadlineInfo.remainingLabel})` : ""}</p>`
    : "";

  return (
    `<p>Hi ${name},</p>` +
    `<p>Support has issued a new Rora username reservation claim code for you.</p>` +
    `<p><strong>Reserved username:</strong> ${reservation.username}<br/>` +
    `<strong>New claim code:</strong> <code>${rawCode}</code></p>` +
    `${deadlineHtml}` +
    `<p><strong>How to claim:</strong></p>` +
    `<ol>` +
      `<li>Go to the Rora signup page.</li>` +
      `<li>In the username field, enter <code>${reservation.username}/${rawCode}</code>.</li>` +
      `<li>Finish the rest of signup as normal.</li>` +
    `</ol>` +
    `<p>Your previous claim code is no longer valid.</p>` +
    `<p>— The Rora team</p>`
  );
}

function createFailure({ code, message, reservation = null, extra = {} }) {
  return {
    ok: false,
    error: { code, message },
    reservation,
    ...extra,
  };
}

async function fetchReservationById(supabase, reservationId) {
  const { data, error } = await supabase
    .from("username_reservations")
    .select(SELECT_FIELDS)
    .eq("id", reservationId)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

async function fetchReservationByEmail(supabase, email) {
  const query = supabase
    .from("username_reservations")
    .select(SELECT_FIELDS);
  // Off: the historical case-insensitive match. Dual/sealed: the keyed index.
  const { data, error } = await codec
    .filterReservationsByEmail(query, email, { pattern: email.replace(/[\\%_]/g, "\\$&") })
    .order("id", { ascending: true });

  if (error) throw error;
  return data || [];
}

function resolveReservationFromEmail(rows) {
  if (rows.length === 0) {
    return createFailure({
      code: "reservation_not_found",
      message: "No reservation matched that email.",
    });
  }

  const reservedRows = rows.filter((row) => row.status === "reserved");
  if (reservedRows.length > 1) {
    return createFailure({
      code: "multiple_matches_by_email",
      message: "Multiple reserved reservations matched that email. Re-run with --reservation-id.",
      extra: {
        matches: reservedRows.map((row) => ({
          reservationId: row.id,
          username: row.username,
          status: row.status,
        })),
      },
    });
  }

  if (reservedRows.length === 1) {
    return { ok: true, reservation: reservedRows[0] };
  }

  if (rows.length > 1) {
    return createFailure({
      code: "multiple_matches_by_email",
      message: "Multiple historical reservations matched that email. Re-run with --reservation-id.",
      extra: {
        matches: rows.map((row) => ({
          reservationId: row.id,
          username: row.username,
          status: row.status,
        })),
      },
    });
  }

  return { ok: true, reservation: rows[0] };
}

function checkEligibility(reservation, { noEmail }) {
  if (!reservation) {
    return createFailure({
      code: "reservation_not_found",
      message: "No matching reservation was found.",
    });
  }

  const summary = summarizeReservation(reservation);

  if (String(reservation.username || "").trim() === "") {
    return createFailure({
      code: "missing_reserved_username",
      message: "Reservation is missing its reserved username.",
      reservation: summary,
    });
  }

  if (reservation.status === "claimed" || reservation.claimed_at || reservation.claimed_by_user_id) {
    return createFailure({
      code: "reservation_already_claimed",
      message: "This reservation has already been claimed and cannot be reissued.",
      reservation: summary,
    });
  }

  if (TERMINAL_STATUSES.has(reservation.status) || reservation.released_at) {
    return createFailure({
      code: "reservation_not_active",
      message: "This reservation is no longer active and cannot be reissued.",
      reservation: summary,
    });
  }

  if (reservation.status !== "reserved") {
    return createFailure({
      code: "reservation_not_reserved",
      message: `Only reservations in status 'reserved' can be reissued. Current status: ${reservation.status}.`,
      reservation: summary,
    });
  }

  const deadlineInfo = buildDeadlineInfo(reservation.claim_deadline_at);
  if (deadlineInfo.expired) {
    return createFailure({
      code: "reservation_outside_claim_window",
      message: "This reservation is outside its claim window and cannot be reissued.",
      reservation: summary,
    });
  }

  if (!noEmail && String(codec.openReservationEmail(reservation) || "").trim() === "") {
    return createFailure({
      code: "missing_reservation_email",
      message: "This reservation has no email address, so the new code cannot be sent.",
      reservation: summary,
    });
  }

  return {
    ok: true,
    reservation,
    deadlineInfo,
  };
}

function emitJson(payload) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
}

function emitHumanSuccess(logger, result) {
  logger.info(
    {
      context: "reissueUsernameReservationClaimCode",
      reservation_id: result.reservation.reservationId,
      username: result.reservation.username,
      status: result.reservation.status,
      eligible: true,
      dry_run: result.dryRun,
      no_email: result.noEmail,
      email_sent: result.email.sent,
      email_skipped: result.email.skipped,
      claim_deadline_at: result.reservation.claimDeadlineAt,
      claim_window_remaining: result.reservation.claimWindowRemaining,
      reason: result.reason,
      reissue_count: result.audit.reissueCount,
    },
    result.dryRun ? "Would reissue reservation claim code" : "Reservation claim code reissued",
  );

  if (result.claimCode) {
    logger.info(
      {
        context: "reissueUsernameReservationClaimCode",
        reservation_id: result.reservation.reservationId,
        username: result.reservation.username,
        claim_code: result.claimCode,
      },
      result.email.sent
        ? "New claim code retained for operator reference after email failure"
        : "New claim code issued without email delivery",
    );
  }
}

function emitHumanFailure(logger, result) {
  logger.error(
    {
      context: "reissueUsernameReservationClaimCode",
      code: result.error.code,
      reservation_id: result.reservation?.reservationId || null,
      username: result.reservation?.username || null,
      status: result.reservation?.status || null,
      claim_deadline_at: result.reservation?.claimDeadlineAt || null,
      claim_window_remaining: result.reservation?.claimWindowRemaining || null,
      matches: result.matches || null,
    },
    result.error.message,
  );

  if (result.claimCode) {
    logger.error(
      {
        context: "reissueUsernameReservationClaimCode",
        reservation_id: result.reservation?.reservationId || null,
        username: result.reservation?.username || null,
        claim_code: result.claimCode,
      },
      "Email failed after storing a fresh claim code; this is now the valid code",
    );
  }
}

async function main() {
  const dryRun = hasFlag("dry-run");
  const noEmail = hasFlag("no-email");
  const json = hasFlag("json");
  const reason = readFlag("reason") || "manual_reissue";
  const reissuedBy = readFlag("reissued-by") || "";
  const reservationId = parseReservationId(readFlag("reservation-id"));
  const email = normalizeEmail(readFlag("email"));

  if (json) {
    process.env.LOG_LEVEL = "silent";
  }

  const [{ supabase }, { logger }, { sendTransactionalEmail }, { allocateReservationClaimCode }, reservationEmailCodec] = await Promise.all([
    import("../shared/db.js"),
    import("../shared/logger.js"),
    import("../roraArch/services/emailSender.js"),
    import("../roraArch/contracts/usernameReservation.js"),
    import("../roraArch/contracts/reservationEmail.js"),
  ]);
  codec = reservationEmailCodec;

  if ((reservationId && email) || (!reservationId && !email)) {
    const result = createFailure({
      code: "invalid_lookup_args",
      message: "Provide exactly one lookup flag: --reservation-id=... or --email=....",
    });
    if (json) emitJson(result);
    else emitHumanFailure(logger, result);
    process.exit(1);
  }

  let matched;
  try {
    if (reservationId) {
      const reservation = await fetchReservationById(supabase, reservationId);
      matched = reservation
        ? { ok: true, reservation }
        : createFailure({
            code: "reservation_not_found",
            message: "No reservation matched that reservation id.",
          });
    } else {
      const rows = await fetchReservationByEmail(supabase, email);
      matched = resolveReservationFromEmail(rows);
    }
  } catch (err) {
    const result = createFailure({
      code: "reservation_lookup_failed",
      message: "Reservation lookup failed.",
      extra: { detail: err?.message || "unknown_error" },
    });
    if (json) emitJson(result);
    else emitHumanFailure(logger, result);
    process.exit(1);
  }

  if (!matched.ok) {
    if (json) emitJson(matched);
    else emitHumanFailure(logger, matched);
    process.exit(1);
  }

  const eligibility = checkEligibility(matched.reservation, { noEmail });
  if (!eligibility.ok) {
    if (json) emitJson(eligibility);
    else emitHumanFailure(logger, eligibility);
    process.exit(1);
  }

  let issuedCode;
  try {
    issuedCode = await allocateReservationClaimCode();
  } catch (err) {
    const result = createFailure({
      code: "claim_code_allocation_failed",
      message: "Failed to allocate a fresh unique claim code.",
      reservation: summarizeReservation(eligibility.reservation),
      extra: { detail: err?.message || "unknown_error" },
    });
    if (json) emitJson(result);
    else emitHumanFailure(logger, result);
    process.exit(1);
  }

  const plannedReissueCount = Number.parseInt(
    String(safeMetadata(eligibility.reservation.metadata).reissue_count ?? "0"),
    10,
  );

  if (dryRun) {
    const result = {
      ok: true,
      dryRun: true,
      noEmail,
      reason,
      reservation: summarizeReservation(eligibility.reservation),
      eligible: true,
      issued: {
        previewOnly: true,
        stored: false,
        claimCodePrefix: issuedCode.prefix,
        claimCodeLast4: issuedCode.last4,
      },
      email: {
        attempted: false,
        sent: false,
        skipped: true,
      },
      audit: {
        reissueCount: (Number.isFinite(plannedReissueCount) ? plannedReissueCount : 0) + 1,
        lastReissuedAt: new Date().toISOString(),
        lastReissueReason: reason,
        ...(reissuedBy ? { lastReissuedBy: reissuedBy } : {}),
      },
    };

    if (json) emitJson(result);
    else emitHumanSuccess(logger, result);
    return;
  }

  const nowIso = new Date().toISOString();
  const nextMetadata = makeMetadataUpdate(eligibility.reservation, { reason, reissuedBy, nowIso });

  let updatedReservation;
  try {
    const { data, error } = await supabase
      .from("username_reservations")
      .update({
        claim_code_hash: issuedCode.codeHash,
        claim_code_prefix: issuedCode.prefix,
        claim_code_last4: issuedCode.last4,
        metadata: nextMetadata,
      })
      .eq("id", eligibility.reservation.id)
      .eq("status", "reserved")
      .select(SELECT_FIELDS)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      const result = createFailure({
        code: "reservation_state_changed",
        message: "Reservation was not updated because its state changed during reissue.",
        reservation: summarizeReservation(eligibility.reservation),
      });
      if (json) emitJson(result);
      else emitHumanFailure(logger, result);
      process.exit(1);
    }

    updatedReservation = data;
  } catch (err) {
    const result = createFailure({
      code: "claim_code_store_failed",
      message: "Failed to store the fresh claim code on the reservation.",
      reservation: summarizeReservation(eligibility.reservation),
      extra: { detail: err?.message || "unknown_error" },
    });
    if (json) emitJson(result);
    else emitHumanFailure(logger, result);
    process.exit(1);
  }

  const summary = summarizeReservation(updatedReservation);
  const auditMetadata = safeMetadata(updatedReservation.metadata);
  const baseResult = {
    ok: true,
    dryRun: false,
    noEmail,
    reason,
    reservation: summary,
    eligible: true,
    issued: {
      previewOnly: false,
      stored: true,
      claimCodePrefix: issuedCode.prefix,
      claimCodeLast4: issuedCode.last4,
    },
    email: {
      attempted: !noEmail,
      sent: false,
      skipped: noEmail,
    },
    audit: {
      reissueCount: auditMetadata.reissue_count || 1,
      lastReissuedAt: auditMetadata.last_reissued_at || nowIso,
      lastReissueReason: auditMetadata.last_reissue_reason || reason,
      ...(auditMetadata.last_reissued_by ? { lastReissuedBy: auditMetadata.last_reissued_by } : {}),
    },
  };

  if (noEmail) {
    const result = {
      ...baseResult,
      claimCode: issuedCode.rawCode,
    };
    if (json) emitJson(result);
    else emitHumanSuccess(logger, result);
    return;
  }

  try {
    await sendTransactionalEmail({
      to: codec.openReservationEmail(updatedReservation),
      subject: `Your new Rora claim code for ${updatedReservation.username}`,
      text: buildReissueEmailText(updatedReservation, issuedCode.rawCode, eligibility.deadlineInfo),
      html: buildReissueEmailHtml(updatedReservation, issuedCode.rawCode, eligibility.deadlineInfo),
      purpose: "reservation_claim_code_reissue",
    });

    const result = {
      ...baseResult,
      email: {
        attempted: true,
        sent: true,
        skipped: false,
      },
    };
    if (json) emitJson(result);
    else emitHumanSuccess(logger, result);
    return;
  } catch (err) {
    const result = {
      ...createFailure({
        code: "email_send_failed",
        message: "Email send failed after the fresh claim code was stored.",
        reservation: summary,
      }),
      dryRun: false,
      noEmail: false,
      reason,
      eligible: true,
      issued: {
        previewOnly: false,
        stored: true,
        claimCodePrefix: issuedCode.prefix,
        claimCodeLast4: issuedCode.last4,
      },
      email: {
        attempted: true,
        sent: false,
        skipped: false,
        errorCode: err?.code || "email_sender_failed",
        errorMessage: err?.message || "Email send failed.",
      },
      audit: baseResult.audit,
      claimCode: issuedCode.rawCode,
    };
    if (json) emitJson(result);
    else emitHumanFailure(logger, result);
    process.exit(1);
  }
}

main().catch((err) => {
  const payload = {
    ok: false,
    error: {
      code: "script_failed",
      message: err?.message || "Script failed unexpectedly.",
    },
  };
  if (hasFlag("json")) {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  } else {
    process.stderr.write(`${payload.error.message}\n`);
  }
  process.exit(1);
});
