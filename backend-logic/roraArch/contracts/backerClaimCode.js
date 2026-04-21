/**
 * Backer Claim Code Contract
 *
 * Handles unique one-time claim code validation, hashing, reservation,
 * and redemption for the backer badge system.
 *
 * This module replaces the shared KICKSTARTER_BACKER_KEY validation path
 * with per-backer unique codes. It works alongside backerBadge.js which
 * continues to own entitlement normalization and display derivation.
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { buildKickstarterBackerBadgeGrantValues } from "./backerBadge.js";
import { logger } from "../../shared/logger.js";
import { resolveBackerClaimMode } from "./systemSettings.js";
import { grantBackerBadge as grantBackerBadgeRow } from "../models/authOnboardingModel.js";
import { isBackerBadgeCapError } from "./backerBadgeCap.js";

export const CLAIM_CODE_SOURCE = "kickstarter_code_v1";
const RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 minutes

// ─── Code normalization and hashing ─────────────────────────────────

/**
 * Normalize a raw claim code for consistent lookup.
 * Trims, uppercases, strips spaces/hyphens.
 */
export function normalizeClaimCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s\-]/g, "");
}

/**
 * Hash a normalized claim code for storage/lookup.
 * Uses SHA-256 — the raw code is never stored.
 */
export function hashClaimCode(normalizedCode) {
  return crypto.createHash("sha256").update(normalizedCode).digest("hex");
}

/**
 * Extract display-safe identifiers from a raw code.
 */
export function extractCodeIdentifiers(normalizedCode) {
  return {
    prefix: normalizedCode.slice(0, 4) || null,
    last4: normalizedCode.slice(-4) || null,
  };
}

// ─── Grant value builder ────────────────────────────────────────────

/**
 * Build grant values for a claim-code redemption.
 * Uses the same entitlement fields as the shared-key path
 * but with a distinct source identifier.
 */
export function buildClaimCodeGrantValues(claimRow = {}) {
  const base = buildKickstarterBackerBadgeGrantValues();
  return {
    ...base,
    backer_badge_tier: claimRow.badge_tier || base.backer_badge_tier,
    backer_badge_source: claimRow.grant_source || CLAIM_CODE_SOURCE,
  };
}

// ─── Claim code validation ──────────────────────────────────────────

/**
 * Error codes for claim code operations.
 */
export const CLAIM_ERROR = {
  INVALID: "invalid_claim_code",
  ALREADY_REDEEMED: "claim_code_already_redeemed",
  REVOKED: "claim_code_revoked",
  EXPIRED: "claim_code_expired",
  UNAVAILABLE: "claim_code_unavailable",
  ALREADY_BACKER: "already_backer",
  BADGE_CAP_REACHED: "backer_badge_cap_reached",
  RESERVATION_INVALID: "reservation_invalid",
  RESERVATION_EXPIRED: "reservation_expired",
};

/**
 * Look up a claim code by its hash and return validation result.
 *
 * @param {string} rawCode - The raw claim code submitted by user
 * @returns {{ ok: boolean, provided: boolean, code?: string, message?: string, claimRow?: object, grantValues?: object }}
 */
export async function validateClaimCode(rawCode) {
  const normalized = normalizeClaimCode(rawCode);
  if (!normalized) {
    return { ok: true, provided: false, grantValues: null };
  }

  const codeHash = hashClaimCode(normalized);

  const { data: row, error } = await supabase
    .from("backer_claim_codes")
    .select("*")
    .eq("code_hash", codeHash)
    .maybeSingle();

  if (error) {
    logger.error({ err: error, context: "backerClaimCode.validateClaimCode" }, "Failed to look up claim code");
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Backer code validation is temporarily unavailable. Try again later.",
    };
  }

  if (!row) {
    return {
      ok: false,
      code: CLAIM_ERROR.INVALID,
      message: "That backer code is not valid. Double-check it or leave the field blank to continue without the badge.",
    };
  }

  if (row.status === "redeemed") {
    return {
      ok: false,
      code: CLAIM_ERROR.ALREADY_REDEEMED,
      message: "This backer code has already been used.",
    };
  }

  if (row.status === "revoked") {
    return {
      ok: false,
      code: CLAIM_ERROR.REVOKED,
      message: "This backer code has been revoked.",
    };
  }

  if (row.status === "expired") {
    return {
      ok: false,
      code: CLAIM_ERROR.EXPIRED,
      message: "This backer code has expired.",
    };
  }

  // reserved codes: allow if reservation is expired (treat as available)
  if (row.status === "reserved") {
    const expiresAt = row.reservation_expires_at ? new Date(row.reservation_expires_at) : null;
    if (expiresAt && expiresAt > new Date()) {
      return {
        ok: false,
        code: CLAIM_ERROR.ALREADY_REDEEMED,
        message: "This backer code is currently being claimed by another signup.",
      };
    }
    // Reservation expired — treat as available, will be claimed below
  }

  return {
    ok: true,
    provided: true,
    claimRow: row,
    grantValues: buildClaimCodeGrantValues(row),
  };
}

