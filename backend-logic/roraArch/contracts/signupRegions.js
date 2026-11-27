/**
 * PS-GEO-API-905 (owner Part 4 §5 G-1): sign-up only from the approved
 * countries. The lists are data (signupRegions.json); this file only reads
 * them. The signal is Cloudflare's visitor-country header, which is
 * trustworthy only once the API origin is locked behind Cloudflare (G-0,
 * shared/originLock.js). Contract: docs/reports/platform-sweep-2026-10/server/
 * contracts/signup-gates-contract.json.
 *
 * Enforced in production only (a development or test server has no
 * Cloudflare in front of it). While enforced, an absent, unknown (XX) or Tor
 * (T1) country is NOT approved: fail closed. The visitor's country is never
 * stored, logged or echoed.
 */
import fs from "node:fs";

export const signupRegions = Object.freeze(JSON.parse(fs.readFileSync(new URL("./signupRegions.json", import.meta.url), "utf8")));
export const COUNTRY_NOT_AVAILABLE = "country_not_available";
export const COUNTRY_NOT_AVAILABLE_MESSAGE = "Rora isn't available in your country yet.";

const APPROVED = new Set(signupRegions.countries);

/** The visitor's ISO 3166-1 alpha-2 country from Cloudflare, or null. */
export function visitorCountry(req) {
  const raw = req?.headers?.["cf-ipcountry"];
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(value) && value !== "XX" ? value : null;
}

export function countryGateEnforced(env = process.env, regions = signupRegions) {
  return regions.enforceCountryGate === true && String(env.NODE_ENV || "").trim().toLowerCase() === "production";
}

/** { enforced, allowed }: allowed is true whenever the gate is not enforced. */
export function countryGateDecision(req, { env = process.env, regions = signupRegions } = {}) {
  if (!countryGateEnforced(env, regions)) return { enforced: false, allowed: true };
  const country = visitorCountry(req);
  const approved = regions === signupRegions ? APPROVED : new Set(regions.countries);
  return { enforced: true, allowed: Boolean(country) && approved.has(country) };
}

/**
 * PS-AGE-LEGAL-901 (owner Part 4 §4 16-11): 18+ only in the US states listed
 * in gatedUsStates. Applies to a 16-17 person only (the effective band under
 * the lowest-age rule); adults are never asked or gated. The signal is
 * Cloudflare's visitor-location header cf-region-code with CF-IPCountry US;
 * at sign-up, a self-declared state is the fallback when the header is
 * absent. Enforced in production only. Nothing is stored.
 */
export const REGION_REQUIRES_ADULT = "region_requires_adult";
export const REGION_REQUIRED = "region_required";
export const REGION_REFUSED_BODY = Object.freeze({ ok: false, code: REGION_REQUIRES_ADULT, message: "Rora isn't available to people under 18 in your state yet." });
export const REGION_REQUIRED_BODY = Object.freeze({ ok: false, code: REGION_REQUIRED, message: "Choose your state to continue." });

const GATED_STATES = new Set(signupRegions.gatedUsStates);

export function stateGatesEnforced(env = process.env, regions = signupRegions) {
  return regions.enforceStateGates === true && String(env.NODE_ENV || "").trim().toLowerCase() === "production";
}

/** The visitor's US state from Cloudflare (two letters), or null; only when the country is US. */
export function visitorUsState(req) {
  if (visitorCountry(req) !== "US") return null;
  const raw = req?.headers?.["cf-region-code"];
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(value) ? value : null;
}

/**
 * 2.2.19z.12 (owner, 26 Nov 2026): countries open to adults only
 * (signupRegions.json adultOnlyCountries: MY, and KE since 2.2.19z.13; basis in adultOnlyCountriesBasis).
 * A 16-17 person whose visitor country is listed gets the gated-state outcome
 * ("refused", region_requires_adult) at sign-up and at sign-in; no state is
 * asked. Enforced with the state gates (enforceStateGates, production only).
 */
const ADULT_ONLY_COUNTRIES = new Set(signupRegions.adultOnlyCountries || []);

export function adultOnlyCountry(req, regions = signupRegions) {
  const country = visitorCountry(req);
  const listed = regions === signupRegions ? ADULT_ONLY_COUNTRIES : new Set(regions.adultOnlyCountries || []);
  return Boolean(country) && listed.has(country);
}

/**
 * For one person: "allowed", "refused" (a 16-17 in a gated state or an
 * adult-only country) or "region_required" (a 16-17 US visitor without a
 * state, when asking is possible). `declaredState` is used only when the
 * header is absent.
 */
export function stateGateOutcome(req, { minor, declaredState = null, ask = false, env = process.env, regions = signupRegions } = {}) {
  if (!stateGatesEnforced(env, regions) || minor !== true) return "allowed";
  if (adultOnlyCountry(req, regions)) return "refused";
  if (visitorCountry(req) !== "US") return "allowed";
  const declared = typeof declaredState === "string" && /^[A-Za-z]{2}$/.test(declaredState.trim()) ? declaredState.trim().toUpperCase() : null;
  const state = visitorUsState(req) || declared;
  if (!state) return ask ? REGION_REQUIRED : "allowed";
  const gated = regions === signupRegions ? GATED_STATES : new Set(regions.gatedUsStates);
  return gated.has(state) ? "refused" : "allowed";
}
