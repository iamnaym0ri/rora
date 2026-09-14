/**
 * Admin Ops Service — portal-wrapped fulfillment and support workflows.
 *
 * Each exported function mirrors the behavior of a shell script under
 * `backend-logic/scripts/` but is callable inline from the privilege router.
 * Scripts remain as operator escape hatches; the portal drives the normal
 * workflow through these functions so every action is gated, previewable,
 * and auditable.
 *
 * These helpers stay side-effect-free aside from the DB writes they own, and
 * return structured results so the router can audit actor + inputs + outcome.
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { getRateLimitHealth } from "../../shared/rateLimit.js";
import { getDeployedVersion } from "../../shared/deploymentVersion.js";
import { getIpAllowlistCapability } from "../../moderationArch/privilege/privilegeAuthService.js";
import { getWorkerObservability } from "../../verseArch/configCore/workerObservability.js";
import { platformProbeModel } from "../../verseArch/platformProbe/platformProbeModel.js";
import { platformHeartbeatModel } from "../../verseArch/platformHeartbeat/platformHeartbeatModel.js";
import { sendTransactionalEmail } from "./emailSender.js";
import {
  allocateReservationClaimCode,
  normalizeUsernameKey,
  isUsernameAvailableForReservation,
} from "../contracts/usernameReservation.js";
import {
  buildKickstarterBackerBadgeGrantValues,
  KICKSTARTER_BACKER_BADGE_SOURCE,
  KICKSTARTER_BACKER_BADGE_TIER,
} from "../contracts/backerBadge.js";
import {
  assertBackerCodeGenerationAllowed,
  BACKER_BADGE_HARD_CAP,
  getBackerCapacitySnapshot,
  normalizeBackerCodeCapError,
} from "../contracts/backerBadgeCap.js";
import { findUserByIdentifier } from "../models/identityModel.js";
import { resolveEmail, protectedFieldsMode } from "../contracts/protectedFields.js";
import {
  RESERVATION_ADDRESS_SCAN_LIMIT,
  RESERVATION_EMAIL_SELECT,
  addressSortAvailable,
  filterReservationsByEmail,
  isCompleteAddress,
  matchReservationAddressFragment,
  openReservationEmail,
  openReservationRequestEmail,
  publicReservationRow,
  reservationEmailColumns,
  reservationRequestEmailColumns,
} from "../contracts/reservationEmail.js";
import { grantBackerBadge as grantBackerBadgeRow } from "../models/authOnboardingModel.js";

const VALID_TIERS = new Set(["username_standard", "username_priority"]);
const REQUIRED_IMPORT_COLUMNS = [
  "backer_number",
  "backer_name",
  "email",
  "reward_tier",
  "preferred_username",
];
const BACKUP_COLUMNS = ["backup_1", "backup_2", "backup_3", "backup_4", "backup_5"];
const TIER_ORDER = ["username_priority", "username_standard"];
const TERMINAL_RESERVATION_STATUSES = new Set(["released", "expired", "cancelled"]);

// Escape PostgREST ilike metacharacters so operator-typed search strings are
// treated literally. Without this a stray `%` or `_` widens the match set.
function escapeLikePattern(value) {
  return String(value).replace(/([\\%_])/g, "\\$1");
}

// ─── CSV parsing (matches importUsernameReservationRequests.js) ─────

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\r") continue;
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => String(v || "").trim() !== ""));
}

function cleanStr(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function toRow(headers, cells) {
  const obj = {};
  for (let i = 0; i < headers.length; i += 1) {
    obj[headers[i]] = cells[i] !== undefined ? cells[i] : "";
  }
  return obj;
}

// ─── Username reservation: CSV import ───────────────────────────────

/**
 * Parse + validate a reservation-request CSV. When `commit=false`, returns a
 * preview (counts, sample rows, row errors). When `commit=true`, also upserts
 * the parsed rows. The client is expected to call preview, review, then call
 * again with `commit=true`.
 */
export async function importReservationRequestsFromCsv({
  csvText,
  source = "kickstarter",
  commit = false,
}) {
  const raw = String(csvText || "");
  if (!raw.trim()) {
    const err = new Error("CSV payload is empty");
    err.status = 400;
    err.code = "import_empty_csv";
    throw err;
  }

  const rows = parseCsv(raw);
  if (rows.length < 2) {
    const err = new Error("CSV has no data rows");
    err.status = 400;
    err.code = "import_no_rows";
    throw err;
  }

  const headers = rows[0].map((h) => String(h || "").trim().toLowerCase());
  for (const col of REQUIRED_IMPORT_COLUMNS) {
    if (!headers.includes(col)) {
      const err = new Error(`CSV missing required column: ${col}`);
      err.status = 400;
      err.code = "import_missing_column";
      throw err;
    }
  }

  const parsed = [];
  const errors = [];

  for (let i = 1; i < rows.length; i += 1) {
    const rowObj = toRow(headers, rows[i]);
    const lineNum = i + 1;

    const backerNumRaw = cleanStr(rowObj.backer_number);
    const backerNumber = Number.parseInt(backerNumRaw || "", 10);
    if (!Number.isFinite(backerNumber) || backerNumber <= 0) {
      errors.push({ line: lineNum, reason: "invalid backer_number", value: backerNumRaw });
      continue;
    }

    const rewardTier = cleanStr(rowObj.reward_tier);
    if (!rewardTier || !VALID_TIERS.has(rewardTier)) {
      errors.push({ line: lineNum, reason: "invalid reward_tier", value: rewardTier });
      continue;
    }

    const email = cleanStr(rowObj.email);
    if (!email) {
      errors.push({ line: lineNum, reason: "missing email" });
      continue;
    }

    const preferredUsername = cleanStr(rowObj.preferred_username);
    if (!preferredUsername) {
      errors.push({ line: lineNum, reason: "missing preferred_username" });
      continue;
    }

    const backups = BACKUP_COLUMNS.map((col) => cleanStr(rowObj[col])).filter(Boolean);

    parsed.push({
      source,
      reward_tier: rewardTier,
      kickstarter_backer_number: backerNumber,
      kickstarter_backer_name: cleanStr(rowObj.backer_name),
      ...reservationRequestEmailColumns(email.toLowerCase()),
      preferred_username: preferredUsername,
      backup_usernames: backups,
      status: "pending",
      _previewEmail: email.toLowerCase(),
    });
  }

  const sample = parsed.slice(0, 5).map((row) => ({
    backerNumber: row.kickstarter_backer_number,
    email: row._previewEmail,
    preferred: row.preferred_username,
    tier: row.reward_tier,
  }));

  if (!commit) {
    return {
      committed: false,
      total: rows.length - 1,
      accepted: parsed.length,
      errors,
      sample,
    };
  }

  if (parsed.length === 0) {
    return { committed: true, inserted: 0, total: rows.length - 1, errors, sample };
  }

  const { data, error } = await supabase
    .from("username_reservation_requests")
    // `_previewEmail` exists only for the preview above; it is not a column.
    .upsert(parsed.map(({ _previewEmail, ...row }) => row), { onConflict: "source,kickstarter_backer_number,reward_tier" })
    .select("id");

  if (error) throw error;

  return {
    committed: true,
    total: rows.length - 1,
    accepted: parsed.length,
    inserted: (data || []).length,
    errors,
    sample,
  };
}

