import crypto from "node:crypto";
/**
 * Auth Onboarding Model — DB operations for OAuth identities,
 * email verification codes, and pending signups.
 */

import { supabase } from "../../shared/db.js";
import { birthdayColumns, emailColumns, emailIndex, emailIndexCandidates, normalizeEmail, protectedFieldsMode, quoteFilterValue, resolveEmail, sealEmail } from "../contracts/protectedFields.js";
import { writeProtectedAccountFields } from "./identityModel.js";

/**
 * A pending signup as the flow reads it: `email` is the address whichever
 * representation the row carries. Every step of the signup flow reads
 * `pending.email`, so resolving here keeps them unchanged when the readable
 * column is empty.
 */
function withPendingAddress(row) {
  if (!row) return row;
  return { ...row, email: resolveEmail({ table: "pending_signups", row: { ...row, id: "flow" } }) };
}

/** Sealed copy + index for a pending signup; the row is bound to its token rather than an id. */
function pendingSignupProtectedColumns(address) {
  const mode = protectedFieldsMode();
  if (mode === "off" || !address) return {};
  return { email_enc: sealEmail({ table: "pending_signups", id: "flow", email: address }), email_bidx: emailIndex(address) };
}

function oauthIdentityProtectedColumns(userId, provider, email) {
  const address = normalizeEmail(email);
  const mode = protectedFieldsMode();
  if (mode === "off" || !address) return {};
  return { email_enc: sealEmail({ table: "oauth_identities", id: `${userId}:${provider}`, email: address }), email_bidx: emailIndex(address) };
}
import {
  assertBackerBadgeGrantAllowed,
  normalizeBackerBadgeCapError,
} from "../contracts/backerBadgeCap.js";

// ─── Pending Signups ─────────────────────────────────────────────────

export async function createPendingSignup({
  flow,
  email,
  passwordHash = null,
  provider = null,
  providerUserId = null,
  providerEmailVerified = false,
  emailVerified = false,
  name = null,
  // Release 2.2.16 (migration 52): a provider signup made BEFORE any age decision names the session that may finish
  // it, and may carry the provider's sealed birthday. Both are omitted entirely otherwise, so every other caller
  // writes exactly the columns it wrote before.
  token = null,
  ownerKey = null,
  providerBirthDateEnc = null,
}) {
  const address = normalizeEmail(email);
  const { data, error } = await supabase
    .from("pending_signups")
    .insert({
      ...(token ? { token } : {}),
      flow,
      email: protectedFieldsMode() === "sealed" ? null : address,
      ...pendingSignupProtectedColumns(address),
      password_hash: passwordHash,
      provider,
      provider_user_id: providerUserId,
      provider_email_verified: providerEmailVerified,
      email_verified: emailVerified,
      name,
      ...(ownerKey ? { owner_key: ownerKey } : {}),
      ...(providerBirthDateEnc ? { provider_birth_date_enc: providerBirthDateEnc } : {}),
    })
    .select()
    .single();

  if (error) throw error;
  return withPendingAddress(data);
}

export async function getPendingSignup(token) {
  const { data, error } = await supabase
    .from("pending_signups")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (error) throw error;
  return withPendingAddress(data);
}

export async function updatePendingSignup(token, patch) {
  const { data, error } = await supabase
    .from("pending_signups")
    .update(patch)
    .eq("token", token)
    .select()
    .single();

  if (error) throw error;
  return withPendingAddress(data);
}

export async function deletePendingSignup(token) {
  const { error } = await supabase
    .from("pending_signups")
    .delete()
    .eq("token", token);

  if (error) throw error;
}

// ─── Email Verification Codes ────────────────────────────────────────

/**
 * Address predicate for the verification-code table: the keyed blind index
 * when protected fields are on (every configured key), else the plaintext
 * column. Rows written before the index existed are still found through the
 * plaintext branch until the backfill has indexed them.
 */
