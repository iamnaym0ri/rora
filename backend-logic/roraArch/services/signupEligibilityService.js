import crypto from "node:crypto";
import { validateBirthDate, declaredAgeBand } from "../contracts/birthdayPolicy.js";
import { AGE_BANDS, bandFromSignal } from "../contracts/storeAgeSignal.js";
import * as model from "../models/signupEligibilityModel.js";
import { logger } from "../../shared/logger.js";
import { COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE, countryGateDecision } from "../contracts/signupRegions.js";
import { providerIdentityKey } from "../contracts/providerSignup.js";

export const ELIGIBILITY_REVIEW_MESSAGE = "We cannot continue this registration. Contact rora-contact@rorasocial.com if the birthday was entered incorrectly.";
const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
export function eligibilityKey(req) {
  if (!req.sessionID || !req.session) throw fail("eligibility_session_required", "Enable session cookies and try again.");
  return crypto.createHash("sha256").update(req.sessionID).digest("hex");
}
function birthHash(req, value) {
  return crypto.createHmac("sha256", req.sessionID).update(value).digest("hex");
}

// Database serialization preserves rejection across workers. No raw birthday,
// email, IP or provider identity is stored in the short-lived decision.
export async function assertSignupEligibility(req, { screen = false, token = null } = {}) {
  // PS-GEO-API-905: every new-account path passes here first (the birthday
  // screen, email start and verify, the OAuth new-account branch and both
  // completions), so a visitor outside the approved countries is refused
  // before anything is recorded. Existing accounts never come through here.
  if (!countryGateDecision(req).allowed) throw Object.assign(fail(COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE, 403), { ok: false });
  const key = eligibilityKey(req);
  req.session.signupScreened = true;
  const value = req.body?.birthDate;
  const birthday = value === undefined ? null : validateBirthDate(value);
  if (birthday && !birthday.valid && birthday.code !== "age_requirement_not_met") throw fail(birthday.code, birthday.message);
  // PS-AGE-API-031: under the lowest-age rule a store signal under 16 is
  // rejected exactly like an under-16 birthday, and the rejection sticks.
  const signalUnderMinimum = bandFromSignal(req.body?.ageSignal) === AGE_BANDS.UNDER_MINIMUM;
  let decision;
  // Release 2.2.16: an under-age answer in this session also ends every provider signup the session owns (they
  // exist before any age decision now), and the rejection sticks to each of those provider accounts too.
  // The session's own rejection below is recorded even if this purge fails: it alone already stops every completion
  // in this session, and the rows it could not delete expire with their 30 minutes.
  if (signalUnderMinimum || birthday?.code === "age_requirement_not_met") {
    try { await rejectOwnedProviderSignups(key); }
    catch (error) { logger.error({ code: error?.code, context: "signupEligibility.providerPurge" }, "Provider signup purge failed; the session rejection still applies"); }
  }
  if (signalUnderMinimum) {
    decision = await model.recordDecision(key, null, true);
  } else if ((screen && birthday) || birthday?.code === "age_requirement_not_met") {
    decision = await model.recordDecision(key, birthday.valid ? birthHash(req, value) : null, !birthday.valid);
  } else {
    decision = await model.readDecision(key);
  }
  if (decision?.state === "rejected") throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  if (!decision || decision.state !== "eligible") throw fail("eligibility_required", "Enter your birthday before continuing.");
  if (birthday && decision.birth_hash !== birthHash(req, value)) throw fail("eligibility_changed", "Your birthday does not match this registration. Contact us to correct a mistake.", 409);
  if (token && decision.pending_token !== token) throw fail("eligibility_session_required", "Return to the browser where you began registration.", 403);
  return decision;
}
/**
 * Release 2.2.16 (owner brief, provider sign-up): under the minimum age, delete every provider pending signup this
 * session owns, at once and with every provider field on it, and record the sticky rejection against each provider
 * identity as well (a keyed token, never the identity; no birthday). Recorded with the same function and the same
 * 24-hour stickiness as the session's own rejection.
 */
