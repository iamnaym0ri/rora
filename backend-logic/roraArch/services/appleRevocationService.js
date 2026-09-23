import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { decryptField, encryptField } from "../../shared/protectedData.js";
import { appleClientSecretProvider, appleConfigured } from "../contracts/appleConfig.js";

/**
 * Telling Apple the account is gone.
 *
 * ─── Why this exists, and why it runs where it does ────────────────────────
 *
 * An app that offers Sign in with Apple is expected to revoke the tokens it
 * holds when the account is deleted, not merely forget them. Forgetting is what
 * the code did before: the strategy received a refresh token and dropped it on
 * the floor, so there was nothing left to revoke with by the time anyone asked.
 *
 * It runs at PURGE, never at request. Deletion has a 30-day hold and can be
 * cancelled during it, and an account that comes back must still be able to
 * sign in with Apple. Revoking at request time would break a person's account
 * for a decision they are still allowed to reverse. This runs in the cleanup
 * prerequisites, which is the last moment the `oauth_identities` row still
 * exists — `purge_account_database_v2` deletes it immediately afterwards.
 *
 * ─── An outage is not a success ────────────────────────────────────────────
 *
 * If Apple cannot be reached, or answers with something other than an accepted
 * revocation, this THROWS. The caller records the step and leaves the claim
 * unfinished, so the sweep retries it on its next pass with the identity row
 * still in place. Nothing is destroyed on a failed attempt. That is the whole
 * point: a provider outage must leave a retryable trail, not a purge that
 * quietly recorded a revocation which never happened.
 *
 * `invalid_grant` is the one failure treated as terminal-but-fine: it is what
 * Apple answers for a token that is already dead, which is the state we were
 * trying to reach.
 */

const REVOKE_URL = "https://appleid.apple.com/auth/revoke";
const REVOKE_TIMEOUT_MS = 10_000;

export const APPLE_REVOCATION = Object.freeze({
  REVOKED: "revoked",
  ALREADY_INVALID: "already_invalid",
  NOTHING_TO_REVOKE: "nothing_to_revoke",
  NOT_CONFIGURED: "not_configured",
});

/**
 * Read the sealed provider token, if this deployment stores one at all.
 *
 * The column is additive and its migration is deliberately unapplied pending
 * shared-table review, so a missing column is an ordinary answer here, not an
 * error. An account with no Apple identity is the common case.
 */
export async function readAppleRefreshToken(userId, db = supabase) {
  const { data, error } = await db
    .from("oauth_identities")
    .select("id,user_id,provider,provider_refresh_token_enc")
    .eq("user_id", userId)
    .eq("provider", "apple")
    .maybeSingle();

  if (error) {
    const code = String(error.code || "").toUpperCase();
    const message = String(error.message || "").toLowerCase();
    // 42703 undefined_column / PGRST204 unknown column: the migration has not
    // been applied. Nothing is stored, so there is nothing to revoke.
    if (code === "42703" || code === "PGRST204" || message.includes("provider_refresh_token_enc")) {
      return { available: false, token: null, row: null };
    }
    throw error;
  }
  if (!data?.provider_refresh_token_enc) return { available: true, token: null, row: data || null };

  return {
    available: true,
    row: data,
    token: decryptField({
      purpose: "apple-refresh-token",
      context: `${data.user_id}:apple`,
      ciphertext: data.provider_refresh_token_enc,
    }),
  };
}

/**
 * Seal and keep the token revocation will need, if there is anywhere to put it.
 *
 * Best effort on purpose. The column's migration is deliberately unapplied
 * pending shared-table review, and a sign-in must not fail because a column
 * that is not there yet could not be written. A missing column is logged once
 * at debug volume and the sign-in continues; the only consequence is that
 * revocation later reports `nothing_to_revoke`, which is honest.
 */
export async function storeAppleRefreshToken(userId, refreshToken, db = supabase) {
  const token = String(refreshToken || "").trim();
  if (!Number(userId) || !token) return { stored: false, reason: "nothing_to_store" };

  try {
    const { error } = await db
      .from("oauth_identities")
      .update({
        provider_refresh_token_enc: encryptField({
          purpose: "apple-refresh-token",
          context: `${Number(userId)}:apple`,
          plaintext: token,
        }),
      })
      .eq("user_id", Number(userId))
      .eq("provider", "apple");
    if (error) throw error;
    return { stored: true };
  } catch (error) {
    const code = String(error?.code || "").toUpperCase();
    const message = String(error?.message || "").toLowerCase();
    if (code === "42703" || code === "PGRST204" || message.includes("provider_refresh_token_enc")) {
      logger.debug({ context: "appleRevocation" }, "Apple token column is not present; revocation will report nothing to revoke");
      return { stored: false, reason: "column_absent" };
    }
    // Never echo the token or the error body.
    logger.warn({ code, context: "appleRevocation" }, "Apple refresh token could not be stored");
    return { stored: false, reason: "write_failed" };
  }
}