// ─── Username reservation: processing ───────────────────────────────

export async function processReservationRequests({ dryRun = true, limit = 0, tier = null } = {}) {
  const tiers = tier ? (TIER_ORDER.includes(tier) ? [tier] : []) : TIER_ORDER;
  if (tier && tiers.length === 0) {
    const err = new Error("Invalid tier filter");
    err.status = 400;
    err.code = "invalid_tier";
    throw err;
  }

  const stats = { reserved: 0, needs_followup: 0, failed: 0 };
  const details = [];

  for (const currentTier of tiers) {
    let query = supabase
      .from("username_reservation_requests")
      .select("*")
      .eq("status", "pending")
      .eq("reward_tier", currentTier)
      .order("kickstarter_backer_number", { ascending: true });
    if (limit && Number.isFinite(limit) && limit > 0) query = query.limit(limit);
    const { data: requests, error } = await query;
    if (error) throw error;

    for (const request of requests || []) {
      const candidates = [request.preferred_username, ...(request.backup_usernames || [])].filter(Boolean);
      let outcome = "needs_followup";
      let chosenUsername = null;
      const attempts = [];

      for (const candidate of candidates) {
        const check = await isUsernameAvailableForReservation(candidate);
        attempts.push({ candidate, ...check });
        if (check.available) {
          chosenUsername = candidate;
          break;
        }
      }

      if (chosenUsername) {
        outcome = "reserved";

        if (!dryRun) {
          try {
            const normalizedUsername = normalizeUsernameKey(chosenUsername);
            const { data: reservation, error: insertErr } = await supabase
              .from("username_reservations")
              .insert({
                source: request.source,
                reservation_type: "kickstarter_username",
                reward_tier: request.reward_tier,
                kickstarter_backer_number: request.kickstarter_backer_number,
                ...reservationEmailColumns(openReservationRequestEmail(request)),
                reserved_for_name: request.kickstarter_backer_name || null,
                username: chosenUsername,
                username_normalized: normalizedUsername,
                status: "reserved",
                metadata: { request_id: request.id },
              })
              .select()
              .single();

            if (insertErr) throw insertErr;

            const { error: markErr } = await supabase
              .from("username_reservation_requests")
              .update({
                status: "reserved",
                reserved_username: reservation.username,
                reserved_username_normalized: reservation.username_normalized,
                reservation_id: reservation.id,
                processed_at: new Date().toISOString(),
              })
              .eq("id", request.id);

            if (markErr) throw markErr;
          } catch (err) {
            logger.error({ err, context: "adminOps.processReservations", requestId: request.id }, "Failed to process request");
            stats.failed += 1;
            continue;
          }
        }
      } else if (!dryRun) {
        const noteLines = attempts.map((a) => `${a.candidate}: ${a.reason || "unavailable"}`);
        const notes = `No candidate available. Attempts: ${noteLines.join("; ")}`;
        const { error: markErr } = await supabase
          .from("username_reservation_requests")
          .update({
            status: "needs_followup",
            processed_at: new Date().toISOString(),
            notes,
          })
          .eq("id", request.id);
        if (markErr) {
          stats.failed += 1;
          continue;
        }
      }

      stats[outcome] = (stats[outcome] || 0) + 1;
      details.push({
        request_id: request.id,
        tier: currentTier,
        backer_number: request.kickstarter_backer_number,
        outcome,
        username: chosenUsername || null,
      });
    }
  }

  return { dryRun, tiers, stats, details: details.slice(0, 50), totalDetails: details.length };
}

// ─── Username reservation: search + detail ──────────────────────────

const RESERVATION_SORTS = {
  id_desc: { column: "id", ascending: false },
  id_asc: { column: "id", ascending: true },
  reserved_at_desc: { column: "reserved_at", ascending: false, nullsFirst: false },
  reserved_at_asc: { column: "reserved_at", ascending: true, nullsFirst: false },
  email_asc: { column: "reserved_for_email", ascending: true },
  email_desc: { column: "reserved_for_email", ascending: false },
};

export async function searchReservations({
  email = null,
  username = null,
  status = null,
  source = null,
  tier = null,
  sort = "id_desc",
  limit = 50,
  offset = 0,
} = {}) {
  const capped = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 50));
  const startAt = Math.max(0, Number.parseInt(offset, 10) || 0);
  const requested = RESERVATION_SORTS[sort] ? sort : "id_desc";
  // A sealed address has no order the database can see; an address sort falls
  // back to id order and the response says so (`sortApplied`).
  const sortApplied = requested.startsWith("email_") && !addressSortAvailable() ? "id_desc" : requested;
  const sortSpec = RESERVATION_SORTS[sortApplied];

  const mode = protectedFieldsMode();
  const ordered = (options) => supabase
    .from("username_reservations")
    .select(RESERVATION_SEARCH_COLUMNS, options)
    .order(sortSpec.column, { ascending: sortSpec.ascending, nullsFirst: sortSpec.nullsFirst });
  const otherFilters = (query) => {
    if (username) query = query.ilike("username", `%${escapeLikePattern(username)}%`);
    if (status) query = query.eq("status", status);
    if (source) query = query.eq("source", source);
    if (tier) query = query.eq("reward_tier", tier);
    return query;
  };

  // Sealed: no readable address column is left for the database to match. The
  // first RESERVATION_ADDRESS_SCAN_LIMIT reservations that pass the other
  // filters are opened and matched in process (any part of the address, any
  // case); a complete address also reaches rows beyond that bound through the
  // keyed index. Nothing beyond the bound is decrypted.
  if (email && mode === "sealed") {
    const { data, count, error } = await otherFilters(ordered({ count: "exact" })).range(0, RESERVATION_ADDRESS_SCAN_LIMIT - 1);
    if (error) throw error;
    const scanned = (data || []).map(publicReservationRow);
    const matches = matchReservationAddressFragment(scanned, email);
    const complete = (count || 0) <= scanned.length;
    if (!complete && isCompleteAddress(email)) {
      const seen = new Set(matches.map((row) => String(row.id)));
      const { data: exact, error: exactError } = await filterReservationsByEmail(otherFilters(ordered()), email, { pattern: null, mode: "sealed" }).range(0, 999);
      if (exactError) throw exactError;
      // Rows outside the scanned range come after it in the same order.
      for (const row of (exact || []).map(publicReservationRow)) if (!seen.has(String(row.id))) matches.push(row);
    }
    return {
      items: matches.slice(startAt, startAt + capped),
      total: matches.length,
      limit: capped,
      offset: startAt,
      sortApplied,
      emailMatch: "substring",
      emailSearch: { scanned: scanned.length, scanLimit: RESERVATION_ADDRESS_SCAN_LIMIT, complete, completeAddressSearchedEverywhere: !complete && isCompleteAddress(email) },
    };
  }

  // Off: the historical substring match. Dual: the same substring match on the
  // readable column, or the keyed index.
  let query = otherFilters(ordered({ count: "exact" })).range(startAt, startAt + capped - 1);
  if (email) query = filterReservationsByEmail(query, email, { pattern: `%${escapeLikePattern(email)}%` });

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    items: (data || []).map(publicReservationRow),
    total: count || 0,
    limit: capped,
    offset: startAt,
    sortApplied,
    emailMatch: "substring",
    ...(email ? { emailSearch: { scanned: null, scanLimit: null, complete: true, completeAddressSearchedEverywhere: false } } : {}),
  };
}