// ─── Reservation (for signup flows) ─────────────────────────────────

/**
 * Reserve a claim code for a pending signup.
 * Atomically marks the code as reserved with a signup token.
 *
 * @param {string} rawCode
 * @param {string} signupToken
 * @returns {{ ok: boolean, code?: string, message?: string, claimRow?: object, grantValues?: object }}
 */
export async function reserveClaimCode(rawCode, signupToken) {
  const validation = await validateClaimCode(rawCode);
  if (!validation.ok || !validation.provided) return validation;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESERVATION_TTL_MS);

  const { data, error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "reserved",
      reserved_for_signup_token: signupToken,
      reserved_at: now.toISOString(),
      reservation_expires_at: expiresAt.toISOString(),
    })
    .eq("id", validation.claimRow.id)
    .in("status", ["active", "reserved"]) // allow re-reserving expired reservations
    .select()
    .single();

  if (error) {
    logger.error({ err: error, context: "backerClaimCode.reserveClaimCode" }, "Failed to reserve claim code");
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Failed to reserve the backer code. Try again.",
    };
  }

  return {
    ok: true,
    provided: true,
    claimRow: data,
    grantValues: buildClaimCodeGrantValues(data),
  };
}

/**
 * Finalize a reservation after successful user creation.
 * Marks the code as redeemed and records the claiming user.
 *
 * @param {string} signupToken
 * @param {number} userId
 */
export async function finalizeReservation(signupToken, userId) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "redeemed",
      claimed_by_user_id: userId,
      claimed_at: now,
      reserved_for_signup_token: null,
      reserved_at: null,
      reservation_expires_at: null,
    })
    .eq("reserved_for_signup_token", signupToken)
    .eq("status", "reserved")
    .select()
    .maybeSingle();

  if (error) {
    logger.error({ err: error, context: "backerClaimCode.finalizeReservation" }, "Failed to finalize claim code reservation");
  }

  return data;
}

/**
 * Release a reservation (e.g., if signup fails after reservation).
 *
 * @param {string} signupToken
 */
export async function releaseReservation(signupToken) {
  const { error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "active",
      reserved_for_signup_token: null,
      reserved_at: null,
      reservation_expires_at: null,
    })
    .eq("reserved_for_signup_token", signupToken)
    .eq("status", "reserved");

  if (error) {
    logger.error({ err: error, context: "backerClaimCode.releaseReservation" }, "Failed to release claim code reservation");
  }
}

// ─── Direct redemption (for existing users) ─────────────────────────

/**
 * Redeem a claim code directly for an already-authenticated user.
 *
 * @param {string} rawCode
 * @param {number} userId
 * @returns {{ ok: boolean, code?: string, message?: string, grantValues?: object }}
 */