/**
 * Revoke this account's Apple token. Throws on anything unresolved.
 *
 * @returns {Promise<{outcome: string}>}
 */
export async function revokeAppleForUser(userId, { fetchImpl = fetch, db = supabase, secretProvider = null } = {}) {
  const secrets = secretProvider || appleClientSecretProvider();
  if (!appleConfigured() || !secrets) {
    // Deliberately not a failure. A deployment that never issued an Apple
    // identity has nothing to revoke, and refusing to purge those accounts
    // would strand every deletion behind a provider nobody uses.
    return { outcome: APPLE_REVOCATION.NOT_CONFIGURED };
  }

  const { available, token } = await readAppleRefreshToken(userId, db);
  if (!available || !token) return { outcome: APPLE_REVOCATION.NOTHING_TO_REVOKE };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVOKE_TIMEOUT_MS);
  let response;
  try {
    response = await fetchImpl(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      // The client secret is minted per call and never logged or persisted.
      body: new URLSearchParams({
        client_id: process.env.APPLE_CLIENT_ID || "",
        client_secret: secrets.get(),
        token,
        token_type_hint: "refresh_token",
      }).toString(),
      signal: controller.signal,
    });
  } catch (error) {
    // Unreachable, timed out, TLS failure. Retryable by construction.
    throw Object.assign(new Error("Apple could not be reached to revoke the account's token"), {
      code: "apple_revocation_unavailable",
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }

  if (response.ok) return { outcome: APPLE_REVOCATION.REVOKED };

  // Apple answers 400 invalid_grant for a token that is already dead. That is
  // the state we wanted, so it is not a failure.
  let body = "";
  try { body = String(await response.text()).slice(0, 200); } catch { /* body is optional */ }
  if (response.status === 400 && body.includes("invalid_grant")) {
    return { outcome: APPLE_REVOCATION.ALREADY_INVALID };
  }

  // Never log the token or the secret; the status and Apple's own error code
  // are enough to act on.
  throw Object.assign(new Error(`Apple refused the revocation (HTTP ${response.status})`), {
    code: "apple_revocation_refused",
    status: response.status,
  });
}

/**
 * The cleanup step. Records what happened and rethrows anything unresolved so
 * the claim retries with the identity row still present.
 *
 * ─── WHY THIS DOES NOT RECORD A STEP OF ITS OWN ────────────────────────────
 *
 * It used to record one called `apple_revocation`, and that broke every purge
 * on every account. `account_cleanup_steps` rows are seeded once, by
 * `request_account_deletion_v2`, as exactly
 * `['media','derived_data','database','sessions','retained_copies']`.
 * `record_account_cleanup_step_v2` only ever UPDATEs — it never inserts — and
 * raises `unknown_cleanup_step` when the UPDATE matches nothing. So naming a
 * sixth step threw before Apple was even reached, the catch below recorded the
 * same unknown step again and threw a second time, and `purgeAccount` returned
 * `{ok:false}`. Nothing was erased, for anyone, whether or not they had ever
 * used Sign in with Apple. `finish_account_purge_v2` also requires the
 * succeeded count to be exactly 5, so a sixth step could not have completed a
 * purge even if the row had existed.
 *
 * A success therefore records nothing and is logged. A failure is recorded
 * against `retained_copies`, which is the step that attests every external
 * copy was dealt with — and a refresh token Apple still honours is exactly
 * that. Flipping it to `failed` drops the succeeded count below five, so the
 * purge cannot complete on a revocation nobody performed.
 *
 * The outcome is never passed as the error code: the fourth argument of
 * `recordStep` is `p_error_code`, and anything non-null there means `failed`.
 * Passing `outcome` marked a successful revocation as a failure.
 */
export async function revokeAppleForCleanup(claim, { recordStep, fetchImpl = fetch, db = supabase, secretProvider = null } = {}) {
  const userId = Number(claim.cleanup_user_id);
  try {
    const { outcome } = await revokeAppleForUser(userId, { fetchImpl, db, secretProvider });
    logger.info({ requestId: claim.id, outcome, context: "appleRevocation" }, "Apple revocation step complete");
    return { outcome };
  } catch (error) {
    const code = String(error?.code || "apple_revocation_failed");
    if (recordStep) await recordStep(claim.id, claim.claim_token, "retained_copies", code);
    logger.error(
      { requestId: claim.id, code, context: "appleRevocation" },
      "Apple revocation unresolved; the purge will retry and nothing has been erased",
    );
    throw error;
  }
}
