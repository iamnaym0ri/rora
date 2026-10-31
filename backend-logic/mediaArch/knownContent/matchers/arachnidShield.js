// ARACHNID SHIELD MATCHER (Canadian Centre for Child Protection, Project Arachnid)
// ============================================================================
// Sources read for this adapter (no endpoint, field or semantic is guessed):
//   - API: the live OpenAPI document at https://shield.projectarachnid.com/openapi.json,
//     "Arachnid Shield API" version 1.1.0 (sha256 b1940f89b3c87d54…, read 28 Oct 2026);
//   - SDKs: CdnCentreForChildProtection/arachnid-shield-sdk-ts 1.0.0-rc @ 37c633fb
//     and arachnid-shield-sdk-python 0.2.2 @ 3dc3b198.
//
// The request: POST {base}/v1/media/ with the raw bytes as the body (no form
// encoding), Content-Type = the media MIME (image/* or video/*), HTTP Basic auth
// with the account's username and password. The answer is ScannedMedia:
//   { size_bytes, sha1_base32, sha256_hex,
//     classification: "csam" | "harmful-abusive-material" | "test" | "no-known-match",
//     match_type: "exact" | "near" | null,
//     near_match_details: [{ timestamp, sha1_base32, sha256_hex, classification }] }
// Errors are 4xx/5xx with { detail }. Videos are classified by their frames.
//
// Reading of the answer (fail closed, stricter than the SDK's `is_match`):
//   - "no-known-match"                      → no_match
//   - "test"                                → match, flagged as the vendor's test class
//   - any other non-empty classification    → match (the SDK treats every value
//                                             except no-known-match as a match, and
//                                             the vendor says more may be added)
//   - a missing or null classification, a non-2xx answer, a body that is not
//     ScannedMedia, a timeout or a network failure → error (the stage holds).
//
// Rate limits: neither SDK nor the OpenAPI document publishes a limit. A 429 is
// retried after its Retry-After (bounded); the limits on the account are an
// owner-supplied fact (Arachnid portal).
//
// The credentials are read from the environment at construction, sent only in
// the Authorization header, and never logged, returned or put in an error.
import { MATCH_STATUS, KNOWN_CONTENT_ENV } from "../contract.js";
import { boundedTimeoutMs } from "../../../shared/boundedFetch.js";

export const ARACHNID_SHIELD_ID = "arachnid_shield";
export const ARACHNID_SHIELD_DEFAULT_URL = "https://shield.projectarachnid.com/";
export const ARACHNID_SHIELD_API_VERSION = "1.1.0";
export const ARACHNID_SHIELD_SDK_REFS = Object.freeze({
  ts: "arachnid-shield-sdk-ts 1.0.0-rc @ 37c633fbf9f23df507b511323c8dc6cc6a4db863",
  python: "arachnid-shield-sdk-python 0.2.2 @ 3dc3b19870c655c32faa9465b30e2e36ccded67a",
});

const NO_KNOWN_MATCH = "no-known-match";
const TEST_CLASSIFICATION = "test";
const RETRY_DELAYS_MS = Object.freeze([250, 750]);
const MAX_RETRY_AFTER_MS = 2000;

