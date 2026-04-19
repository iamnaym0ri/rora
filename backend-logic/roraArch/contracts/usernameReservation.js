/**
 * Username Reservation Contract
 *
 * Owns claim-code hashing, username normalization, parsing of the
 * `username/CLAIMCODE` public-signup input, availability checks against both
 * active reservations and real accounts, and the claim-attempt lookup.
 *
 * Pairs with `username_reservations` + `username_reservation_requests` tables
 * from migration 051. Raw claim codes are NEVER stored — only sha256 hashes.
 * Reservation rows may exist before a claim code has been issued; the reopen
 * invite flow generates the real code later and stores only its hash.
 *
 * The full claim lifecycle is orchestrated by service code and the operator
 * scripts under backend-logic/scripts/. This module stays side-effect-free
 * aside from DB reads/writes it owns.
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { validateUsername } from "./usernamePolicy.js";
import { findUserByUsername } from "../models/identityModel.js";
import { resolveSignupMode } from "./systemSettings.js";

// ─── Signup mode resolver ───────────────────────────────────────────
//
// DB-backed `system_settings.signup_mode` takes precedence over the
// RORA_SIGNUP_MODE env, which remains as a redeploy-free fallback for
// emergencies. The env was previously the only control surface; the admin
// portal now drives the normal operator path.

export const SIGNUP_MODE_WAITLIST_ONLY = "waitlist_only";
export const SIGNUP_MODE_PUBLIC = "public";

export async function getSignupMode() {
  return resolveSignupMode();
}

export async function isWaitlistOnly() {
  return (await resolveSignupMode()) === SIGNUP_MODE_WAITLIST_ONLY;
}

// ─── Claim-code normalization & hashing ─────────────────────────────
//
// Kept compatible with generateBackerCodes.js-style codes (RORA-XXXX-XXXX-XXXX)
// and any other future format: trim + uppercase + strip whitespace/hyphens.

const HEX_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeClaimCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s\-]/g, "");
}

export function hashClaimCode(normalizedCode) {
  return crypto.createHash("sha256").update(normalizedCode).digest("hex");
}

export function extractClaimCodeIdentifiers(normalizedCode) {
  return {
    prefix: normalizedCode.slice(0, 4) || null,
    last4: normalizedCode.slice(-4) || null,
  };
}

export function generateClaimCode() {
  const segments = [];
  for (let s = 0; s < 3; s += 1) {
    let segment = "";
    for (let i = 0; i < 4; i += 1) {
      const idx = crypto.randomInt(0, HEX_ALPHABET.length);
      segment += HEX_ALPHABET[idx];
    }
    segments.push(segment);
  }
  return `RSRV-${segments.join("-")}`;
}

/**
 * Allocate a fresh claim code for a username reservation.
 *
 * The raw code is returned to the caller so it can be delivered exactly once
 * (for example by the reopen-invite script). Only the hash/prefix/last4 should
 * ever be persisted.
 */
export async function allocateReservationClaimCode() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rawCode = generateClaimCode();
    const normalizedCode = normalizeClaimCode(rawCode);
    const codeHash = hashClaimCode(normalizedCode);

    const { data: existing, error } = await supabase
      .from("username_reservations")
      .select("id")
      .eq("claim_code_hash", codeHash)
      .maybeSingle();

    if (error) {
      logger.error(
        { err: error, context: "usernameReservation.allocateReservationClaimCode" },
        "Failed to check claim code uniqueness",
      );
      throw error;
    }

    if (!existing) {
      const { prefix, last4 } = extractClaimCodeIdentifiers(normalizedCode);
      return {
        rawCode,
        normalizedCode,
        codeHash,
        prefix,
        last4,
      };
    }
  }

  throw new Error("Failed to allocate a unique claim code after 5 attempts");
}

// ─── Username normalization ─────────────────────────────────────────
//
// Real username uniqueness in the `rora` table is enforced case-insensitively
// via `rora_username_lower_uniq`. Match that here so reservation collisions
// match the real-account collision rules exactly.

export function normalizeUsernameKey(username) {
  return String(username || "").trim().toLowerCase();
}

// ─── Signup input parsing ───────────────────────────────────────────
//
// Users with a reservation claim by submitting `theirusername/CLAIMCODE` in
// the username field. We parse on the LAST slash so a username that happens
// to contain a slash (it can't per policy, but belt-and-suspenders) doesn't
// misassign the code portion.

export function parseSignupUsernameInput(rawInput) {
  const raw = String(rawInput ?? "").trim();
  if (!raw) {
    return { username: "", claimCode: "", hasClaim: false };
  }

  const slashIdx = raw.lastIndexOf("/");
  if (slashIdx <= 0 || slashIdx >= raw.length - 1) {
    return { username: raw, claimCode: "", hasClaim: false };
  }

  const usernamePart = raw.slice(0, slashIdx).trim();
  const codePart = raw.slice(slashIdx + 1).trim();

  if (!usernamePart || !codePart) {
    return { username: raw, claimCode: "", hasClaim: false };
  }

  return {
    username: usernamePart,
    claimCode: codePart,
    hasClaim: true,
  };
}

// ─── Availability checks ────────────────────────────────────────────

export const RESERVATION_ERROR = {
  INVALID_CLAIM: "invalid_username_claim",
  UNAVAILABLE: "username_unavailable",
  CLAIM_EXPIRED: "username_claim_expired",
  LOOKUP_FAILED: "username_reservation_unavailable",
};

