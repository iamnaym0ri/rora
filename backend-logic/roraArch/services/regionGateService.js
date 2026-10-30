/**
 * PS-AGE-LEGAL-901 (owner Part 4 §4 16-11): the US state gates at sign-up and
 * at each sign-in. Rules and data: roraArch/contracts/signupRegions.{js,json};
 * contract: docs/reports/platform-sweep-2026-10/server/contracts/
 * signup-gates-contract.json. Only a 16-17 person (the effective band under
 * the lowest-age rule) is ever gated; the state is never stored or logged.
 */
import { AGE_BANDS, effectiveAgeStatus } from "../contracts/storeAgeSignal.js";
import { readAgeStatus } from "../contracts/ageRepresentation.js";
import { REGION_REFUSED_BODY, REGION_REQUIRED_BODY, signupRegions, stateGateOutcome, stateGatesEnforced, visitorUsState } from "../contracts/signupRegions.js";
import { readEffectiveAgeStatus } from "./accountAgeSignalService.js";

/**
 * Sign-up (both completions): the person's band from the submitted birthday
 * and store signal. Returns null, or { status, body } to answer with:
 * 403 region_requires_adult, or 428 region_required when a 16-17 US visitor
 * has no state header and declared none.
 */
export function signupRegionRefusal(req, { birthDate, ageSignal = null, env = process.env } = {}) {
  const { band } = effectiveAgeStatus({ birthdayStatus: readAgeStatus({ birth_date: birthDate }), signals: ageSignal ? [ageSignal] : [] });
  const outcome = stateGateOutcome(req, { minor: band === AGE_BANDS.MINOR, declaredState: req.body?.region ?? null, ask: true, env });
  if (outcome === "refused") return { status: 403, body: REGION_REFUSED_BODY };
  if (outcome === "region_required") return { status: 428, body: REGION_REQUIRED_BODY };
  return null;
}

/**
 * Sign-in (password, second factor, OAuth): an existing 16-17 account signing
 * in from a gated state gets no session. Only a visitor whose header names a
 * gated state costs an age read; if that read fails, the sign-in is refused
 * as retryable (503) rather than allowed.
 */
export async function signInRegionRefusal(req, userId, { env = process.env, readStatus = null } = {}) {
  if (!stateGatesEnforced(env)) return null;
  const state = visitorUsState(req);
  if (!state || !signupRegions.gatedUsStates.includes(state)) return null;
  let status;
  try { status = await (readStatus || readEffectiveAgeStatus)(userId); }
  catch { return { status: 503, body: { ok: false, code: "age_status_unavailable", message: "We couldn't finish signing you in. Try again shortly." } }; }
  return status?.band === AGE_BANDS.MINOR ? { status: 403, body: REGION_REFUSED_BODY } : null;
}