export async function rejectOwnedProviderSignups(sessionKey) {
  const removed = await model.deleteOwnedProviderSignups(sessionKey);
  for (const row of removed) await rejectProviderIdentity(row.provider, row.provider_user_id);
  return removed.length;
}
export async function rejectProviderIdentity(provider, providerUserId) {
  const key = providerIdentityKey(provider, providerUserId);
  if (key) await model.recordDecision(key, null, true);
}
/**
 * Release 2.2.16: the age decision for a provider signup that was created before any decision (owner path), made at
 * profile setup from the provider's complete birthday or the one entered there. Records the session's decision the
 * same way the birthday screen does (a keyed hash, never the date), then binds the pending signup to it, so the
 * ordinary completion check (assertSignupEligibility with the token) applies unchanged. Under the minimum age: every
 * provider signup this session owns is deleted at once, the rejection sticks to the session and to each provider
 * account, and the person sees the ordinary refusal. Returns false for a birthday that is not a valid date.
 */
export async function decideProviderBirthday(req, token, birthDate) {
  const key = eligibilityKey(req);
  const result = validateBirthDate(birthDate);
  if (result.code === "age_requirement_not_met") {
    try { await rejectOwnedProviderSignups(key); }
    catch (error) { logger.error({ code: error?.code, context: "signupEligibility.providerPurge" }, "Provider signup purge failed; the session rejection still applies"); }
    await model.recordDecision(key, null, true);
    throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  }
  if (!result.valid) return false;
  const decision = await model.recordDecision(key, birthHash(req, birthDate), false);
  if (decision?.state === "rejected") {
    try { await rejectOwnedProviderSignups(key); } catch { /* the session rejection already stops completion */ }
    throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  }
  if (decision?.birth_hash !== birthHash(req, birthDate)) throw fail("eligibility_changed", "Your birthday does not match this registration. Contact us to correct a mistake.", 409);
  if (!await model.bindPending(key, token)) throw fail("eligibility_required", "Enter your birthday before continuing.");
  return true;
}
/** True while this provider identity carries an under-age rejection (the same stickiness as a session's). */
export async function providerIdentityRejected(provider, providerUserId) {
  const key = providerIdentityKey(provider, providerUserId);
  if (!key) return false;
  return (await model.readDecision(key))?.state === "rejected";
}
/**
 * Release 2.2.16 (owner brief, provider sign-up): starting a provider sign-up no longer needs the birthday screen
 * first; the age check moves to profile setup. Still refused before the provider is contacted: a request without a
 * session, a visitor outside the approved countries, and a live under-age rejection in this session.
 */
export async function assertProviderSignupStart(req) {
  if (!countryGateDecision(req).allowed) throw Object.assign(fail(COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE, 403), { ok: false });
  const decision = await model.readDecision(eligibilityKey(req));
  if (decision?.state === "rejected") throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  return decision;
}
export function sendEligibilityError(error, res) {
  if (error.status) return res.status(error.status).json({ ...(error.ok === false ? { ok: false } : {}), code: error.code, message: error.message });
  logger.error({ code: error?.code, context: "signupEligibility" }, "Eligibility check unavailable");
  return res.status(503).json({ code: "eligibility_unavailable", message: "We cannot check your birthday right now. Please try again later." });
}
export async function screenSignupBirthday(req, res) {
  try {
    if (typeof req.body?.birthDate !== "string" || Object.keys(req.body).some(key => key !== "birthDate")) {
      throw fail("invalid_birth_date", "Enter your full birthday.");
    }
    await assertSignupEligibility(req, { screen: true });
    req.session.signupScreened = true;
    await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
    return res.set("Cache-Control", "no-store").json({ eligible: true });
  } catch (error) {
    // Issue the same session cookie for rejected attempts too.
    if (req.session && error.code === "eligibility_review_required") {
      req.session.signupScreened = true;
      try { await new Promise((resolve, reject) => req.session.save(failure => failure ? reject(failure) : resolve())); }
      catch (failure) { return sendEligibilityError(failure, res); }
    }
    return sendEligibilityError(error, res);
  }
}
export async function checkAccountBirthday(req, value) {
  const userId = Number(req.user?.id);
  if (await model.accountNeedsReview(userId)) throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  const result = validateBirthDate(value);
  if (result.code === "age_requirement_not_met") {
    await model.holdAccount(userId, declaredAgeBand(value));
    throw fail("eligibility_review_required", ELIGIBILITY_REVIEW_MESSAGE, 403);
  }
  if (!result.valid) throw fail(result.code, result.message);
  return result;
}
