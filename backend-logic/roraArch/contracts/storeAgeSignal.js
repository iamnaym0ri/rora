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
 *     never an age value: it adds no band, so the self-declared birthday
 *     decides until the store shares an age (release 2.2.17a, owner decision
 *     13 Nov 2026; Privacy Policy r13). An unknown birthday stays protected,
 *     and a parent link still needs a store-verified adult;
 *   - a significant change PENDING or DECLINED by the parent is carried as is
 *     (never an age), for the significant-change notification flow.
 *
 * Google Play Age Signals, pinned to 0.0.4 (com.google.android.play:age-signals:0.0.4,
 * documentation read 29 Oct 2026): see playAgeSignalsToWire() below. Play's
 * installId is the ONLY provider correlation kept: one association per account
 * and installation (account_age_install_ids), used solely to match Play's
 * revoked-app-approval list.
 *
 * Retained protection (the iMac's review of 65d3093d, A): reports are merged
 * into the stored record by mergeAgeSignal(), never written over it. A report
 * with no age evidence keeps what was established; a revocation stays until an
 * operator resolves it; an older or concurrent report cannot weaken a newer
 * one. The one permitted weakening is the transition to adulthood: NEWER store
 * evidence of 18+ replaces a 16-17 (or verification-required) record.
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

/**
 * How much protection a signal establishes: 0 under 16, 1 minor (a 16-17 band,
 * or a store that must verify the age first), 2 adult; null when it carries
 * no age evidence (declined, unavailable, error, or shared without a band).
 */
export const PROTECTION = Object.freeze({ UNDER_MINIMUM: 0, MINOR: 1, ADULT: 2 });
export function protectionRank(signal) {
  if (signal?.status === "verification_required") return PROTECTION.MINOR;
  const band = bandFromSignal(signal);
  return band ? BAND_RANK[band] : null;
}

function rowRank(row) {
  return row ? protectionRank({ status: row.status, lowerBound: row.lower_bound, upperBound: row.upper_bound }) : null;
}

/**
 * The stored record after one report (the account_age_signals columns, without
 * the key and revision). `existing` is the stored row or null.
 *
 * Ordering uses the report's observedAt, never later than its receipt: a
 * future-dated report cannot make itself the newest.
 *   - no evidence (declined, unavailable, error): the evidence is kept; it only
 *     replaces a record that holds no evidence either (and is not older);
 *   - more protective evidence: always taken, whatever its age (restrict only);
 *   - equally protective evidence: taken when not older (it refines bounds);
 *   - less protective evidence: ONLY the transition to adulthood, from a 16-17
 *     or verification-required record, by strictly newer evidence. A record
 *     under 16 is never lifted by a report.
 *   - consent: REVOKED is sticky; a report never clears it (an operator's
 *     resolution does: reset_account_age_signal_v1).
 * received_at, last_report_status and app_version always describe the latest
 * report received.
 */
export function mergeAgeSignal(existing, signal, receivedAt) {
  const received = new Date(receivedAt);
  const observedRaw = new Date(signal.observedAt);
  const observed = (observedRaw > received ? received : observedRaw).toISOString();
  const incomingRank = protectionRank(signal);
  const currentRank = rowRank(existing);
  // getTime(), not Date.parse(): a driver's Date object must keep its milliseconds.
  const storedAt = existing ? new Date(existing.observed_at).getTime() : null;
  const observedAt = new Date(observed).getTime();
  const notOlder = !existing || observedAt >= storedAt;
  const newer = !existing || observedAt > storedAt;
  let takeEvidence;
  if (!existing) takeEvidence = true;
  else if (incomingRank === null) takeEvidence = currentRank === null && notOlder;
  else if (currentRank === null || incomingRank < currentRank) takeEvidence = true;
  else if (incomingRank === currentRank) takeEvidence = notOlder;
  else takeEvidence = currentRank >= PROTECTION.MINOR && newer;
  const revoked = existing?.consent_status === "revoked" || signal.consentStatus === "revoked";
  const evidence = takeEvidence ? {
    status: signal.status,
    lower_bound: signal.lowerBound ?? null,
    upper_bound: signal.upperBound ?? null,
    provenance: signal.provenance ?? null,
    observed_at: observed,
    age_range_source: signal.ageRangeSource ?? null,
    significant_change_status: signal.significantChangeStatus ?? null,
    significant_change_approved_on: signal.significantChangeApprovalDate ?? null,
  } : {
    status: existing.status,
    lower_bound: existing.lower_bound ?? null,
    upper_bound: existing.upper_bound ?? null,
    provenance: existing.provenance ?? null,
    observed_at: new Date(existing.observed_at).toISOString(),
    age_range_source: existing.age_range_source ?? null,
    significant_change_status: existing.significant_change_status ?? null,
    significant_change_approved_on: existing.significant_change_approved_on ?? null,
  };
  return {
    source: signal.source,
    ...evidence,
    consent_status: revoked ? "revoked" : (signal.consentStatus ?? existing?.consent_status ?? null),
    received_at: received.toISOString(),
    last_report_status: signal.status,
    app_version: signal.appVersion ?? existing?.app_version ?? null,
  };
}

/**
 * Whether a signal makes the account MORE protected than its birthday alone
 * (a lower band, minor mode, or a restriction). Sign-up uses it to decide
 * whether losing the signal would lose protection.
 */
export function signalAddsProtection({ birthdayStatus = null, signal }) {
  const without = effectiveAgeStatus({ birthdayStatus, signals: [] });
  const withSignal = effectiveAgeStatus({ birthdayStatus, signals: [signal] });
  const rank = (status) => (status.band in BAND_RANK ? BAND_RANK[status.band] : PROTECTION.MINOR);
  return rank(withSignal) < rank(without) || (withSignal.minorMode && !without.minorMode) || (withSignal.restricted && !without.restricted);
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
    // Unknown is treated as protected, exactly like a missing birthday today.
    // Release 2.2.17a (owner decision 13 Nov 2026, Privacy Policy r13): a store
    // that still has to verify the age has given no age, so an adult birthday
    // decides (before, it kept minor mode on). `verificationRequired` is still
    // reported, and parent eligibility still refuses it.
    minorMode: band === AGE_BANDS.MINOR || band === AGE_BANDS.UNKNOWN,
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
