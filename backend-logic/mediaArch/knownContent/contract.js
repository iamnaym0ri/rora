// KNOWN-CONTENT ADMISSION — the two seams (CHILD-SAFETY-L1, PLATFORM-SWEEP Part 3)
// ============================================================================
// Naming: this stage is "pipeline L1" in the CHILD-SAFETY-L1 brief and D2-L5
// (hash matching) plus the reporting half of D2-L4 in the sweep brief.
//
// Two interfaces, and nothing else crosses between their implementations:
//
//   MATCHER   { id, enabled, match(bytes, context) -> { status, provider, matchRef } }
//             status: "match" | "no_match" | "error". A matcher never throws for
//             a provider failure; it answers "error" and the stage holds.
//   REPORTER  { id, mode, file(caseRecord) -> { state, provider } }
//             The manual CyberTipline reporter answers `report_pending`: a
//             person files the report and records the NCMEC reference.
//
// Matchers, reporters and the nudity check (pipeline L2 / D2-L1, the
// asynchronous Vision job) never import each other; admissionStage.js composes
// matchers and reporters, and L2 keeps running later in the existing
// moderation_media_jobs path.
//
// Fail closed (brief §5): any `match` → match handling; otherwise any `error` →
// hold; only when every enabled matcher answers `no_match` does the upload
// continue. Zero enabled matchers is a hold, never a skip.

export const MATCH_STATUS = Object.freeze({
  MATCH: "match",
  NO_MATCH: "no_match",
  ERROR: "error",
});

const STATUSES = new Set(Object.values(MATCH_STATUS));

/** Environment variable NAMES this stage reads. Values are never logged. */
export const KNOWN_CONTENT_ENV = Object.freeze({
  // Arachnid Shield (names from the official SDK README and the Python SDK's
  // ARACHNID_SHIELD_URL override).
  SHIELD_USERNAME: "ARACHNID_SHIELD_USERNAME",
  SHIELD_PASSWORD: "ARACHNID_SHIELD_PASSWORD",
  SHIELD_URL: "ARACHNID_SHIELD_URL",
  SHIELD_TIMEOUT_MS: "ARACHNID_SHIELD_TIMEOUT_MS",
  // PhotoDNA (round 2.2.6 S-02): OFF unless all three are set (matchers/photoDna.js).
  PHOTODNA_SUBSCRIPTION_KEY: "PHOTODNA_SUBSCRIPTION_KEY",
  PHOTODNA_ENDPOINT: "PHOTODNA_ENDPOINT",
  PHOTODNA_RUNTIME_PINS: "PHOTODNA_RUNTIME_PINS",
  // The owner's RSA public key (PEM). Evidence is sealed to it, so the API can
  // write evidence it can never read back.
  EVIDENCE_PUBLIC_KEY: "RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY",
  // Where the "report required" alert goes (falls back to RORA_MEDIA_ALERT_EMAIL).
  ALERT_EMAIL: "RORA_CHILD_SAFETY_ALERT_EMAIL",
});

/**
 * Media classes a matcher accepts AS UPLOADED (Shield accepts image/* and
 * video/*). Since CS-1 every other scannable type reaches the matchers as
 * extracted images (parts/scanPlan.js decides which types exist).
 */
export const SCANNED_CLASSES = Object.freeze(new Set(["image", "animated_image", "video"]));

export class KnownContentContractError extends Error {
  constructor(message) {
    super(message);
    this.name = "KnownContentContractError";
  }
}

/** Throws unless `matcher` has the matcher shape. Used by the registry and the conformance tests. */
export function assertMatcher(matcher) {
  if (!matcher || typeof matcher !== "object") throw new KnownContentContractError("matcher must be an object");
  if (typeof matcher.id !== "string" || !/^[a-z0-9_.-]{2,40}$/.test(matcher.id)) throw new KnownContentContractError("matcher.id invalid");
  if (typeof matcher.enabled !== "boolean") throw new KnownContentContractError("matcher.enabled must be boolean");
  if (typeof matcher.match !== "function") throw new KnownContentContractError("matcher.match must be a function");
  // Optional (round 2.2.6): the media classes it scans (absent = every class) and a batch form for one upload.
  if (matcher.mediaClasses !== undefined && !(matcher.mediaClasses instanceof Set)) throw new KnownContentContractError("matcher.mediaClasses must be a Set");
  if (matcher.matchMany !== undefined && typeof matcher.matchMany !== "function") throw new KnownContentContractError("matcher.matchMany must be a function");
  return matcher;
}

/** Throws unless `result` is a well-formed matcher answer from `matcher`. */
export function assertMatchResult(result, matcherId) {
  if (!result || typeof result !== "object") throw new KnownContentContractError("match result must be an object");
  if (!STATUSES.has(result.status)) throw new KnownContentContractError(`match status invalid: ${String(result.status)}`);
  if (result.provider !== matcherId) throw new KnownContentContractError("match result provider must equal matcher id");
  if (result.status === MATCH_STATUS.MATCH && (!result.matchRef || typeof result.matchRef !== "object")) {
    throw new KnownContentContractError("a match must carry matchRef");
  }
  return result;
}

export function assertReporter(reporter) {
  if (!reporter || typeof reporter !== "object") throw new KnownContentContractError("reporter must be an object");
  if (typeof reporter.id !== "string" || !reporter.id) throw new KnownContentContractError("reporter.id invalid");
  if (!["manual", "automated"].includes(reporter.mode)) throw new KnownContentContractError("reporter.mode invalid");
  if (typeof reporter.file !== "function") throw new KnownContentContractError("reporter.file must be a function");
  return reporter;
}

/**
 * Aggregate matcher answers (brief §3 coordinator note): any match wins, then
 * any error holds, and only an all-`no_match` answer from at least one enabled
 * matcher continues. A malformed answer counts as an error.
 */
/** Whether `matcher` scans an item of `mediaClass` (round 2.2.6: PhotoDNA scans still images only). */
export function matcherScans(matcher, mediaClass) {
  return !(matcher?.mediaClasses instanceof Set) || matcher.mediaClasses.has(String(mediaClass || ""));
}

export function aggregateMatchResults(results) {
  const list = Array.isArray(results) ? results : [];
  const matches = list.filter((r) => r?.status === MATCH_STATUS.MATCH);
  if (matches.length) return { status: MATCH_STATUS.MATCH, matches, results: list };
  if (!list.length) return { status: MATCH_STATUS.ERROR, reason: "no_enabled_matchers", results: list };
  if (list.some((r) => r?.status !== MATCH_STATUS.NO_MATCH)) return { status: MATCH_STATUS.ERROR, reason: "matcher_error", results: list };
  return { status: MATCH_STATUS.NO_MATCH, results: list };
}