const RESERVATION_SEARCH_COLUMNS = `id, source, reward_tier, username, username_normalized, status, ${RESERVATION_EMAIL_SELECT}, reserved_for_name, reserved_at, opening_invite_sent_at, confirmation_sent_at, claim_window_started_at, claim_deadline_at, claimed_by_user_id, claimed_at, released_at, release_reason, metadata`;

export async function getReservationDetail(reservationId) {
  const id = Number.parseInt(reservationId, 10);
  if (!Number.isFinite(id) || id <= 0) {
    const err = new Error("Invalid reservation id");
    err.status = 400;
    throw err;
  }

  const { data, error } = await supabase
    .from("username_reservations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    const err = new Error("Reservation not found");
    err.status = 404;
    throw err;
  }

  return publicReservationRow(data);
}

// ─── Username reservation: confirmation blast ───────────────────────

function buildConfirmationBodyText(reservation) {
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

function buildConfirmationBodyHtml(reservation) {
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

export async function previewReservationConfirmationBlast({ limit = 500 } = {}) {
  const capped = Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500));
  const { data, error, count } = await supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name, status, confirmation_sent_at`, { count: "exact" })
    .eq("status", "reserved")
    .is("confirmation_sent_at", null)
    .order("id", { ascending: true })
    .limit(capped);

  if (error) throw error;

  return {
    pending: count || (data || []).length,
    sampleSize: Math.min(5, (data || []).length),
    sample: (data || []).slice(0, 5).map((row) => ({
      id: row.id,
      username: row.username,
      email: openReservationEmail(row),
    })),
    limit: capped,
  };
}

export async function executeReservationConfirmationBlast({ limit = 500, dryRun = false } = {}) {
  const capped = Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500));

  const { data: reservations, error } = await supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name`)
    .eq("status", "reserved")
    .is("confirmation_sent_at", null)
    .order("id", { ascending: true })
    .limit(capped);

  if (error) throw error;

  const stats = { sent: 0, failed: 0, skipped: 0 };
  const failures = [];

  for (const reservation of reservations || []) {
    // Opened only here, for the send; a sealed copy that fails to open throws.
    const address = openReservationEmail(reservation);
    if (!address) {
      stats.skipped += 1;
      continue;
    }
    if (dryRun) {
      stats.sent += 1;
      continue;
    }

    try {
      await sendTransactionalEmail({
        to: address,
        subject: `Your Rora username is reserved: ${reservation.username}`,
        text: buildConfirmationBodyText(reservation),
        html: buildConfirmationBodyHtml(reservation),
        purpose: "reservation_confirmation",
      });

      const { error: updateErr } = await supabase
        .from("username_reservations")
        .update({ confirmation_sent_at: new Date().toISOString() })
        .eq("id", reservation.id)
        .is("confirmation_sent_at", null);

      if (updateErr) {
        stats.failed += 1;
        failures.push({ id: reservation.id, reason: "mark_failed" });
        continue;
      }

      stats.sent += 1;
    } catch (err) {
      stats.failed += 1;
      failures.push({ id: reservation.id, reason: err?.message || "send_failed" });
    }
  }

  return { dryRun, stats, failures: failures.slice(0, 25), limit: capped };
}

// ─── Username reservation: reopen-invite blast ──────────────────────