function configured(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/** Shield base URL: https only, origin form, so credentials can never go to plain http. */
export function shieldBaseUrl(raw) {
  const value = configured(raw) ? raw.trim() : ARACHNID_SHIELD_DEFAULT_URL;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return `${url.origin}/`;
}

function retryAfterMs(header) {
  if (header == null) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(String(header));
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The parts of a ScannedMedia answer the evidence and the case keep (no URLs, no bytes). */
function matchRefFrom(body, { test }) {
  const near = Array.isArray(body.near_match_details) ? body.near_match_details : [];
  return {
    classification: String(body.classification),
    matchType: body.match_type == null ? null : String(body.match_type),
    test,
    scannedSha256: typeof body.sha256_hex === "string" ? body.sha256_hex.toLowerCase() : null,
    scannedSha1Base32: typeof body.sha1_base32 === "string" ? body.sha1_base32 : null,
    sizeBytes: Number.isSafeInteger(body.size_bytes) ? body.size_bytes : null,
    nearMatches: near.slice(0, 20).map((m) => ({
      sha256: typeof m?.sha256_hex === "string" ? m.sha256_hex.toLowerCase() : null,
      sha1Base32: typeof m?.sha1_base32 === "string" ? m.sha1_base32 : null,
      classification: m?.classification == null ? null : String(m.classification),
      timestamp: Number.isFinite(Number(m?.timestamp)) ? Number(m.timestamp) : null,
    })),
  };
}

/** Classify a parsed 2xx body. Exported for the contract tests. */
export function interpretScannedMedia(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { status: MATCH_STATUS.ERROR, reason: "response_not_scanned_media" };
  if (typeof body.sha256_hex !== "string" || typeof body.sha1_base32 !== "string") {
    return { status: MATCH_STATUS.ERROR, reason: "response_not_scanned_media" };
  }
  const classification = body.classification;
  if (typeof classification !== "string" || !classification.trim()) return { status: MATCH_STATUS.ERROR, reason: "classification_missing" };
  if (classification === NO_KNOWN_MATCH) return { status: MATCH_STATUS.NO_MATCH };
  return { status: MATCH_STATUS.MATCH, matchRef: matchRefFrom(body, { test: classification === TEST_CLASSIFICATION }) };
}

function trimmed(value) {
  return typeof value === "string" ? value.trim() : value;
}

/**
 * Build the Shield matcher from the environment. `enabled` is true only when
 * both credentials are present and the base URL is a valid https origin.
 * `fetchImpl` and `sleepImpl` are injected by tests; production uses the
 * runtime's fetch.
 */
export function createArachnidShieldMatcher({ env = process.env, fetchImpl = globalThis.fetch, sleepImpl = sleep } = {}) {
  // Trimmed (#1235): a value pasted into the dashboard with a trailing space
  // or newline made every scan answer http_401. Never logged.
  const username = trimmed(env[KNOWN_CONTENT_ENV.SHIELD_USERNAME]);
  const password = trimmed(env[KNOWN_CONTENT_ENV.SHIELD_PASSWORD]);
  const base = shieldBaseUrl(env[KNOWN_CONTENT_ENV.SHIELD_URL]);
  const timeoutMs = boundedTimeoutMs(env[KNOWN_CONTENT_ENV.SHIELD_TIMEOUT_MS], 15_000, { minMs: 2_000, maxMs: 60_000 });
  const enabled = configured(username) && configured(password) && Boolean(base) && typeof fetchImpl === "function";
  const authorization = enabled
    ? `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`
    : null;
  const endpoint = base ? new URL("v1/media/", base).toString() : null;

  async function attempt(bytes, mime) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { Authorization: authorization, "Content-Type": mime, Accept: "application/json" },
        body: bytes,
        signal: controller.signal,
        redirect: "error",
      });
      if (response.status === 429) {
        return { retry: true, reason: "rate_limited", waitMs: retryAfterMs(response.headers?.get?.("retry-after")) };
      }
      if (response.status >= 500) return { retry: true, reason: `http_${response.status}` };
      if (!response.ok) return { final: { status: MATCH_STATUS.ERROR, reason: `http_${response.status}` } };
      let body;
      try { body = await response.json(); } catch { return { final: { status: MATCH_STATUS.ERROR, reason: "response_not_json" } }; }
      return { final: interpretScannedMedia(body) };
    } catch (error) {
      return { retry: true, reason: error?.name === "AbortError" ? "timeout" : "network_error" };
    } finally {
      clearTimeout(timer);
    }
  }

  return Object.freeze({
    id: ARACHNID_SHIELD_ID,
    enabled,
    apiVersion: ARACHNID_SHIELD_API_VERSION,
    async match(bytes, context = {}) {
      const started = Date.now();
      const done = (result, attempts) => ({
        ...result,
        provider: ARACHNID_SHIELD_ID,
        attempts,
        latencyMs: Date.now() - started,
        ...(result.status === MATCH_STATUS.MATCH ? {} : { matchRef: null }),
      });
      if (!enabled) return done({ status: MATCH_STATUS.ERROR, reason: "not_configured" }, 0);
      if (!Buffer.isBuffer(bytes) || !bytes.length) return done({ status: MATCH_STATUS.ERROR, reason: "no_bytes" }, 0);
      const mime = String(context.mime || "").toLowerCase();
      if (!/^(image|video)\/[a-z0-9.+-]+$/.test(mime)) return done({ status: MATCH_STATUS.ERROR, reason: "mime_not_scannable" }, 0);

      let last = "unknown";
      let attempts = 0;
      for (let i = 0; i <= RETRY_DELAYS_MS.length; i++) {
        const outcome = await attempt(bytes, mime);
        attempts = i + 1;
        if (outcome.final) return done(outcome.final, attempts);
        last = outcome.reason;
        if (i === RETRY_DELAYS_MS.length) break;
        // A 429 waits its Retry-After when that fits the budget; otherwise the
        // upload holds now instead of keeping the person waiting.
        if (outcome.reason === "rate_limited" && outcome.waitMs != null && outcome.waitMs > MAX_RETRY_AFTER_MS) break;
        await sleepImpl(outcome.reason === "rate_limited" && outcome.waitMs != null ? outcome.waitMs : RETRY_DELAYS_MS[i]);
      }
      return done({ status: MATCH_STATUS.ERROR, reason: last }, attempts);
    },
  });
}
