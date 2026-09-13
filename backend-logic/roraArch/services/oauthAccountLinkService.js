import { randomBytes, timingSafeEqual } from "node:crypto";
import { resolveEmail } from "../contracts/protectedFields.js";
import * as authModel from "../models/authOnboardingModel.js";
import { checkPendingChallenge } from "../contracts/twoFactor.js";
import { isValidProvider } from "../contracts/oauthContracts.js";

const LINK_TTL_MS = 10 * 60 * 1000;
const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

function linkError(code, message, status = 409) {
  return Object.assign(new Error(message), { code, status, oauthLinkError: true });
}

function validPending(pending) {
  return pending
    && isValidProvider(pending.provider)
    && pending.providerUserId
    && pending.emailVerified === true
    && Number(pending.userId) > 0
    && typeof pending.token === "string"
    && pending.token.length === 64
    && Number.isFinite(pending.expiresAt)
    && pending.expiresAt > Date.now();
}

export function stageOAuthAccountLink(req, profile, userRow) {
  if (!req.session) return false;
  delete req.session.pendingOAuthLink;
  if (!isValidProvider(profile?.provider) || !profile?.providerUserId || profile.emailVerified !== true) return false;
  const email = normalizeEmail(profile.email);
  if (!email || email !== normalizeEmail(resolveEmail({ row: userRow })) || !Number(userRow?.id)) return false;
  req.session.pendingOAuthLink = {
    userId: Number(userRow.id),
    provider: profile.provider,
    providerUserId: String(profile.providerUserId),
    email,
    emailVerified: true,
    token: randomBytes(32).toString("hex"),
    expiresAt: Date.now() + LINK_TTL_MS,
    passwordConfirmed: false,
  };
  return true;
}

export function getOAuthLinkContext(req, res) {
  res.set("Cache-Control", "no-store");
  const pending = req.session?.pendingOAuthLink;
  const twoFactorRequired = checkPendingChallenge(req.session?.pendingTwoFactor).valid;
  if (!validPending(pending)) {
    if (req.session) delete req.session.pendingOAuthLink;
    return res.json({ link: null, twoFactorRequired });
  }
  // Only the same browser session that completed OAuth can read this challenge.
  // No provider tokens, target user IDs, or profile data are sent to the client.
  return res.json({ twoFactorRequired, link: {
    provider: pending.provider,
    identifier: pending.email,
    token: pending.token,
    expiresAt: pending.expiresAt,
  } });
}

export function cancelOAuthAccountLink(req, res) {
  if (req.session) {
    delete req.session.pendingOAuthLink;
    delete req.session.pendingTwoFactor;
  }
  res.set("Cache-Control", "no-store");
  return res.json({ cancelled: true });
}

// Called only AFTER the password and account-state checks succeed. A session
// cookie or an email match alone cannot authorize linking. Consent travels as
// the opaque challenge token, never a client-selected provider/user ID.
export function confirmOAuthAccountLink(req, userRow, token) {
  const pending = req.session?.pendingOAuthLink;
  if (!token) {
    if (req.session) delete req.session.pendingOAuthLink;
    return;
  }
  if (!validPending(pending)) {
    throw linkError("oauth_link_expired", "This connection request expired. Start with Google or Discord again.", 400);
  }
  const supplied = Buffer.from(String(token));
  const expected = Buffer.from(pending.token);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw linkError("oauth_link_invalid", "This connection request is no longer valid. Start again.", 400);
  }
  if (Number(userRow.id) !== pending.userId || normalizeEmail(resolveEmail({ row: userRow })) !== pending.email) {
    throw linkError("oauth_link_account_mismatch", "Sign in to the Rora account with the matching email to connect this provider.");
  }
  pending.passwordConfirmed = true;
}

// Runs at final session establishment: after password verification and, when
// enabled, the second-factor challenge. Inserts only an identity association;
// the account ID, password hash, creation method and all user data stay intact.
export async function completeOAuthAccountLink(req, userRow) {
  const pending = req.session?.pendingOAuthLink;
  if (!pending?.passwordConfirmed) return null;
  delete req.session.pendingOAuthLink;
  if (!validPending(pending)) {
    throw linkError("oauth_link_expired", "This connection request expired. Start with Google or Discord again.", 400);
  }
  if (Number(userRow.id) !== pending.userId || normalizeEmail(resolveEmail({ row: userRow })) !== pending.email) {
    throw linkError("oauth_link_account_mismatch", "The account details changed. Start the connection again.");
  }
  const { userId, provider, providerUserId, email } = pending;
  const checkIdentity = async () => {
    const identity = await authModel.findOAuthIdentity(provider, providerUserId);
    if (identity && Number(identity.user_id) !== userId) {
      throw linkError("connect_taken_by_other_account", "That provider account is already connected to another Rora account.");
    }
    return identity;
  };
  if (await checkIdentity()) return provider;
  if (await authModel.findOAuthIdentityByUserId(userId, provider)) {
    throw linkError("connect_other_account_of_same_provider", "A different account from this provider is already connected. Manage connections in Settings.");
  }
  try {
    await authModel.createOAuthIdentity({ userId, provider, providerUserId, email });
  } catch (error) {
    if (String(error?.code) !== "23505") throw error;
    // Concurrent confirmations are idempotent; a racing conflicting link is
    // never overwritten or transferred to this account.
    if (!await checkIdentity()) {
      throw linkError("connect_other_account_of_same_provider", "Another connection was saved first. Check your connections in Settings.");
    }
  }
  return provider;
}