/**
 * Check whether a desired username collides with an ACTIVE reservation
 * (status = 'reserved' or 'claimed'). Released/expired/cancelled rows
 * do not block reuse.
 *
 * @param {string} username - raw username (will be normalized for lookup)
 * @returns {Promise<{ ok: boolean, reserved: boolean, row?: object, code?: string }>}
 */
export async function isUsernameActivelyReserved(username) {
  const normalized = normalizeUsernameKey(username);
  if (!normalized) return { ok: true, reserved: false };

  const { data, error } = await supabase
    .from("username_reservations")
    .select("id, username, username_normalized, status, claim_deadline_at")
    .eq("username_normalized", normalized)
    .in("status", ["reserved", "claimed"])
    .maybeSingle();

  if (error) {
    logger.error(
      { err: error, context: "usernameReservation.isUsernameActivelyReserved" },
      "Failed to check reservation collision",
    );
    return { ok: false, reserved: false, code: RESERVATION_ERROR.LOOKUP_FAILED };
  }

  return { ok: true, reserved: Boolean(data), row: data || null };
}

/**
 * Availability check used by the import/processing scripts. Returns true only
 * if the username is NOT a real account and NOT actively reserved. Uses the
 * same validation and lowercase-uniqueness the public signup path enforces.
 */
export async function isUsernameAvailableForReservation(username) {
  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return { available: false, reason: "invalid_format", detail: usernameCheck.message };
  }

  try {
    const existingUser = await findUserByUsername(username);
    if (existingUser) {
      return { available: false, reason: "taken_by_user" };
    }
  } catch (err) {
    logger.error(
      { err, context: "usernameReservation.isUsernameAvailableForReservation.user" },
      "Failed to check real-username collision",
    );
    return { available: false, reason: "lookup_failed" };
  }

  const reservationCheck = await isUsernameActivelyReserved(username);
  if (!reservationCheck.ok) {
    return { available: false, reason: "lookup_failed" };
  }
  if (reservationCheck.reserved) {
    return { available: false, reason: "actively_reserved" };
  }

  return { available: true };
}

// ─── Reservation claim lookup (public signup path) ──────────────────

/**
 * Validate a `username/CLAIMCODE` attempt against the reservations table.
 * Used by the public signup flow when RORA_SIGNUP_MODE=public.
 *
 * Does NOT mutate state. Returns the candidate row so callers can mark it
 * claimed atomically after user creation succeeds.
 */
export async function validateReservationClaim({ username, claimCode }) {
  const normalizedUser = normalizeUsernameKey(username);
  const normalizedCode = normalizeClaimCode(claimCode);

  if (!normalizedUser || !normalizedCode) {
    return {
      ok: false,
      code: RESERVATION_ERROR.INVALID_CLAIM,
      message: "That username or claim code is not valid.",
    };
  }

  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return {
      ok: false,
      code: RESERVATION_ERROR.INVALID_CLAIM,
      message: "That username is not valid.",
    };
  }

  const codeHash = hashClaimCode(normalizedCode);

  const { data, error } = await supabase
    .from("username_reservations")
    .select("*")
    .eq("claim_code_hash", codeHash)
    .maybeSingle();

  if (error) {
    logger.error(
      { err: error, context: "usernameReservation.validateReservationClaim" },
      "Failed to look up reservation",
    );
    return {
      ok: false,
      code: RESERVATION_ERROR.LOOKUP_FAILED,
      message: "Username reservations are temporarily unavailable. Please try again.",
    };
  }

  if (!data) {
    return {
      ok: false,
      code: RESERVATION_ERROR.INVALID_CLAIM,
      message: "That username or claim code is not valid.",
    };
  }

  if (data.status !== "reserved") {
    return {
      ok: false,
      code: RESERVATION_ERROR.INVALID_CLAIM,
      message: "That reservation is no longer available.",
    };
  }

  if (data.username_normalized !== normalizedUser) {
    return {
      ok: false,
      code: RESERVATION_ERROR.INVALID_CLAIM,
      message: "That username does not match this claim code.",
    };
  }

  if (data.claim_deadline_at) {
    const deadline = new Date(data.claim_deadline_at);
    if (Number.isFinite(deadline.getTime()) && deadline.getTime() < Date.now()) {
      return {
        ok: false,
        code: RESERVATION_ERROR.CLAIM_EXPIRED,
        message: "This reservation has expired and is no longer claimable.",
      };
    }
  }

  return {
    ok: true,
    reservation: data,
    canonicalUsername: data.username,
  };
}

/**
 * Mark a reservation as claimed after successful account creation.
 * Atomic: will only transition from `reserved` -> `claimed`.
 */
export async function markReservationClaimed(reservationId, userId) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("username_reservations")
    .update({
      status: "claimed",
      claimed_by_user_id: userId,
      claimed_at: now,
    })
    .eq("id", reservationId)
    .eq("status", "reserved")
    .select()
    .maybeSingle();

  if (error) {
    logger.error(
      { err: error, reservationId, context: "usernameReservation.markReservationClaimed" },
      "Failed to mark reservation as claimed",
    );
    return { ok: false };
  }

  if (!data) {
    return { ok: false, raced: true };
  }

  // Roll the linked request row forward if present. Non-fatal if it fails;
  // the reservation row is the source of truth.
  try {
    await supabase
      .from("username_reservation_requests")
      .update({ status: "claimed" })
      .eq("reservation_id", reservationId);
  } catch (err) {
    logger.warn(
      { err, reservationId, context: "usernameReservation.markReservationClaimed.requestUpdate" },
      "Failed to update linked request row — reservation already marked claimed",
    );
  }

  return { ok: true, reservation: data };
}