function codeAddressFilter(query, email) {
  const address = normalizeEmail(email);
  const mode = protectedFieldsMode();
  if (mode === "sealed") return query.in("email_bidx", emailIndexCandidates(address));
  if (mode === "dual") {
    // The address is user input going into an `or=(...)` string grammar, so it
    // is quoted the same way the reservation filter quotes its own — see
    // quoteFilterValue. Unquoted, an address carrying `,` or `)` rewrites the
    // filter tree instead of being compared against.
    const tokens = emailIndexCandidates(address).map((token) => `email_bidx.eq.${quoteFilterValue(token)}`);
    return query.or([...tokens, `email.eq.${quoteFilterValue(address)}`].join(","));
  }
  return query.ilike("email", address.replace(/[\\%_]/g, "\\$&"));
}

export async function expireActiveVerificationCodes(email, purpose) {
  // Mark all active (unconsumed, unexpired) codes as consumed so only new one is live
  const { error } = await codeAddressFilter(
    supabase
      .from("email_verification_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("purpose", purpose)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString()),
    email,
  );

  if (error) throw error;
}

export async function createVerificationCode({ email, purpose, codeHash, expiresAt }) {
  const address = normalizeEmail(email);
  const mode = protectedFieldsMode();
  const { data, error } = await supabase
    .from("email_verification_codes")
    .insert({
      // Sealed mode keeps only the index: the code is found through it, and the
      // address is supplied again by whoever presents the code.
      email: mode === "sealed" ? null : address,
      ...(mode === "off" ? {} : { email_bidx: emailIndex(address) }),
      purpose,
      code_hash: codeHash,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getActiveVerificationCode(email, purpose) {
  const { data, error } = await codeAddressFilter(
    supabase
      .from("email_verification_codes")
      .select("*")
      .eq("purpose", purpose)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString()),
    email,
  )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Increment the attempt counter ATOMICALLY and return the row.
 *
 * The previous read-then-write let two concurrent guesses both read "7" and
 * both write "8", so a limit of eight could be exceeded by racing. One SQL
 * statement (`bump_verification_attempt_v1`, 2026-09-13_protected_tokens.sql)
 * counts every attempt exactly once.
 */
export async function incrementAndGetVerification(codeId) {
  const { data, error } = await supabase.rpc("bump_verification_attempt_v1", { p_id: codeId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw Object.assign(new Error("Verification code not found."), { code: "verification_code_missing" });
  return row;
}

export async function consumeVerificationCode(codeId) {
  const { error } = await supabase
    .from("email_verification_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", codeId);

  if (error) throw error;
}

// ─── OAuth Identities ────────────────────────────────────────────────

export async function findOAuthIdentity(provider, providerUserId) {
  const { data, error } = await supabase
    .from("oauth_identities")
    .select("*")
    .eq("provider", provider)
    .eq("provider_user_id", providerUserId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findOAuthIdentityByUserId(userId, provider) {
  const { data, error } = await supabase
    .from("oauth_identities")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createOAuthIdentity({ userId, provider, providerUserId, email }) {
  const { data, error } = await supabase
    .from("oauth_identities")
    .insert({
      user_id: userId,
      provider,
      provider_user_id: providerUserId,
      email: protectedFieldsMode() === "sealed" ? null : (email || null),
      ...oauthIdentityProtectedColumns(userId, provider, email),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ─── Rora table auth field updates ───────────────────────────────────

export async function setEmailVerified(userId, verified = true) {
  const { error } = await supabase
    .from("rora")
    .update({ email_verified: verified })
    .eq("id", userId);

  if (error) throw error;
}

export async function setCreatedVia(userId, via) {
  const { error } = await supabase
    .from("rora")
    .update({ created_via: via })
    .eq("id", userId);

  if (error) throw error;
}

export async function updateLastLogin(userId) {
  const { error } = await supabase
    .from("rora")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) throw error;
}

/**
 * Direct insert into rora table (for OAuth users who don't go through save_user RPC).
 * Returns the created user row.
 */
export async function insertUser({ username, passwordHash, name, email, emailVerified, createdVia, birthDate, backerBadgeGrant = null, ageHoldReason = null }) {
  if (backerBadgeGrant?.is_backer === true) {
    await assertBackerBadgeGrantAllowed();
  }

  const address = normalizeEmail(email);
  const mode = protectedFieldsMode();
  // In sealed mode the plaintext never touches the table: the row is created
  // with a provisional context, then rebound to its id. The BEFORE INSERT
  // trigger (step 2) enforces the age from the derivatives.
  const provisional = mode === "sealed"
    ? { email: null, ...emailColumns({ id: "new", email: address, mode }), birth_date: null, ...birthdayColumns({ id: "new", birthDate, mode }) }
    : { email: address, birth_date: birthDate };
  const { data, error } = await supabase
    .from("rora")
    .insert({
      username,
      password: passwordHash,
      name: name || username,
      email_verified: emailVerified || false,
      created_via: createdVia || null,
      ...provisional,
      ...(backerBadgeGrant || {}),
      // PS-AGE-API-031 (the iMac's review of 7d5d944b, C): a sign-up whose store
      // age signal adds protection is created HELD, in the same insert as the
      // account, so no later failure can leave it unprotected. Only the stored
      // store answer releases it (accountAgeSignalService.recordAgeSignal).
      ...(ageHoldReason ? {
        eligibility_review_required: true,
        eligibility_review_reason: ageHoldReason,
        eligibility_review_started_at: new Date().toISOString(),
        eligibility_review_reference: crypto.randomUUID(),
      } : {}),
    })
    .select()
    .single();

  if (error) throw normalizeBackerBadgeCapError(error);
  // The sealed copies are bound to the id, so they follow the insert.
  return writeProtectedAccountFields(data, { email: address, birthDate });
}

export async function saveBirthDateIfMissing(userId, birthDate) {
  const mode = protectedFieldsMode();
  const columns = birthdayColumns({ id: userId, birthDate, mode });
  // "Missing" means neither representation is present. The write is guarded
  // on both so a concurrent completion cannot overwrite either copy.
  const { data, error } = await supabase
    .from("rora")
    .update(mode === "sealed" ? { ...columns, birth_date: null } : columns)
    .eq("id", userId)
    .is("birth_date", null)
    .is("birth_date_enc", null)
    .eq("eligibility_review_required", false)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (data) return "saved";

  // PS-AGE-API-902 (birthday locked after sign-up): an account that already
  // has a birthday keeps it; the caller answers birthday_locked.
  const existing = await supabase.from("rora")
    .select("id").eq("id", userId).eq("eligibility_review_required", false)
    .or("birth_date.not.is.null,birth_date_enc.not.is.null").maybeSingle();
  if (existing.error) throw existing.error;
  return existing.data ? "existing" : null;
}

export async function grantBackerBadge(userId, grantValues) {
  if (grantValues?.is_backer === true) {
    await assertBackerBadgeGrantAllowed({ userId });
  }

  const { data, error } = await supabase
    .from("rora")
    .update(grantValues)
    .eq("id", userId)
    .select()
    .single();

  if (error) throw normalizeBackerBadgeCapError(error);
  return data;
}

/**
 * Every provider this account can sign in with.
 *
 * Used to tell someone HOW to get in when a password won't work, and to check
 * what would be left before unlinking one.
 */
export async function listOAuthProviders(userId) {
  const { data, error } = await supabase
    .from("oauth_identities")
    .select("provider")
    .eq("user_id", userId);

  if (error) throw error;
  return (data || []).map((row) => String(row.provider || "").toLowerCase()).filter(Boolean);
}

/**
 * Remove a provider link. This is the ONLY way an OAuth identity is ever
 * deleted — until this existed, a mistaken link was permanent, and because
 * (provider, provider_user_id) is unique, that provider account could never be
 * attached to the right Rora account either.
 */
export async function deleteOAuthIdentity(userId, provider) {
  const { data, error } = await supabase.rpc("disconnect_oauth_identity_v1", {
    p_user_id: Number(userId), p_provider: provider,
  });
  if (error) throw error;
  return Number(data) || 0;
}
