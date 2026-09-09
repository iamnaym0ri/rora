/**
 * Auth Onboarding Model — DB operations for OAuth identities,
 * email verification codes, and pending signups.
 */

import { supabase } from "../../shared/db.js";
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
}) {
  const { data, error } = await supabase
    .from("pending_signups")
    .insert({
      flow,
      email: email.trim().toLowerCase(),
      password_hash: passwordHash,
      provider,
      provider_user_id: providerUserId,
      provider_email_verified: providerEmailVerified,
      email_verified: emailVerified,
      name,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getPendingSignup(token) {
  const { data, error } = await supabase
    .from("pending_signups")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function updatePendingSignup(token, patch) {
  const { data, error } = await supabase
    .from("pending_signups")
    .update(patch)
    .eq("token", token)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deletePendingSignup(token) {
  const { error } = await supabase
    .from("pending_signups")
    .delete()
    .eq("token", token);

  if (error) throw error;
}

// ─── Email Verification Codes ────────────────────────────────────────

export async function expireActiveVerificationCodes(email, purpose) {
  // Mark all active (unconsumed, unexpired) codes as consumed so only new one is live
  const { error } = await supabase
    .from("email_verification_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("purpose", purpose)
    .ilike("email", email.trim().toLowerCase())
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString());

  if (error) throw error;
}

export async function createVerificationCode({ email, purpose, codeHash, expiresAt }) {
  const { data, error } = await supabase
    .from("email_verification_codes")
    .insert({
      email: email.trim().toLowerCase(),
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
  const { data, error } = await supabase
    .from("email_verification_codes")
    .select("*")
    .ilike("email", email.trim().toLowerCase())
    .eq("purpose", purpose)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function incrementVerificationAttempts(codeId) {
  const { data, error } = await supabase
    .from("email_verification_codes")
    .update({ attempts: supabase.rpc ? undefined : undefined })
    .eq("id", codeId);

  // Supabase JS doesn't support increment natively, use RPC-style workaround
  // Instead, read current + write incremented
  if (error) throw error;
  return data;
}

/**
 * Increment attempts using raw update.
 * Returns updated row.
 */
export async function incrementAndGetVerification(codeId) {
  // Read current
  const { data: current, error: readErr } = await supabase
    .from("email_verification_codes")
    .select("*")
    .eq("id", codeId)
    .single();

  if (readErr) throw readErr;

  const newAttempts = (current.attempts || 0) + 1;

  const { data, error } = await supabase
    .from("email_verification_codes")
    .update({ attempts: newAttempts })
    .eq("id", codeId)
    .select()
    .single();

  if (error) throw error;
  return data;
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
      email: email || null,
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
export async function insertUser({ username, passwordHash, name, email, emailVerified, createdVia, birthDate, backerBadgeGrant = null }) {
  if (backerBadgeGrant?.is_backer === true) {
    await assertBackerBadgeGrantAllowed();
  }

  const { data, error } = await supabase
    .from("rora")
    .insert({
      username,
      password: passwordHash,
      name: name || username,
      email: email.trim().toLowerCase(),
      email_verified: emailVerified || false,
      created_via: createdVia || null,
      birth_date: birthDate,
      ...(backerBadgeGrant || {}),
    })
    .select()
    .single();

  if (error) throw normalizeBackerBadgeCapError(error);
  return data;
}

export async function saveBirthDateIfMissing(userId, birthDate) {
  const { data, error } = await supabase
    .from("rora")
    .update({ birth_date: birthDate })
    .eq("id", userId)
    .is("birth_date", null)
    .eq("eligibility_review_required", false)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (data) return true;

  const existing = await supabase.from("rora")
    .select("id").eq("id", userId).eq("eligibility_review_required", false).not("birth_date", "is", null).maybeSingle();
  if (existing.error) throw existing.error;
  return Boolean(existing.data);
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
  const { data, error } = await supabase
    .from("oauth_identities")
    .delete()
    .eq("user_id", userId)
    .eq("provider", provider)
    .select();

  if (error) throw error;
  return Array.isArray(data) ? data.length : 0;
}