export async function redeemClaimCode(rawCode, userId) {
  // Check if user is already a backer
  const { data: userRow, error: userError } = await supabase
    .from("rora")
    .select("is_backer")
    .eq("id", userId)
    .maybeSingle();

  if (userError) {
    logger.error({ err: userError, context: "backerClaimCode.redeemClaimCode" }, "Failed to check user backer status");
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Unable to verify your account status. Try again later.",
    };
  }

  if (userRow?.is_backer === true) {
    return {
      ok: false,
      code: CLAIM_ERROR.ALREADY_BACKER,
      message: "Your account already has the backer badge.",
    };
  }

  // Validate the code
  const validation = await validateClaimCode(rawCode);
  if (!validation.ok) return validation;
  if (!validation.provided) {
    return {
      ok: false,
      code: CLAIM_ERROR.INVALID,
      message: "Please enter a backer code.",
    };
  }

  const now = new Date().toISOString();
  const grantValues = validation.grantValues;

  // Atomically redeem the code
  const { data: redeemed, error: redeemError } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "redeemed",
      claimed_by_user_id: userId,
      claimed_at: now,
    })
    .eq("id", validation.claimRow.id)
    .in("status", ["active", "reserved"])
    .select()
    .single();

  if (redeemError) {
    logger.error({ err: redeemError, context: "backerClaimCode.redeemClaimCode" }, "Failed to redeem claim code");
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Failed to redeem the backer code. Try again.",
    };
  }

  // Grant entitlement on main account
  try {
    await grantBackerBadgeRow(userId, grantValues);
  } catch (grantError) {
    logger.error({ err: grantError, context: "backerClaimCode.redeemClaimCode" }, "Failed to grant backer entitlement after code redemption");
    // Attempt to roll back the code redemption
    await supabase
      .from("backer_claim_codes")
      .update({ status: "active", claimed_by_user_id: null, claimed_at: null })
      .eq("id", redeemed.id);

    if (isBackerBadgeCapError(grantError)) {
      return {
        ok: false,
        code: CLAIM_ERROR.BADGE_CAP_REACHED,
        message: grantError.message,
      };
    }

    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Failed to apply the backer badge. Try again.",
    };
  }

  return {
    ok: true,
    grantValues,
    claimRow: redeemed,
  };
}

// ─── Direct redeem finalization (for legacy register path) ──────────

/**
 * Mark a claim code as redeemed by ID (no reservation step).
 * Used by the legacy dev register path which creates the user first.
 */
export async function finalizeDirectRedeem(claimCodeId, userId) {
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("backer_claim_codes")
    .update({
      status: "redeemed",
      claimed_by_user_id: userId,
      claimed_at: now,
    })
    .eq("id", claimCodeId)
    .in("status", ["active", "reserved"]);

  if (error) {
    logger.error({ err: error, context: "backerClaimCode.finalizeDirectRedeem" }, "Failed to mark claim code as redeemed");
  }
}

// ─── Legacy shared-key compatibility ────────────────────────────────

/**
 * Unified claim validation that supports both code and legacy shared-key paths.
 * Controlled by DB-backed `system_settings.backer_claim_mode`, with
 * BACKER_CLAIM_MODE only as a fallback when no DB override exists.
 *
 * @param {string} rawBackerKey
 * @returns {{ ok: boolean, provided: boolean, code?: string, message?: string, grantValues?: object, claimRow?: object }}
 */
export async function validateBackerClaim(rawBackerKey) {
  const mode = await resolveBackerClaimMode();
  const normalized = normalizeClaimCode(rawBackerKey);

  if (!normalized) {
    return { ok: true, provided: false, grantValues: null };
  }

  if (mode === "codes_only") {
    return validateClaimCode(rawBackerKey);
  }

  if (mode === "hybrid") {
    // Try claim code first
    const codeResult = await validateClaimCode(rawBackerKey);
    if (codeResult.ok && codeResult.provided) return codeResult;

    // Fall back to legacy shared key
    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    const legacyResult = validateKickstarterBackerKey(rawBackerKey);
    return legacyResult;
  }

  if (mode === "shared_key") {
    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    return validateKickstarterBackerKey(rawBackerKey);
  }

  // Default to codes_only
  return validateClaimCode(rawBackerKey);
}

/**
 * Unified reservation for signup flows.
 * In shared_key mode, returns validation result directly (no reservation needed).
 *
 * @param {string} rawBackerKey
 * @param {string} signupToken
 */
