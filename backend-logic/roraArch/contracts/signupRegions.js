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