function buildReopenBodyText(reservation, rawCode, deadlineStr) {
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

function buildReopenBodyHtml(reservation, rawCode, deadlineStr) {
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

export async function previewReservationReopenBlast({ limit = 500 } = {}) {
  const capped = Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500));
  const { data, error, count } = await supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name`, { count: "exact" })
    .eq("status", "reserved")
    .is("opening_invite_sent_at", null)
    .order("id", { ascending: true })
    .limit(capped);

  if (error) throw error;

  return {
    pending: count || (data || []).length,
    sample: (data || []).slice(0, 5).map((row) => ({
      id: row.id,
      username: row.username,
      email: openReservationEmail(row),
    })),
    limit: capped,
  };
}

/**
 * @param {object}   options
 * @param {number}   options.days        claim window, 1-365
 * @param {number}   options.limit       cap on how many are mailed
 * @param {boolean}  options.dryRun
 * @param {string[]} [options.explicitIds]
 *   C-1 — the APPROVED COHORT. When present, the send is restricted to exactly
 *   these reservation ids, still filtered by the same eligibility predicates.
 *
 *   Without it this function re-ran an unrestricted "everyone eligible right
 *   now" query after the approval, so a reservation created between preview and
 *   execute received a claim code nobody had reviewed. With it, the recipient
 *   set is the one the operator approved: newly eligible rows are never added
 *   silently, and an approved row that stopped being eligible is reported as
 *   skipped rather than quietly dropped.
 */
export async function executeReservationReopenBlast({ days = 30, limit = 500, dryRun = false, explicitIds = null } = {}) {
  const dayNum = Number.parseInt(days, 10);
  if (!Number.isFinite(dayNum) || dayNum <= 0 || dayNum > 365) {
    const err = new Error("Invalid claim window (1-365 days)");
    err.status = 400;
    err.code = "invalid_days";
    throw err;
  }

  const capped = Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500));
  const cohort = Array.isArray(explicitIds) ? explicitIds.map(String) : null;

  if (cohort && cohort.length > capped) {
    const err = new Error("Approved cohort is larger than the approved limit");
    err.status = 400;
    err.code = "cohort_exceeds_limit";
    throw err;
  }

  // The eligibility predicates are IDENTICAL on both paths. Restricting to the
  // approved ids narrows the set; it never widens it and never relaxes a check.
  let query = supabase
    .from("username_reservations")
    .select(`id, username, ${RESERVATION_EMAIL_SELECT}, reserved_for_name`)
    .eq("status", "reserved")
    .is("opening_invite_sent_at", null)
    .order("id", { ascending: true })
    .limit(capped);

  if (cohort) query = query.in("id", cohort);

  const { data: reservations, error } = await query;

  if (error) throw error;

  const stats = { sent: 0, failed: 0, skipped: 0 };
  const failures = [];

  // An approved recipient that is no longer eligible must be reported, not
  // silently absent: the operator approved mail to them and they did not get it.
  const eligibleIds = new Set((reservations || []).map((row) => String(row.id)));
  const noLongerEligible = cohort ? cohort.filter((id) => !eligibleIds.has(id)) : [];
  stats.skipped += noLongerEligible.length;
  for (const id of noLongerEligible.slice(0, 25)) {
    failures.push({ id, reason: "no_longer_eligible" });
  }

  for (const reservation of reservations || []) {
    // Opened only here, for the send; a sealed copy that fails to open throws.
    const address = openReservationEmail(reservation);
    if (!address) {
      stats.skipped += 1;
      continue;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const deadline = new Date(now.getTime() + dayNum * 24 * 60 * 60 * 1000);
    const deadlineStr = deadline.toUTCString();

    if (dryRun) {
      stats.sent += 1;
      continue;
    }

    let issuedCode;
    try {
      issuedCode = await allocateReservationClaimCode();
    } catch (err) {
      stats.failed += 1;
      failures.push({ id: reservation.id, reason: "allocate_failed" });
      continue;
    }

    try {
      // Claim the row by writing opening_invite_sent_at AND the new claim code
      // in a single update — guarded by the `IS NULL` predicate so a concurrent
      // run or retry cannot double-claim it. Marking *before* the send means a
      // send failure after this point still won't produce a duplicate email on
      // retry; we compensate by reverting on failure below.
      const { data: claimed, error: prepareErr } = await supabase
        .from("username_reservations")
        .update({
          claim_code_hash: issuedCode.codeHash,
          claim_code_prefix: issuedCode.prefix,
          claim_code_last4: issuedCode.last4,
          claim_window_started_at: nowIso,
          claim_deadline_at: deadline.toISOString(),
          opening_invite_sent_at: nowIso,
        })
        .eq("id", reservation.id)
        .eq("status", "reserved")
        .is("opening_invite_sent_at", null)
        .select("id")
        .maybeSingle();

      if (prepareErr || !claimed) {
        stats.failed += 1;
        failures.push({ id: reservation.id, reason: prepareErr ? "prepare_failed" : "raced" });
        continue;
      }

      try {
        await sendTransactionalEmail({
          to: address,
          subject: `Rora is open — claim your reserved username (${reservation.username})`,
          text: buildReopenBodyText(reservation, issuedCode.rawCode, deadlineStr),
          html: buildReopenBodyHtml(reservation, issuedCode.rawCode, deadlineStr),
          purpose: "reservation_reopen_invite",
        });
      } catch (sendErr) {
        // Revert the mark so this row can be retried on the next run. Guard on
        // the claim code hash so we only undo *our* mark, not a raced winner.
        const { error: revertErr } = await supabase
          .from("username_reservations")
          .update({
            claim_code_hash: null,
            claim_code_prefix: null,
            claim_code_last4: null,
            claim_window_started_at: null,
            claim_deadline_at: null,
            opening_invite_sent_at: null,
          })
          .eq("id", reservation.id)
          .eq("claim_code_hash", issuedCode.codeHash);
        if (revertErr) {
          logger.error(
            { err: revertErr, reservationId: reservation.id, context: "adminOpsService.reopenBlast" },
            "Reopen blast revert after send failure failed — row now stuck with mark set",
          );
        }
        stats.failed += 1;
        failures.push({ id: reservation.id, reason: sendErr?.message || "send_failed" });
        continue;
      }

      stats.sent += 1;
    } catch (err) {
      stats.failed += 1;
      failures.push({ id: reservation.id, reason: err?.message || "send_failed" });
    }
  }

  return {
    dryRun,
    days: dayNum,
    stats,
    failures: failures.slice(0, 25),
    limit: capped,
    // What the send was actually restricted to, so the caller can verify the
    // dispatch matched the approval rather than inferring it from counts.
    approvedCohortSize: cohort ? cohort.length : null,
    dispatchedCohortSize: cohort ? eligibleIds.size : null,
    noLongerEligibleCount: noLongerEligible.length,
  };
}

// ─── Username reservation: expired release sweep ────────────────────

export async function releaseExpiredReservations({ dryRun = false, reason = "claim_window_expired" } = {}) {
  const nowIso = new Date().toISOString();
  const { data: expired, error } = await supabase
    .from("username_reservations")
    .select("id, username, claim_deadline_at")
    .eq("status", "reserved")
    .not("claim_deadline_at", "is", null)
    .lt("claim_deadline_at", nowIso);

  if (error) throw error;

  if (!expired || expired.length === 0) {
    return { dryRun, found: 0, released: 0, failed: 0 };
  }

  if (dryRun) {
    return {
      dryRun: true,
      found: expired.length,
      released: 0,
      failed: 0,
      sample: expired.slice(0, 10).map((r) => ({ id: r.id, username: r.username })),
    };
  }

  const stats = { released: 0, failed: 0, found: expired.length };

  for (const row of expired) {
    try {
      const { data: updated, error: updateErr } = await supabase
        .from("username_reservations")
        .update({ status: "released", released_at: nowIso, release_reason: reason })
        .eq("id", row.id)
        .eq("status", "reserved")
        .select("id")
        .maybeSingle();

      if (updateErr) {
        stats.failed += 1;
        continue;
      }
      if (updated) {
        stats.released += 1;
        try {
          await supabase
            .from("username_reservation_requests")
            .update({ status: "released" })
            .eq("reservation_id", row.id);
        } catch (err) {
          logger.warn({ err, id: row.id }, "Failed to sync linked request row");
        }
      }
    } catch (err) {
      stats.failed += 1;
    }
  }

  return { dryRun: false, ...stats };
}

// ─── Username reservation: claim-code reissue ───────────────────────

function safeMetadata(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {};
}

function formatDeadlineInfo(deadlineValue) {
  if (!deadlineValue) return { exists: false };
  const deadline = new Date(deadlineValue);
  if (!Number.isFinite(deadline.getTime())) return { exists: false };
  const remainingMs = deadline.getTime() - Date.now();
  return { exists: true, iso: deadline.toISOString(), utc: deadline.toUTCString(), expired: remainingMs < 0, remainingMs };
}

function buildReissueBodyText(reservation, rawCode, deadlineInfo) {
  const name = reservation.reserved_for_name || "there";
  const deadlineBlock = deadlineInfo?.exists
    ? `Claim deadline: ${deadlineInfo.utc}\n\n`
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
    `Your previous claim code is no longer valid.\n\n— The Rora team\n`
  );
}

export async function reissueReservationClaimCode({
  reservationId,
  reason = "manual_reissue",
  reissuedBy = null,
  dryRun = false,
  noEmail = false,
}) {
  const id = Number.parseInt(reservationId, 10);
  if (!Number.isFinite(id) || id <= 0) {
    const err = new Error("Invalid reservation id");
    err.status = 400;
    throw err;
  }

  const { data: reservation, error } = await supabase
    .from("username_reservations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!reservation) {
    const notFound = new Error("Reservation not found");
    notFound.status = 404;
    notFound.code = "reservation_not_found";
    throw notFound;
  }

  if (reservation.status === "claimed" || reservation.claimed_at) {
    const e = new Error("Reservation already claimed");
    e.status = 400;
    e.code = "reservation_already_claimed";
    throw e;
  }
  if (TERMINAL_RESERVATION_STATUSES.has(reservation.status)) {
    const e = new Error("Reservation not active");
    e.status = 400;
    e.code = "reservation_not_active";
    throw e;
  }
  if (reservation.status !== "reserved") {
    const e = new Error(`Only 'reserved' reservations can be reissued (is ${reservation.status})`);
    e.status = 400;
    e.code = "reservation_not_reserved";
    throw e;
  }
  const deadlineInfo = formatDeadlineInfo(reservation.claim_deadline_at);
  if (deadlineInfo.exists && deadlineInfo.expired) {
    const e = new Error("Reservation outside claim window");
    e.status = 400;
    e.code = "reservation_outside_claim_window";
    throw e;
  }
  if (!noEmail && !openReservationEmail(reservation)) {
    const e = new Error("Reservation has no email; pass noEmail=true to suppress delivery");
    e.status = 400;
    e.code = "missing_reservation_email";
    throw e;
  }

  const issuedCode = await allocateReservationClaimCode();

  if (dryRun) {
    return {
      dryRun: true,
      reservationId: reservation.id,
      username: reservation.username,
      claimCodePrefix: issuedCode.prefix,
      claimCodeLast4: issuedCode.last4,
      email: { attempted: false, sent: false, skipped: true },
    };
  }

  const nowIso = new Date().toISOString();
  const metadata = safeMetadata(reservation.metadata);
  const previousCount = Number.parseInt(String(metadata.reissue_count ?? "0"), 10);
  const reissueCount = Number.isFinite(previousCount) && previousCount >= 0 ? previousCount + 1 : 1;
  const nextMetadata = {
    ...metadata,
    reissue_count: reissueCount,
    last_reissued_at: nowIso,
    last_reissue_reason: reason,
    ...(reissuedBy ? { last_reissued_by: reissuedBy } : {}),
  };

  const { data: updated, error: updateErr } = await supabase
    .from("username_reservations")
    .update({
      claim_code_hash: issuedCode.codeHash,
      claim_code_prefix: issuedCode.prefix,
      claim_code_last4: issuedCode.last4,
      metadata: nextMetadata,
    })
    .eq("id", reservation.id)
    .eq("status", "reserved")
    .select("*")
    .maybeSingle();

  if (updateErr) throw updateErr;
  if (!updated) {
    const e = new Error("Reservation state changed during reissue");
    e.status = 409;
    e.code = "reservation_state_changed";
    throw e;
  }

  const baseResult = {
    dryRun: false,
    reservationId: updated.id,
    username: updated.username,
    claimCodePrefix: issuedCode.prefix,
    claimCodeLast4: issuedCode.last4,
    reissueCount,
    rawCode: noEmail ? issuedCode.rawCode : undefined,
  };

  if (noEmail) {
    return { ...baseResult, email: { attempted: false, sent: false, skipped: true } };
  }

  try {
    await sendTransactionalEmail({
      to: openReservationEmail(updated),
      subject: `Your new Rora claim code for ${updated.username}`,
      text: buildReissueBodyText(updated, issuedCode.rawCode, deadlineInfo),
      purpose: "reservation_claim_code_reissue",
    });
    return { ...baseResult, email: { attempted: true, sent: true, skipped: false } };
  } catch (err) {
    return {
      ...baseResult,
      rawCode: issuedCode.rawCode,
      email: { attempted: true, sent: false, skipped: false, error: err?.message || "send_failed" },
    };
  }
}

// ─── Backer codes: generate / inspect / revoke / stats / cleanup ────

const BACKER_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateRawBackerCode() {
  const segments = [];
  for (let s = 0; s < 3; s += 1) {
    let segment = "";
    for (let i = 0; i < 4; i += 1) {
      const idx = crypto.randomInt(0, BACKER_CODE_ALPHABET.length);
      segment += BACKER_CODE_ALPHABET[idx];
    }
    segments.push(segment);
  }
  return `RORA-${segments.join("-")}`;
}

function normalizeBackerCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[\s\-]/g, "");
}

function hashBackerCode(normalized) {
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export async function generateBackerCodeBatch({
  count,
  tier = "kickstarter_gradient",
  source = "kickstarter_code_v1",
  dryRun = false,
}) {
  const countNum = Number.parseInt(count, 10);
  if (!Number.isFinite(countNum) || countNum < 1 || countNum > BACKER_BADGE_HARD_CAP) {
    const err = new Error(`count must be between 1 and ${BACKER_BADGE_HARD_CAP}`);
    err.status = 400;
    err.code = "invalid_count";
    throw err;
  }

  await assertBackerCodeGenerationAllowed(countNum);

  const codes = [];
  const seen = new Set();
  while (codes.length < countNum) {
    const raw = generateRawBackerCode();
    const normalized = normalizeBackerCode(raw);
    const hash = hashBackerCode(normalized);
    if (seen.has(hash)) continue;
    seen.add(hash);
    codes.push({
      raw,
      hash,
      prefix: normalized.slice(0, 4),
      last4: normalized.slice(-4),
    });
  }

  if (dryRun) {
    return {
      dryRun: true,
      generated: codes.length,
      tier,
      source,
      sample: codes.slice(0, 3).map((c) => ({ prefix: c.prefix, last4: c.last4 })),
    };
  }

  const rows = codes.map((c) => ({
    code_hash: c.hash,
    code_prefix: c.prefix,
    code_last4: c.last4,
    badge_tier: tier,
    grant_source: source,
    status: "active",
  }));

  // Single insert — avoids the "half inserted, half lost forever" window that
  // a chunked loop creates. The DB also enforces the lifetime hard cap so this
  // remains safe under concurrent admin operations.
  const { error: insertError } = await supabase.from("backer_claim_codes").insert(rows);
  if (insertError) throw normalizeBackerCodeCapError(insertError, { requestedCount: countNum });
  const inserted = rows.length;

  // Raw codes are returned ONE TIME for fulfillment. The caller must deliver
  // them and should NOT persist them anywhere else.
  return {
    dryRun: false,
    inserted,
    tier,
    source,
    codes: codes.map((c) => ({ code: c.raw, prefix: c.prefix, last4: c.last4 })),
  };
}

export async function getBackerCodeStats() {
  const statuses = ["active", "reserved", "redeemed", "revoked", "expired"];
  const counts = {};
  for (const status of statuses) {
    const { count, error } = await supabase
      .from("backer_claim_codes")
      .select("id", { count: "exact", head: true })
      .eq("status", status);
    if (error) throw error;
    counts[status] = count || 0;
  }
  const snapshot = await getBackerCapacitySnapshot();
  return {
    ...counts,
    hard_cap: snapshot.hardCap,
    issued_total: snapshot.issuedTotal,
    codes_remaining: snapshot.codesRemaining,
    granted_total: snapshot.grantedTotal,
    badge_slots_remaining: snapshot.badgeSlotsRemaining,
  };
}

const BACKER_CODE_SELECT =
  "id, code_prefix, code_last4, badge_tier, grant_source, status, claimed_by_user_id, claimed_at, reserved_at, reservation_expires_at, revoked_at, revoke_reason, created_at, updated_at";

export async function inspectBackerCode({ rawCode = null, codeId = null } = {}) {
  if (rawCode) {
    const normalized = normalizeBackerCode(rawCode);
    const hash = hashBackerCode(normalized);
    const { data, error } = await supabase
      .from("backer_claim_codes")
      .select(BACKER_CODE_SELECT)
      .eq("code_hash", hash)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }
  const id = Number.parseInt(codeId, 10);
  if (!Number.isFinite(id) || id <= 0) {
    const err = new Error("Provide rawCode or codeId");
    err.status = 400;
    throw err;
  }
  const { data, error } = await supabase
    .from("backer_claim_codes")
    .select(BACKER_CODE_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function revokeBackerCode({ codeId, reason = null }) {
  const id = Number.parseInt(codeId, 10);
  if (!Number.isFinite(id) || id <= 0) {
    const err = new Error("Invalid code id");
    err.status = 400;
    throw err;
  }
  const { data, error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "revoked",
      revoked_at: new Date().toISOString(),
      revoke_reason: reason || null,
    })
    .eq("id", id)
    .select(BACKER_CODE_SELECT)
    .single();
  if (error) throw error;
  return data;
}

export async function cleanupExpiredBackerReservations() {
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
  return { cleaned: (data || []).length };
}

// ─── Manual backer badge grant ──────────────────────────────────────

export async function grantBackerBadgeManually({ identifier, dryRun = false }) {
  if (!identifier) {
    const err = new Error("identifier required");
    err.status = 400;
    throw err;
  }
  const user = await findUserByIdentifier(identifier);
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }

  const defaults = buildKickstarterBackerBadgeGrantValues(new Date().toISOString());
  const grantValues = {
    is_backer: true,
    backer_badge_tier: user.backer_badge_tier || defaults.backer_badge_tier || KICKSTARTER_BACKER_BADGE_TIER,
    backer_badge_granted_at: user.backer_badge_granted_at || defaults.backer_badge_granted_at,
    backer_badge_source: user.backer_badge_source || defaults.backer_badge_source || KICKSTARTER_BACKER_BADGE_SOURCE,
  };

  if (dryRun) {
    return {
      dryRun: true,
      userId: user.id,
      username: user.username,
      email: resolveEmail({ row: user }),
      alreadyBacker: user.is_backer === true,
      grantValues,
    };
  }

  const updated = await grantBackerBadgeRow(user.id, grantValues);
  return {
    dryRun: false,
    userId: updated.id,
    username: updated.username,
    isBacker: updated.is_backer === true,
    backerBadgeTier: updated.backer_badge_tier,
  };
}

// ─── Mail / test-send ───────────────────────────────────────────────

export async function sendTestEmail({ to, subject = "Rora portal test email" }) {
  const trimmed = String(to || "").trim();
  if (!trimmed || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
    const err = new Error("Invalid recipient email");
    err.status = 400;
    throw err;
  }
  const body =
    "This is a test email sent from the Rora privileged portal.\n" +
    "If you received this in your inbox, transactional delivery is working.";

  await sendTransactionalEmail({
    to: trimmed,
    subject,
    text: body,
    purpose: "portal_test_send",
  });

  return { ok: true };
}

// ─── Platform readiness snapshot ────────────────────────────────────

export async function getPlatformReadinessSnapshot() {
  const sinceHourIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const sinceDayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    reservationCountsObservation,
    backerCountsObservation,
    reopenPendingObservation,
    confirmPendingObservation,
    hasSystemSettings,
    redisHealth,
    supabaseHealth,
    activeSessionsObservation,
    activeSessionsByTierObservation,
    permissionDeniedHourObservation,
    loginFailedDayObservation,
    loginSuccessDayObservation,
    pendingReportsObservation,
    pendingAppealsObservation,
    pendingBugsObservation,
    heartbeatObservation,
    probeObservation,
  ] = await Promise.all([
    observeCountByStatus("username_reservations"),
    observeCall("backer_claim_codes", () => getBackerCodeStats()),
    observeCountRows("username_reservations", (q) =>
      q.eq("status", "reserved").is("opening_invite_sent_at", null),
    ),
    observeCountRows("username_reservations", (q) =>
      q.eq("status", "reserved").is("confirmation_sent_at", null),
    ),
    observeTable("system_settings"),
    getRateLimitHealth().catch(() => ({ backend: "memory", configured: false, ready: false, latencyMs: null })),
    supabasePing(),
    observeCountRows("privileged_sessions", (q) =>
      q.is("invalidated_at", null).gt("expires_at", new Date().toISOString()),
    ),
    observeSessionsCountByTier(),
    observeCountRows("privilege_audit_log", (q) =>
      q.eq("action_type", "permission_denied").gte("created_at", sinceHourIso),
    ),
    observeCountRows("privilege_audit_log", (q) =>
      q.eq("action_type", "login_failed").gte("created_at", sinceDayIso),
    ),
    observeCountRows("privilege_audit_log", (q) =>
      q.eq("action_type", "login").gte("created_at", sinceDayIso),
    ),
    observeCountRows("content_reports", (q) => q.in("status", ["open", "under_review"])),
    observeCountRows("appeal_submissions", (q) => q.in("status", ["open", "under_review", "escalated"])),
    observeCountRows("bug_reports", (q) => q.eq("status", "open")),
    observeLatestHeartbeat(),
    observeLatestProbes(),
  ]);

  const [intentsTable, runsTable, caseNotesTable, stepUpColumns] = await Promise.all([
    observeTable("privileged_execution_intents"),
    observeTable("privileged_ops_runs"),
    observeTable("user_case_notes"),
    observeTableColumns("privileged_sessions", ["step_up_token_hash", "step_up_expires_at"]),
  ]);

  const protections = summarizeProtectionState({
    redisHealth,
    supabaseHealth,
    intentsTable: intentsTable.value === true,
    runsTable: runsTable.value === true,
    stepUpColumns: stepUpColumns.value === true,
    sessionStore: getSessionStoreState(),
    ipAllowlistCapability: getIpAllowlistCapability(),
  });

  return {
    generatedAt: new Date().toISOString(),
    system_settings: hasSystemSettings.value,
    reservations: reservationCountsObservation.value,
    reservationReadiness: {
      confirmationsPending: confirmPendingObservation.value,
      reopenPending: reopenPendingObservation.value,
    },
    backerCodes: backerCountsObservation.value,
    mail: {
      hasResendKey: Boolean(process.env.RESEND_API_KEY),
      hasFromAddress: Boolean(String(process.env.EMAIL_FROM_ADDRESS || "").trim()),
    },
    dependencies: {
      redis: redisHealth,
      supabase: supabaseHealth,
    },
    runtime: {
      sessionStore: getSessionStoreState(),
      ipAllowlistCapability: getIpAllowlistCapability(),
    },
    sessions: {
      active: activeSessionsObservation.value,
      byTier: activeSessionsByTierObservation.value,
    },
    auth: {
      permissionDeniedLastHour: permissionDeniedHourObservation.value,
      loginFailedLast24h: loginFailedDayObservation.value,
      loginSuccessLast24h: loginSuccessDayObservation.value,
    },
    workQueues: {
      reportsOpen: pendingReportsObservation.value,
      appealsOpen: pendingAppealsObservation.value,
      bugReportsOpen: pendingBugsObservation.value,
    },
    schema: {
      privilegedExecutionIntents: intentsTable.value,
      privilegedOpsRuns: runsTable.value,
      userCaseNotes: caseNotesTable.value,
      privilegedSessionStepUpColumns: stepUpColumns.value,
    },
    observations: {
      systemSettings: hasSystemSettings,
      reservations: reservationCountsObservation,
      confirmationEmailsPending: confirmPendingObservation,
      reopenInvitesPending: reopenPendingObservation,
      backerCodes: backerCountsObservation,
      activeSessions: activeSessionsObservation,
      sessionsByTier: activeSessionsByTierObservation,
      permissionDeniedLastHour: permissionDeniedHourObservation,
      loginFailedLast24h: loginFailedDayObservation,
      loginSuccessLast24h: loginSuccessDayObservation,
      reportsOpen: pendingReportsObservation,
      appealsOpen: pendingAppealsObservation,
      bugReportsOpen: pendingBugsObservation,
      privilegedExecutionIntents: intentsTable,
      privilegedOpsRuns: runsTable,
      userCaseNotes: caseNotesTable,
      privilegedSessionStepUpColumns: stepUpColumns,
    },
    liveSignals: {
      deployment: getDeployedVersion(),
      heartbeat: heartbeatObservation,
      probes: probeObservation,
      workers: {
        status: Object.keys(getWorkerObservability()).length ? "available" : "never_observed",
        source: "current_process_memory",
        value: getWorkerObservability(),
        reason: Object.keys(getWorkerObservability()).length ? null : "No worker run has been observed in this process.",
      },
      sessionStore: {
        status: "configured_not_probed",
        source: "runtime_configuration",
        value: getSessionStoreState(),
        reason: "Readiness can see configuration but does not perform an active session-store round trip.",
      },
    },
    protections,
  };
}

// ─── Protection mode synthesis ───────────────────────────────────────
//
// Readiness must tell the truth about degraded protections, not just dependency
// presence. This helper rolls the known protection inputs up into one of three
// operator-facing modes and names every reason a protection is less than
// intended. An operator looking at the portal should be able to answer "is the
// cluster running in full intended protection, degraded, or unsafe?" from this
// block alone without cross-referencing a dozen fields.

export function summarizeProtectionState({
  redisHealth,
  supabaseHealth,
  intentsTable,
  runsTable,
  stepUpColumns = true,
  sessionStore = { backend: "unknown", shared: false },
  ipAllowlistCapability = null,
}) {
  const degradedReasons = [];

  // Throttling — Redis-backed is the intended mode in any multi-instance deploy.
  // Memory fallback means per-process counters, which silently weakens the
  // brute-force ceiling behind a load balancer.
  let throttling;
  if (redisHealth?.backend === "redis" && redisHealth?.ready) {
    throttling = "shared_redis";
  } else if (redisHealth?.backend === "memory_fallback" || (redisHealth?.configured && !redisHealth?.ready)) {
    throttling = "degraded_memory_fallback";
    degradedReasons.push("rate_limit_memory_fallback");
  } else {
    throttling = "memory_only";
    if (!redisHealth?.configured) degradedReasons.push("redis_unconfigured");
  }

  // Step-up storage — DB-backed on privileged_sessions is the intended mode.
  // We can only confirm the Supabase reachability here; the column presence is
  // enforced by migration 055.
  let stepUpStore = "unknown";
  if (supabaseHealth?.ready && stepUpColumns) {
    stepUpStore = "shared_db";
  } else if (supabaseHealth?.ready && !stepUpColumns) {
    stepUpStore = "missing_columns";
    degradedReasons.push("step_up_columns_missing");
  } else {
    degradedReasons.push("supabase_unreachable");
  }

  const sessionStoreState = sessionStore?.shared ? "shared" : "memory_or_unknown";
  if (!sessionStore?.shared) degradedReasons.push("session_store_not_confirmed_shared");

  // Execution intents and ops ledger are the shared-state foundation for
  // action-bound authorization and durable run history. Missing tables means
  // the code will throw on any high-blast execute path.
  const executionIntents = intentsTable ? "shared_db" : "missing";
  if (!intentsTable) degradedReasons.push("execution_intents_table_missing");
  const opsLedger = runsTable ? "shared_db" : "missing";
  if (!runsTable) degradedReasons.push("ops_runs_table_missing");
  const ipAllowlistParsing = ipAllowlistCapability?.ipv6 ? "full" : "limited_ipv4";
  if (!ipAllowlistCapability?.ipv6) degradedReasons.push("ip_allowlist_ipv6_unsupported");

  // Overall protection mode:
  //   - "full" — everything in shared state, no degraded inputs
  //   - "degraded" — running but with one or more weaker guarantees
  //   - "unsafe" — a load-bearing dependency (Supabase or intents/ledger
  //     tables) is missing, so the action-bound authorization contract cannot
  //     be enforced reliably
  let mode;
  if (!supabaseHealth?.ready || !stepUpColumns || !intentsTable || !runsTable) {
    mode = "unsafe";
  } else if (degradedReasons.length === 0) {
    mode = "full";
  } else {
    mode = "degraded";
  }

  return {
    mode,
    throttling,
    stepUpStore,
    sessionStore: sessionStoreState,
    executionIntents,
    opsLedger,
    ipAllowlistParsing,
    degradedReasons,
  };
}

function getSessionStoreState() {
  if (process.env.DATABASE_URL) {
    return {
      backend: "postgres",
      shared: false,
      configured: true,
      configuredShared: true,
      verification: "configuration_only",
    };
  }
  return { backend: "memory", shared: false, configured: false, configuredShared: false, verification: "configuration_only" };
}

async function supabasePing() {
  const started = Date.now();
  try {
    const { error } = await supabase.from("privileged_accounts").select("id", { count: "exact", head: true }).limit(1);
    if (error) throw error;
    return { ready: true, latencyMs: Date.now() - started };
  } catch (err) {
    return { ready: false, latencyMs: null, error: err?.message || "ping failed" };
  }
}

function availableObservation(value, source) {
  return { status: "available", value, source, reason: null };
}

function unavailableObservation(source, error) {
  return {
    status: "unavailable",
    value: null,
    source,
    reason: error?.message || String(error || "Observation failed."),
  };
}

async function observeCall(source, reader) {
  try {
    return availableObservation(await reader(), source);
  } catch (error) {
    return unavailableObservation(source, error);
  }
}

async function observeSessionsCountByTier() {
  const source = "privileged_sessions.tier_at_creation";
  try {
    const tiers = ["mod", "admin", "root"];
    const result = {};
    for (const tier of tiers) {
      const { count, error } = await supabase
        .from("privileged_sessions")
        .select("id", { count: "exact", head: true })
        .is("invalidated_at", null)
        .gt("expires_at", new Date().toISOString())
        .eq("tier_at_creation", tier);
      if (error) throw error;
      result[tier] = count ?? 0;
    }
    return availableObservation(result, source);
  } catch (error) {
    return unavailableObservation(source, error);
  }
}

async function observeCountByStatus(table) {
  try {
    const statuses = ["reserved", "claimed", "released", "expired", "cancelled"];
    const counts = {};
    for (const status of statuses) {
      const { count, error } = await supabase
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("status", status);
      if (error) throw error;
      counts[status] = count ?? 0;
    }
    return availableObservation(counts, table);
  } catch (error) {
    return unavailableObservation(table, error);
  }
}

export async function observeCountRows(table, builder, { db = supabase } = {}) {
  try {
    let query = db.from(table).select("id", { count: "exact", head: true });
    query = builder(query);
    const { count, error } = await query;
    if (error) throw error;
    return availableObservation(count ?? 0, table);
  } catch (error) {
    return unavailableObservation(table, error);
  }
}

async function observeTable(table) {
  try {
    const { error } = await supabase.from(table).select("*", { count: "exact", head: true }).limit(1);
    if (!error) return availableObservation(true, table);
    if (["42P01", "PGRST205"].includes(error.code)) {
      return availableObservation(false, table);
    }
    throw error;
  } catch (error) {
    return unavailableObservation(table, error);
  }
}

async function observeTableColumns(table, columns) {
  try {
    const { error } = await supabase
      .from(table)
      .select(columns.join(","), { count: "exact", head: true })
      .limit(1);
    if (!error) return availableObservation(true, `${table}.${columns.join(",")}`);
    if (["42703", "PGRST204"].includes(error.code)) {
      return availableObservation(false, `${table}.${columns.join(",")}`);
    }
    throw error;
  } catch (error) {
    return unavailableObservation(`${table}.${columns.join(",")}`, error);
  }
}

export async function observeLatestHeartbeat({ model = platformHeartbeatModel, now = new Date() } = {}) {
  const at = now instanceof Date ? now : new Date(now);
  const cadenceSeconds = Number(model.cadenceSeconds) || 300;
  const from = new Date(at.getTime() - cadenceSeconds * 4 * 1000);
  try {
    const read = await model.readCoverageWindow({ from, to: at, limit: 100 });
    if (!read?.ok) return unavailableObservation("platform_heartbeats", new Error(read?.code || "Heartbeat read failed."));
    const newest = Array.isArray(read.slots) && read.slots.length ? read.slots[0] : null;
    if (!newest) {
      return { status: "never_observed", value: null, source: "platform_heartbeats", reason: "No retained heartbeat tick was found." };
    }
    const ageSeconds = Math.max(0, Math.round((at.getTime() - new Date(newest).getTime()) / 1000));
    const stale = ageSeconds > cadenceSeconds * 3;
    return {
      status: stale ? "stale" : "available",
      value: { latestTickAt: newest, ageSeconds, cadenceSeconds, writersInWindow: read.writersInWindow },
      source: "platform_heartbeats",
      reason: stale ? "The newest heartbeat is older than three expected cadence intervals." : null,
    };
  } catch (error) {
    return unavailableObservation("platform_heartbeats", error);
  }
}

export async function observeLatestProbes({ model = platformProbeModel, now = new Date() } = {}) {
  const at = now instanceof Date ? now : new Date(now);
  try {
    const read = await model.readLatestObservations();
    if (!read?.ok) return unavailableObservation("platform_probe_observations", new Error(read?.code || "Probe read failed."));
    const rows = [...(read.observations instanceof Map ? read.observations.values() : [])];
    if (!rows.length) {
      return { status: "never_observed", value: [], source: "platform_probe_observations", reason: "No scheduled probe observation was found." };
    }
    const observations = rows.map((row) => {
      const cadenceSeconds = Number(row.cadence_seconds) || Number(model.cadenceSeconds) || 300;
      const observedAt = row.observed_at || row.tick_at;
      const ageSeconds = Math.max(0, Math.round((at.getTime() - new Date(observedAt).getTime()) / 1000));
      return {
        probeKey: row.probe_key,
        outcome: row.outcome,
        reason: row.reason || null,
        latencyMs: row.latency_ms ?? null,
        observedAt,
        ageSeconds,
        cadenceSeconds,
        freshness: ageSeconds <= cadenceSeconds * 3 ? "fresh" : "stale",
      };
    });
    const stale = observations.some((row) => row.freshness === "stale");
    return {
      status: stale ? "stale" : "available",
      value: observations,
      source: "platform_probe_observations",
      reason: stale ? "At least one scheduled probe is older than three expected cadence intervals." : null,
    };
  } catch (error) {
    return unavailableObservation("platform_probe_observations", error);
  }
}