export async function reserveBackerClaim(rawBackerKey, signupToken) {
  const mode = await resolveBackerClaimMode();
  const normalized = normalizeClaimCode(rawBackerKey);

  if (!normalized) {
    return { ok: true, provided: false, grantValues: null };
  }

  if (mode === "shared_key") {
    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    return validateKickstarterBackerKey(rawBackerKey);
  }

  if (mode === "hybrid") {
    // Try claim code reservation first
    const codeResult = await reserveClaimCode(rawBackerKey, signupToken);
    if (codeResult.ok && codeResult.provided) return codeResult;

    // Fall back to legacy shared key
    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    return validateKickstarterBackerKey(rawBackerKey);
  }

  // codes_only (default)
  return reserveClaimCode(rawBackerKey, signupToken);
}

// ─── Unified redemption for existing users ──────────────────────────

/**
 * Grant the kickstarter backer entitlement on an existing user row using
 * the shared-key path. Mirrors the post-validation half of
 * `redeemClaimCode()` so settings-time shared-key redemption ends up with
 * the same `rora` row mutation as signup-time shared-key redemption.
 */
async function grantSharedKeyEntitlement(userId, grantValues) {
  try {
    await grantBackerBadgeRow(userId, grantValues);
  } catch (error) {
    logger.error({ err: error, context: "backerClaimCode.grantSharedKeyEntitlement" }, "Failed to grant shared-key backer entitlement");
    if (isBackerBadgeCapError(error)) {
      return {
        ok: false,
        code: CLAIM_ERROR.BADGE_CAP_REACHED,
        message: error.message,
      };
    }
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Failed to apply the backer badge. Try again.",
    };
  }

  return { ok: true, grantValues };
}

/**
 * Redeem a backer claim on an already-authenticated account, honoring
 * `system_settings.backer_claim_mode`.
 *
 * Keeps settings-time redemption in lockstep with signup-time redemption:
 *   - codes_only  → consume a unique claim code (via redeemClaimCode)
 *   - shared_key  → validate legacy key, then grant entitlement directly
 *   - hybrid      → try a claim code first, fall back to shared-key
 *
 * Returns the same shape as `redeemClaimCode()` so callers can treat the
 * response uniformly.
 */
export async function redeemBackerClaim(rawBackerKey, userId) {
  const mode = await resolveBackerClaimMode();
  const normalized = normalizeClaimCode(rawBackerKey);

  if (!normalized) {
    return {
      ok: false,
      code: CLAIM_ERROR.INVALID,
      message: "Please enter a backer code.",
    };
  }

  // Short-circuit if the account already has the entitlement, regardless of
  // mode. Mirrors the already_backer guard inside redeemClaimCode().
  const { data: userRow, error: userError } = await supabase
    .from("rora")
    .select("is_backer")
    .eq("id", userId)
    .maybeSingle();

  if (userError) {
    logger.error({ err: userError, context: "backerClaimCode.redeemBackerClaim" }, "Failed to check user backer status");
    return {
      ok: false,
      code: CLAIM_ERROR.UNAVAILABLE,
      message: "Unable to verify your account status. Try again later.",
    };
  }

  if (userRow?.is_backer === true) {
    return {
      ok: false,
      code: CLAIM_ERROR.ALREADY_BACKER,
      message: "Your account already has the backer badge.",
    };
  }

  if (mode === "shared_key") {
    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    const keyResult = validateKickstarterBackerKey(rawBackerKey);
    if (!keyResult.ok) return keyResult;
    return grantSharedKeyEntitlement(userId, keyResult.grantValues);
  }

  if (mode === "hybrid") {
    // Try claim-code redemption first. Only fall back on the specific
    // "not a valid code" result — any other code-path failure (already
    // redeemed, revoked, expired, DB error) should surface to the user
    // rather than silently attempting the shared key.
    const codeResult = await redeemClaimCode(rawBackerKey, userId);
    if (codeResult.ok) return codeResult;
    if (codeResult.code !== CLAIM_ERROR.INVALID) return codeResult;

    const { validateKickstarterBackerKey } = await import("./backerBadge.js");
    const keyResult = validateKickstarterBackerKey(rawBackerKey);
    if (!keyResult.ok) return keyResult;
    return grantSharedKeyEntitlement(userId, keyResult.grantValues);
  }

  // codes_only (default)
  return redeemClaimCode(rawBackerKey, userId);
}
