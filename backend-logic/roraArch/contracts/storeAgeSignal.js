import { z } from "zod";
import { MINIMUM_AGE } from "./birthdayPolicy.js";

/**
 * PS-AGE-API-031 (owner 16-1, 16-2, 16-3; 29 Oct): the ONE server contract the
 * native store-age bridges report into (Apple Declared Age Range on iOS,
 * Google Play Age Signals on Android). Contract and fixtures:
 * docs/reports/platform-sweep-2026-10/server/contracts/age-signal-contract.json.
 *
 * Rules (no client value decides on its own):
 *   - a SHARED signal maps to an age band from its lowest possible age;
 *   - DECLINED, UNAVAILABLE and ERROR never become an adult signal: they add no
 *     band, so the self-declared birthday decides (and an unknown birthday stays
 *     unknown, i.e. protected);
 *   - the effective band is the LOWEST across the birthday and every shared
 *     signal (16-2): under 16 refuses sign-up / restricts an account, 16-17 is
 *     minor mode;
 *   - a parental consent the store reports as REVOKED restricts the account
 *     until resolved (16-3); a client report is not cryptographic attestation,
 *     so it can only ever restrict, never lift a restriction.
 */
export const ADULT_AGE = 18;
export const AGE_BANDS = Object.freeze({ UNDER_MINIMUM: "under_16", MINOR: "16_17", ADULT: "adult", UNKNOWN: "unknown" });
const BAND_RANK = Object.freeze({ under_16: 0, "16_17": 1, adult: 2 });

const bound = z.number().int().min(0).max(130).nullable().optional();
export const storeAgeSignalSchema = z.object({
  platform: z.enum(["ios", "android"]),
  source: z.enum(["apple_declared_age_range", "google_play_age_signals"]),
  status: z.enum(["shared", "declined", "unavailable", "error"]),
  lowerBound: bound,
  upperBound: bound,
  provenance: z.enum(["self_declared", "guardian_declared", "verified", "unknown"]).nullable().optional(),
  consentStatus: z.enum(["not_required", "granted", "pending", "revoked", "unknown"]).nullable().optional(),
  observedAt: z.string().datetime({ offset: true }),
  appVersion: z.string().max(40).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.platform === "ios" && value.source !== "apple_declared_age_range") ctx.addIssue({ code: "custom", message: "ios reports apple_declared_age_range" });
  if (value.platform === "android" && value.source !== "google_play_age_signals") ctx.addIssue({ code: "custom", message: "android reports google_play_age_signals" });
  if (value.status !== "shared" && (value.lowerBound != null || value.upperBound != null)) ctx.addIssue({ code: "custom", message: "bounds only accompany a shared signal" });
  if (value.lowerBound != null && value.upperBound != null && value.lowerBound > value.upperBound) ctx.addIssue({ code: "custom", message: "lowerBound exceeds upperBound" });
});

export function bandForAge(age) {
  if (!Number.isFinite(age)) return null;
  if (age < MINIMUM_AGE) return AGE_BANDS.UNDER_MINIMUM;
  if (age < ADULT_AGE) return AGE_BANDS.MINOR;
  return AGE_BANDS.ADULT;
}

/** The band a signal implies from its LOWEST possible age, or null when it implies nothing. */
export function bandFromSignal(signal) {
  if (signal?.status !== "shared") return null;
  const lower = signal.lowerBound ?? null;
  const upper = signal.upperBound ?? null;
  if (lower != null) return bandForAge(lower);
  // An upper-only range is the store's bottom range (e.g. Apple's "under 16"
  // with thresholds 16 and 18): its lowest possible age is unknown, so under
  // the lowest-age rule it can only be held under the minimum.
  if (upper != null) return AGE_BANDS.UNDER_MINIMUM;
  return null;
}

/** The birthday's band from readAgeStatus(): invalid (under the minimum) or minor/adult. */
export function bandFromBirthdayStatus(status) {
  if (!status?.known) return null;
  if (!status.valid && status.code === "age_requirement_not_met") return AGE_BANDS.UNDER_MINIMUM;
  if (!status.valid) return null;
  return status.isMinor === true ? AGE_BANDS.MINOR : status.isMinor === false ? AGE_BANDS.ADULT : null;
}

export function effectiveAgeStatus({ birthdayStatus = null, signals = [] } = {}) {
  const candidates = [];
  const birthdayBand = bandFromBirthdayStatus(birthdayStatus);
  if (birthdayBand) candidates.push({ source: "birthday", band: birthdayBand });
  for (const signal of signals || []) {
    const band = bandFromSignal(signal);
    if (band) candidates.push({ source: signal.source, band });
  }
  const lowest = candidates.reduce((min, c) => (min === null || BAND_RANK[c.band] < BAND_RANK[min.band] ? c : min), null);
  const band = lowest ? lowest.band : AGE_BANDS.UNKNOWN;
  const revoked = (signals || []).some((s) => s?.consentStatus === "revoked");
  return {
    band,
    decidedBy: lowest ? lowest.source : null,
    refused: band === AGE_BANDS.UNDER_MINIMUM,
    // Unknown is treated as protected, exactly like a missing birthday today.
    minorMode: band === AGE_BANDS.MINOR || band === AGE_BANDS.UNKNOWN,
    restricted: band === AGE_BANDS.UNDER_MINIMUM || revoked,
    consentRevoked: revoked,
    signals: (signals || []).map((s) => ({ source: s.source, status: s.status, band: bandFromSignal(s) })),
  };
}
