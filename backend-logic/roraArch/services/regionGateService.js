/**
 * PS-AGE-LEGAL-901 (owner Part 4 §4 16-11): the US state gates at sign-up and
 * at each sign-in, and (2.2.19z.12) the adult-only countries (MY; KE since 2.2.19z.13). Rules and data: roraArch/contracts/signupRegions.{js,json};
 * contract: docs/reports/platform-sweep-2026-10/server/contracts/
 * signup-gates-contract.json. Only a 16-17 person (the effective band under
 * the lowest-age rule) is ever gated; the state is never stored or logged.
 */
import { AGE_BANDS, effectiveAgeStatus } from "../contracts/storeAgeSignal.js";
import { readAgeStatus } from "../contracts/ageRepresentation.js";
import { REGION_REFUSED_BODY, REGION_REQUIRED_BODY, adultOnlyCountry, signupRegions, stateGateOutcome, stateGatesEnforced, visitorCountry, visitorUsState } from "../contracts/signupRegions.js";
import { readEffectiveAgeStatus } from "./accountAgeSignalService.js";

/**
 * Sign-up (both completions): the person's band from the submitted birthday
 * and store signal. Returns null, or { status, body } to answer with:
 * 403 region_requires_adult (a gated state, or an adult-only country such as
 * MY), or 428 region_required when a 16-17 US visitor has no state header
 * and declared none.
 */
export function signupRegionRefusal(req, { birthDate, ageSignal = null, env = process.env } = {}) {
  const { band } = effectiveAgeStatus({ birthdayStatus: readAgeStatus({ birth_date: birthDate }), signals: ageSignal ? [ageSignal] : [] });
  const outcome = stateGateOutcome(req, { minor: band === AGE_BANDS.MINOR, declaredState: req.body?.region ?? null, ask: true, env });
  if (outcome === "refused") return { status: 403, body: REGION_REFUSED_BODY };
  if (outcome === "region_required") return { status: 428, body: REGION_REQUIRED_BODY };
  return null;
}

/**
 * Sign-in (password, second factor, OAuth): ONE decision for an existing
 * account (the iMac's review of 2c34e54a, S). Only US visitors and visitors
 * from an adult-only country (2.2.19z.12: MY) are considered.
 *   - a state is known (the region header, or a self-declared `region` when
 *     the header is absent) and not gated: allowed, without an age read;
 *   - otherwise the account's band is read: an adult is allowed; a 16-17
 *     account in a gated state or an adult-only country is REFUSED; a 16-17
 *     US account with NO known state must declare it first:
 *     "region_required" (no session yet). No state is asked outside the US;
 *   - a failed age read is "unavailable" (503), never a session.
 */
export async function signInRegionDecision(req, userId, { env = process.env, readStatus = null, declaredState = req?.body?.region ?? null } = {}) {
  if (!stateGatesEnforced(env)) return { outcome: "allowed" };
  const adultOnly = adultOnlyCountry(req);
  if (!adultOnly && visitorCountry(req) !== "US") return { outcome: "allowed" };
  let state = null;
  if (!adultOnly) {
    const declared = typeof declaredState === "string" && /^[A-Za-z]{2}$/.test(declaredState.trim()) ? declaredState.trim().toUpperCase() : null;
    state = visitorUsState(req) || declared;
    if (state && !signupRegions.gatedUsStates.includes(state)) return { outcome: "allowed" };
  }
  let status;
  try { status = await (readStatus || readEffectiveAgeStatus)(userId); }
  catch { return { outcome: "unavailable", status: 503, body: { ok: false, code: "age_status_unavailable", message: "We couldn't finish signing you in. Try again shortly." } }; }
  if (status?.band !== AGE_BANDS.MINOR) return { outcome: "allowed" };
  if (adultOnly) return { outcome: "refused", status: 403, body: REGION_REFUSED_BODY };
  if (!state) return { outcome: "region_required", status: 428, body: { ...REGION_REQUIRED_BODY, confirmPath: REGION_CONFIRM_PATH } };
  return { outcome: "refused", status: 403, body: REGION_REFUSED_BODY };
}

/** Back-compatible wrapper: a refusal or unavailability response, else null (region_required is handled by the caller). */
export async function signInRegionRefusal(req, userId, opts = {}) {
  const decision = await signInRegionDecision(req, userId, opts);
  return decision.outcome === "refused" || decision.outcome === "unavailable" ? { status: decision.status, body: decision.body } : null;
}

export const REGION_CONFIRM_PATH = "/rora/main/auth/region";
export const REGION_CONFIRM_TTL_MS = 10 * 60 * 1000;

/**
 * Every factor of the sign-in succeeded, but a 16-17 account's state is
 * unknown: keep the authenticated account id in THIS session (no session
 * user is set) for REGION_CONFIRM_TTL_MS, until the person declares a state.
 */
export async function beginRegionConfirmation(req, userId, via) {
  req.session.pendingRegionSignIn = { userId: Number(userId), via: String(via || "password"), at: Date.now() };
  delete req.session.user;
  await new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));
}

/**
 * POST /rora/main/auth/region { region }: the declared state for the pending
 * sign-in in this session. A gated state refuses (and ends the pending
 * sign-in); any other state completes it with the ordinary session.
 */
export async function confirmSignInRegion(req, res, { establish, decide = signInRegionDecision } = {}) {
  const pending = req.session?.pendingRegionSignIn;
  if (!pending || !Number.isSafeInteger(Number(pending.userId)) || Date.now() - Number(pending.at) > REGION_CONFIRM_TTL_MS) {
    if (req.session) delete req.session.pendingRegionSignIn;
    return res.status(401).json({ ok: false, code: "region_confirmation_expired", message: "Sign in again to continue." });
  }
  const region = typeof req.body?.region === "string" ? req.body.region.trim() : "";
  if (!/^[A-Za-z]{2}$/.test(region)) return res.status(400).json({ ok: false, code: "invalid_region", message: "Choose your state to continue." });
  const decision = await decide(req, Number(pending.userId), { declaredState: region });
  if (decision.outcome === "unavailable") return res.status(decision.status).json(decision.body);
  if (decision.outcome !== "allowed") {
    delete req.session.pendingRegionSignIn;
    await new Promise((resolve) => req.session.save(() => resolve()));
    return res.status(decision.status).json(decision.body);
  }
  // Rotates the session (fixation protection), which also drops the pending marker.
  const sessionUser = await establish(req, Number(pending.userId));
  if (!sessionUser) return res.status(404).json({ ok: false, code: "account_not_found", message: "Account not found." });
  return res.status(200).json({ message: "Login Successful", user: sessionUser, successful: true,
    ...(req.accountDeviceLink ? { deviceLink: req.accountDeviceLink } : {}) }); // 2.2.19n S3
}
