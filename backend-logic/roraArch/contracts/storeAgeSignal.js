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
 *   - VERIFICATION_REQUIRED (Play: the store must verify the age first) is
 *     never an age value: it adds no band, and it keeps minor protections on
 *     even over an adult birthday until the store shares an age;
 *   - a significant change PENDING or DECLINED by the parent is carried as is
 *     (never an age), for the significant-change notification flow.
 *
 * Google Play Age Signals, pinned to 0.0.4 (com.google.android.play:age-signals:0.0.4,
 * documentation read 29 Oct 2026): see playAgeSignalsToWire() below. Play's
 * installId is the ONLY provider correlation kept: Android rows only, the
 * latest per account, used solely to match Play's revoked-app-approval list.
 */
export const ADULT_AGE = 18;
export const AGE_BANDS = Object.freeze({ UNDER_MINIMUM: "under_16", MINOR: "16_17", ADULT: "adult", UNKNOWN: "unknown" });
const BAND_RANK = Object.freeze({ under_16: 0, "16_17": 1, adult: 2 });

const bound = z.number().int().min(0).max(130).nullable().optional();
/** Play's installId: "Alphanumeric" per the 0.0.4 documentation; bounded and character-limited here. */
export const PLAY_INSTALL_ID = /^[A-Za-z0-9._:-]{1,128}$/;
/** Play ageRangeSource tier -> the contract's provenance. */
export const PROVENANCE_BY_TIER = Object.freeze({ TIER_A: "self_declared", TIER_B: "guardian_declared", TIER_C: "verified", TIER_D: "verified" });
export const storeAgeSignalSchema = z.object({
  platform: z.enum(["ios", "android"]),
  source: z.enum(["apple_declared_age_range", "google_play_age_signals"]),
  status: z.enum(["shared", "declined", "verification_required", "unavailable", "error"]),
  lowerBound: bound,
  upperBound: bound,
  provenance: z.enum(["self_declared", "guardian_declared", "verified", "unknown"]).nullable().optional(),
  consentStatus: z.enum(["not_required", "granted", "pending", "revoked", "unknown"]).nullable().optional(),
  observedAt: z.string().datetime({ offset: true }),
  appVersion: z.string().max(40).optional(),
  // Google Play Age Signals 0.0.4 (Android only).
  ageRangeSource: z.enum(["TIER_A", "TIER_B", "TIER_C", "TIER_D"]).nullable().optional(),
  significantChangeStatus: z.enum(["approved", "pending", "declined"]).nullable().optional(),
  significantChangeApprovalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  installId: z.string().regex(PLAY_INSTALL_ID).nullable().optional(),
}).strict().superRefine((value, ctx) => {
  const playFields = ["ageRangeSource", "significantChangeStatus", "significantChangeApprovalDate", "installId"];
  if (value.platform !== "android" && playFields.some((f) => value[f] != null)) ctx.addIssue({ code: "custom", message: "Play Age Signals fields are android only" });
  if (value.ageRangeSource != null && value.provenance != null && value.provenance !== PROVENANCE_BY_TIER[value.ageRangeSource]) {
    ctx.addIssue({ code: "custom", message: "provenance must match ageRangeSource" });
  }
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
  const verificationRequired = (signals || []).some((s) => s?.status === "verification_required");
  return {
    band,
    decidedBy: lowest ? lowest.source : null,
    refused: band === AGE_BANDS.UNDER_MINIMUM,
    // Unknown is treated as protected, exactly like a missing birthday today;
    // so is an adult birthday the store still has to verify.
    minorMode: band === AGE_BANDS.MINOR || band === AGE_BANDS.UNKNOWN || (band === AGE_BANDS.ADULT && verificationRequired),
    restricted: band === AGE_BANDS.UNDER_MINIMUM || revoked,
    consentRevoked: revoked,
    verificationRequired,
    significantChangeBlocked: (signals || []).some((s) => s?.significantChangeStatus === "pending" || s?.significantChangeStatus === "declined"),
    signals: (signals || []).map((s) => ({ source: s.source, status: s.status, band: bandFromSignal(s) })),
  };
}

/**
 * The reference mapping from Google Play Age Signals 0.0.4 to the wire signal
 * (android implements the same in its bridge; fixtures in the contract JSON):
 *   requestAgeSignalsAccess().ageSignalsStatus():
 *     SHARED                -> checkAgeSignals(): status "shared", bounds = ageLower/ageUpper
 *                              (both null: shared, no band), ageRangeSource and its provenance,
 *                              significant change, installId;
 *     NOT_SHARED            -> "declined" (declined, parent rejected, "Never share", ineligible);
 *     VERIFICATION_REQUIRED -> "verification_required" (never an age value);
 *   AgeSignalsException     -> "error"; no Play Store / API unavailable -> "unavailable".
 */
export function playAgeSignalsToWire({ accessStatus = null, result = null, error = null, observedAt, appVersion } = {}) {
  const base = { platform: "android", source: "google_play_age_signals", observedAt, ...(appVersion ? { appVersion } : {}) };
  if (error) return { ...base, status: "error" };
  if (accessStatus === "NOT_SHARED") return { ...base, status: "declined" };
  if (accessStatus === "VERIFICATION_REQUIRED") return { ...base, status: "verification_required" };
  if (accessStatus !== "SHARED" || !result) return { ...base, status: "unavailable" };
  const tier = result.ageRangeSource ?? null;
  const change = typeof result.significantChangeStatus === "string" ? result.significantChangeStatus.toLowerCase() : null;
  return {
    ...base,
    status: "shared",
    lowerBound: result.ageLower ?? null,
    upperBound: result.ageUpper ?? null,
    ageRangeSource: tier,
    provenance: tier ? PROVENANCE_BY_TIER[tier] : null,
    significantChangeStatus: change,
    significantChangeApprovalDate: result.significantChangeApprovalDate ?? null,
    installId: result.installId ?? null,
  };
}
