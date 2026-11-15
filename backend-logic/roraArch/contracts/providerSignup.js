// PROVIDER SIGN-UP (release 2.2.16, owner brief 12 Nov 2026): "Continue with Google/Apple/Discord" for someone with
// no Rora account signs them up with that provider. The provider round trip comes FIRST; the age check moves to
// profile setup (complete-profile), from the provider's birthday when it gave a complete one, otherwise from the one
// the person enters there. Email sign-up is unchanged (birthday first, then the email verification).
//
// What this module decides, and nothing else:
//   - the session that may finish a provider pending signup (`owner_key`, migration 52): the same SHA-256 of the
//     session id that keys the eligibility decisions, so an under-age answer in that session reaches it;
//   - the keyed, non-reversible token for a provider IDENTITY, so an under-age rejection sticks to the Google, Apple
//     or Discord account as well as to the session (the same account cannot retry with another birthday);
//   - what counts as a usable provider birthday (a complete, real calendar date: day, month AND year), and how it is
//     sealed on the pending row. It is never logged, never returned to a client, and deleted with the row.
import crypto from "node:crypto";
import { blindIndex, decryptField, encryptField, protectedDataReady, FAMILIES } from "../../shared/protectedData.js";

const SESSION_KEY = /^[a-f0-9]{64}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The owner key of a session id (identical to signupEligibilityService.eligibilityKey). */
export function sessionOwnerKey(sessionId) {
  const id = String(sessionId || "");
  if (!id) return null;
  return crypto.createHash("sha256").update(id).digest("hex");
}
export const isOwnerKey = value => SESSION_KEY.test(String(value || ""));

/**
 * A 64-hex token for one provider identity, for the eligibility decision table (whose key column is 64-hex).
 * Keyed: the protected-data INDEX key (domain `provider_identity`) when it is configured, as it is in production;
 * otherwise an HMAC under the session secret (development and tests). Without the key it reveals nothing, and it is
 * not the provider id. Returns null for an incomplete identity.
 */
export function providerIdentityKey(provider, providerUserId, env = process.env) {
  const name = String(provider || "").trim().toLowerCase();
  const id = String(providerUserId || "").trim();
  if (!name || !id) return null;
  const value = `${name}:${id}`;
  let keyed;
  if (protectedDataReady([FAMILIES.INDEX], env)) keyed = blindIndex({ purpose: "provider_identity", value, env });
  else {
    const secret = String(env.SESSION_SECRET || "");
    if (!secret) return null;
    keyed = crypto.createHmac("sha256", secret).update(`rora-provider-identity-v1|${value}`).digest("hex");
  }
  return crypto.createHash("sha256").update(`rora-provider-signup-rejection-v1|${keyed}`).digest("hex");
}

/**
 * The provider's birthday, only when it is COMPLETE: a real calendar date with year, month and day. A birthday
 * without a year (Google allows that), a partial one, or anything unparseable is no birthday at all, and the person
 * enters theirs at profile setup instead. The age itself is NOT judged here.
 */
export function completeProviderBirthday(date) {
  if (!date || typeof date !== "object") return null;
  const year = Number(date.year), month = Number(date.month), day = Number(date.day);
  if (![year, month, day].every(Number.isInteger) || year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return ISO_DATE.test(value) ? value : null;
}

const birthdayContext = token => `pending_signups:${token}:provider_birth_date`;
/** Sealed for exactly one pending row (its token is the context). Null when nothing can be sealed. */
export function sealProviderBirthday(token, birthDate, env = process.env) {
  if (!ISO_DATE.test(String(birthDate || "")) || !token || !protectedDataReady([FAMILIES.DATA], env)) return null;
  return encryptField({ purpose: "birthday", context: birthdayContext(token), plaintext: birthDate, env });
}
export function openProviderBirthday(token, sealed, env = process.env) {
  if (!sealed || !token) return null;
  const value = decryptField({ purpose: "birthday", context: birthdayContext(token), ciphertext: sealed, env });
  return ISO_DATE.test(value) ? value : null;
}

/**
 * RORA_GOOGLE_BIRTHDAY_ENABLED: off unless exactly "true". The owner switches it on after the 2.2.16 release (owner,
 * 12 Nov: the People API is enabled in the Rora Google Cloud project and user.birthday.read is added under Data Access,
 * where Google classes it as non-sensitive for this project, so no Google verification is needed).
 */
export function googleBirthdayEnabled(env = process.env) {
  return String(env.RORA_GOOGLE_BIRTHDAY_ENABLED || "").trim().toLowerCase() === "true";
}
export const GOOGLE_BIRTHDAY_SCOPE = "https://www.googleapis.com/auth/user.birthday.read";

/**
 * The scopes for one Google round trip. The birthday scope is added only while the operator switch is on, only for a
 * sign-in or sign-up round trip (never Connect, never an app link), and only as an addition to the ordinary scopes.
 * The switch is the operator's (off by default; the owner turns it on after the release). A person can still untick
 * it on Google's consent screen; the callback reads what was actually granted, and a missing or year-less birthday
 * means profile setup shows the selector. Apple and Discord cannot give a birthday, so their scopes never change.
 */
/**
 * Release 2.2.19e (owner: "everytime i use it it wont give me the option of useing another google account it just
 * automatically assume im trying to use [one account] all the time even in verse creation"). Without a `prompt`, Google
 * silently reuses the account already signed in to the phone's browser. `select_account` makes Google show its account
 * chooser on every Rora sign-in, sign-up and link, so a person can pick or add another account. It asks for no extra
 * permission; consent still shows only when Google needs it.
 */
export const GOOGLE_AUTHORIZATION_OPTIONS = Object.freeze({ prompt: "select_account" });

export function googleSignInScopes(base, { intent = "", appLink = false } = {}, env = process.env) {
  const scopes = Array.isArray(base) ? [...base] : [];
  if (!googleBirthdayEnabled(env) || appLink || !["login", "signup"].includes(String(intent || ""))) return scopes;
  return scopes.includes(GOOGLE_BIRTHDAY_SCOPE) ? scopes : [...scopes, GOOGLE_BIRTHDAY_SCOPE];
}
