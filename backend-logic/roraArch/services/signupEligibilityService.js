import crypto from "node:crypto";
import { validateBirthDate, declaredAgeBand } from "../contracts/birthdayPolicy.js";
import { AGE_BANDS, bandFromSignal } from "../contracts/storeAgeSignal.js";
import * as model from "../models/signupEligibilityModel.js";
import { logger } from "../../shared/logger.js";
import { COUNTRY_NOT_AVAILABLE, COUNTRY_NOT_AVAILABLE_MESSAGE, countryGateDecision } from "../contracts/signupRegions.js";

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
