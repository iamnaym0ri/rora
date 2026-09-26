/**
 * Apple identity contract — verifying a Sign in with Apple `id_token`.
 *
 * Google and Discord hand us an access token and we then ASK them who the
 * person is. Apple does not work that way: the token endpoint returns an
 * `id_token`, a signed JWT, and that token IS the answer. There is no
 * "userinfo" call to make. So the entire trust boundary for Apple sign-in
 * lives in this file — if the verification here is wrong, anybody who can
 * mint a JWT can sign in as anybody.
 *
 * Because of that the module is deliberately:
 *
 *   - Dependency-light. It uses only `node:crypto`. `jsonwebtoken` and `jose`
 *     are NOT dependencies of this backend (checked against package.json), and
 *     an auth-critical path is the worst possible place to add a new one.
 *   - Injectable. The clock, the fetch function and the key store are all
 *     parameters, so the test suite signs real JWTs with a real key and runs
 *     them through the real verification code rather than mocking past it.
 *   - Loud about WHY. Every refusal is a named reason, never a bare `false`.
 *     "This did not verify" is unactionable in a log at 3am; "issuer_mismatch"
 *     is a sentence.
 *
 * What it does NOT do: it never fetches a profile, never touches the database
 * and never decides what a Rora account is. Turning a verified identity into
 * the shared OAuth profile shape is `extractAppleProfile` in oauthContracts.js.
 */

import { createPublicKey, verify as verifySignature, timingSafeEqual } from "node:crypto";

/** Apple's issuer. Compared EXACTLY — no prefix match, no trailing slash. */
export const APPLE_ISSUER = "https://appleid.apple.com";

/** Apple's JWKS endpoint. Public, unauthenticated, rotated without notice. */
export const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

/**
 * Every way verification can refuse.
 *
 * These are internal diagnostics, not user-facing copy — the route maps the
 * whole family onto one `oauth_identity_unverified` code so we never leak the
 * shape of our checks to an attacker probing the callback.
 */
export const APPLE_IDENTITY_REASONS = Object.freeze({
  TOKEN_MISSING: "token_missing",
  TOKEN_MALFORMED: "token_malformed",
  HEADER_MALFORMED: "header_malformed",
  PAYLOAD_MALFORMED: "payload_malformed",
  ALGORITHM_UNSUPPORTED: "algorithm_unsupported",
  KEY_ID_MISSING: "key_id_missing",
  AUDIENCE_NOT_CONFIGURED: "audience_not_configured",
  JWKS_UNAVAILABLE: "jwks_unavailable",
  JWKS_MALFORMED: "jwks_malformed",
  SIGNING_KEY_UNKNOWN: "signing_key_unknown",
  SIGNING_KEY_UNUSABLE: "signing_key_unusable",
  SIGNATURE_INVALID: "signature_invalid",
  ISSUER_MISMATCH: "issuer_mismatch",
  AUDIENCE_MISMATCH: "audience_mismatch",
  EXPIRY_MISSING: "expiry_missing",
  TOKEN_EXPIRED: "token_expired",
  ISSUED_AT_MISSING: "issued_at_missing",
  ISSUED_AT_IN_FUTURE: "issued_at_in_future",
  ISSUED_AT_TOO_OLD: "issued_at_too_old",
  NONCE_MISSING: "nonce_missing",
  NONCE_MISMATCH: "nonce_mismatch",
  SUBJECT_MISSING: "subject_missing",
});

/**
 * A refusal with a name on it.
 *
 * `name` is "AppleIdentityError" so the route classifier can recognise the
 * whole family without importing this module into mainController's hot path.
 */
export class AppleIdentityError extends Error {
  constructor(reason, message, details = {}) {
    super(message || `Apple identity verification failed: ${reason}`);
    this.name = "AppleIdentityError";
    this.reason = reason;
    this.details = details;
  }
}

const fail = (reason, message, details) => {
  throw new AppleIdentityError(reason, message, details);
};

// ─── Defaults ────────────────────────────────────────────────────────
//
// All bounded. An unbounded cache means a rotated-out key is trusted forever;
// an unbounded fetch means one slow Apple response pins a request handler.

/** How long a successful JWKS fetch is reused. Apple rotates on its own clock. */
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/** Hard ceiling on the JWKS request. A sign-in must not hang on Apple. */
const DEFAULT_FETCH_TIMEOUT_MS = 5_000;

/**
 * The shortest gap between two refreshes triggered by an unknown `kid`.
 *
 * Without it, a stream of tokens carrying a junk `kid` — which costs an
 * attacker nothing to generate — turns into a stream of requests to Apple from
 * our IP. With it, the first one refreshes and the rest are refused from cache.
 */
const DEFAULT_REFRESH_COOLDOWN_MS = 60_000;

/** Tolerance for the usual few seconds of drift between our clock and Apple's. */
const DEFAULT_CLOCK_SKEW_SEC = 60;

/**
 * How stale an `iat` may be. Apple's id_tokens are minted during the token
 * exchange, seconds before we see them. Ten minutes is generous; anything older
 * arriving at our callback is a replay, not a slow network.
 */
const DEFAULT_MAX_IAT_AGE_SEC = 10 * 60;

/** Refuse absurd inputs before doing any work. A real id_token is ~1KB. */
const MAX_TOKEN_BYTES = 8 * 1024;

/** A JWKS document with more keys than this is not Apple's. */
const MAX_JWKS_KEYS = 32;

// ─── Small helpers ───────────────────────────────────────────────────

function base64UrlToBuffer(segment) {
  // Buffer's base64 decoder is lenient, so round-trip to prove the input was
  // genuinely base64url. A lenient decode would let a mutated token through
  // the STRUCTURAL checks (the signature check would still catch it, but a
  // malformed token should be named malformed).
  const value = String(segment || "");
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const buf = Buffer.from(value, "base64url");
  if (buf.length === 0) return null;
  return buf;
}

function decodeJsonSegment(segment, reason) {
  const buf = base64UrlToBuffer(segment);
  if (!buf) fail(reason, "Token segment is not valid base64url");
  let parsed;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    fail(reason, "Token segment is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    fail(reason, "Token segment is not a JSON object");
  }
  return parsed;
}

/**
 * Apple is inconsistent about JSON types on these two claims: `email_verified`
 * and `is_private_email` have historically arrived as booleans AND as the
 * strings "true"/"false", depending on the endpoint and the year. Treating the
 * string "false" as truthy would mark an unverified address verified, so both
 * spellings are handled explicitly and everything else is false.
 */
function appleBoolean(value) {
  if (value === true || value === false) return value;
  const clean = String(value ?? "").trim().toLowerCase();
  if (clean === "true") return true;
  return false;
}

function constantTimeEquals(a, b) {
  const left = Buffer.from(String(a ?? ""), "utf8");
  const right = Buffer.from(String(b ?? ""), "utf8");
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

// ─── JWKS key store ──────────────────────────────────────────────────

/**
 * Apple's public keys, cached.
 *
 * Three properties matter and each one is a bug somebody has shipped:
 *
 *   1. A failed fetch is NEVER recorded as a successful one. If the cache
 *      timestamp advanced on failure, an Apple outage would be remembered as
 *      "we have no keys, and we checked recently" — and every sign-in for the
 *      next TTL would fail even after Apple came back.
 *   2. An unknown `kid` forces a refresh. Apple rotates signing keys without
 *      announcing it; a store that only refreshed on TTL would reject every
 *      token for up to a full TTL after a rotation.
 *   3. Concurrent misses share one fetch. Otherwise a rotation turns every
 *      in-flight sign-in into its own request to Apple at the same instant.
 */
export function createAppleKeyStore(options = {}) {
  const keysUrl = String(options.keysUrl || APPLE_KEYS_URL);
  const cacheTtlMs = Number(options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS);
  const timeoutMs = Number(options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS);
  const refreshCooldownMs = Number(options.refreshCooldownMs ?? DEFAULT_REFRESH_COOLDOWN_MS);
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const fetchImpl = typeof options.fetchImpl === "function"
    ? options.fetchImpl
    : (...args) => globalThis.fetch(...args);

  /** kid -> JWK. Replaced wholesale on a successful fetch, never merged. */
  let keys = new Map();
  /** When the CURRENT contents of `keys` were fetched. 0 means "never". */
  let fetchedAt = 0;
  /** When we last ATTEMPTED a fetch, success or not — this is the throttle. */
  let attemptedAt = 0;
  let inFlight = null;

  function parseJwks(body) {
    if (!body || typeof body !== "object" || !Array.isArray(body.keys)) {
      fail(APPLE_IDENTITY_REASONS.JWKS_MALFORMED, "Apple JWKS response has no key array");
    }
    if (body.keys.length === 0 || body.keys.length > MAX_JWKS_KEYS) {
      fail(APPLE_IDENTITY_REASONS.JWKS_MALFORMED, `Apple JWKS returned ${body.keys.length} keys`);
    }
    const next = new Map();
    for (const jwk of body.keys) {
      if (!jwk || typeof jwk !== "object") continue;
      // Only RSA signing keys are usable for RS256. Anything else in the
      // document is ignored rather than rejected, so a future key type Apple
      // adds alongside the RSA ones cannot break sign-in.
      if (jwk.kty !== "RSA") continue;
      if (jwk.use && jwk.use !== "sig") continue;
      if (jwk.alg && jwk.alg !== "RS256") continue;
      const kid = String(jwk.kid || "").trim();
      if (!kid || !jwk.n || !jwk.e) continue;
      next.set(kid, Object.freeze({ kty: "RSA", kid, n: String(jwk.n), e: String(jwk.e), alg: "RS256", use: "sig" }));
    }
    if (next.size === 0) {
      fail(APPLE_IDENTITY_REASONS.JWKS_MALFORMED, "Apple JWKS contained no usable RSA signing key");
    }
    return next;
  }

  async function fetchKeys() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
    try {
      const response = await fetchImpl(keysUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!response || response.ok !== true) {
        fail(
          APPLE_IDENTITY_REASONS.JWKS_UNAVAILABLE,
          `Apple JWKS request returned ${response?.status ?? "no response"}`,
          { status: response?.status ?? null },
        );
      }
      return parseJwks(await response.json());
    } catch (err) {
      if (err instanceof AppleIdentityError) throw err;
      fail(
        APPLE_IDENTITY_REASONS.JWKS_UNAVAILABLE,
        `Apple JWKS request failed: ${err?.name || "Error"}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function refresh() {
    if (inFlight) return inFlight;
    // `attemptedAt` moves BEFORE the await, so a burst of unknown-kid tokens
    // arriving together cannot each schedule their own fetch.
    attemptedAt = now();
    inFlight = (async () => {
      const next = await fetchKeys();
      // Both of these only run on success. This is the "never cache a failure
      // as a success" rule: a throw above leaves `keys` and `fetchedAt`
      // exactly as they were.
      keys = next;
      fetchedAt = now();
      return next;
    })();
    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  return {
    /**
     * Resolve a `kid` to a JWK, refreshing if we have to.
     *
     * Throws AppleIdentityError(JWKS_UNAVAILABLE) if Apple cannot be reached
     * and we hold no usable key, or SIGNING_KEY_UNKNOWN if Apple answered and
     * the key genuinely is not theirs.
     */
    async get(kid) {
      const wanted = String(kid || "").trim();
      if (!wanted) fail(APPLE_IDENTITY_REASONS.KEY_ID_MISSING, "Token header carries no kid");

      const fresh = fetchedAt > 0 && (now() - fetchedAt) < cacheTtlMs;
      if (fresh && keys.has(wanted)) return keys.get(wanted);

      // A miss on a FRESH cache is the rotation case. Refresh, but not more
      // often than the cooldown, or an attacker picks our outbound rate.
      if (fresh && !keys.has(wanted) && (now() - attemptedAt) < refreshCooldownMs) {
        fail(
          APPLE_IDENTITY_REASONS.SIGNING_KEY_UNKNOWN,
          "Token was signed with a key Apple does not currently publish",
          { kid: wanted, refreshed: false },
        );
      }

      try {
        await refresh();
      } catch (err) {
        // Apple is unreachable. If we still hold that key from an earlier
        // fetch, use it: an RSA public key does not become wrong because the
        // JWKS endpoint is down, and failing every sign-in during an Apple
        // blip is the worse outcome. If we do not hold it, refuse.
        if (keys.has(wanted)) return keys.get(wanted);
        throw err;
      }

      const jwk = keys.get(wanted);
      if (!jwk) {
        fail(
          APPLE_IDENTITY_REASONS.SIGNING_KEY_UNKNOWN,
          "Token was signed with a key Apple does not publish",
          { kid: wanted, refreshed: true },
        );
      }
      return jwk;
    },

    /** Drop everything. Used by tests and by the operator tooling. */
    reset() {
      keys = new Map();
      fetchedAt = 0;
      attemptedAt = 0;
      inFlight = null;
    },

    /** Observability only — never a decision input. */
    stats() {
      return { kids: [...keys.keys()], fetchedAt, attemptedAt, cacheTtlMs };
    },
  };
}

/** The process-wide store. Every request shares one cache and one in-flight fetch. */
export const appleKeyStore = createAppleKeyStore();

// ─── Verification ────────────────────────────────────────────────────

/**
 * Verify an Apple `id_token` and return the identity it asserts.
 *
 * @param {string} token                 the raw compact JWS from Apple
 * @param {object} options
 * @param {string|string[]} options.audience   the configured client id(s); `aud` must be one
 * @param {string} [options.expectedNonce]     the nonce we sent on the authorize request
 * @param {boolean} [options.requireNonce]     defaults to true when expectedNonce is given
 * @param {object} [options.keyStore]          defaults to the shared store
 * @param {function} [options.now]             injected clock, ms since epoch
 * @param {number} [options.clockSkewSec]
 * @param {number} [options.maxIatAgeSec]
 * @param {string} [options.issuer]
 *
 * @returns {Promise<{
 *   provider: "apple", subject: string, email: string|null, emailVerified: boolean,
 *   isPrivateEmail: boolean, nonceChecked: boolean, audience: string, issuer: string,
 *   issuedAt: string, expiresAt: string, authTime: string|null, realUserStatus: number|null,
 *   claims: object
 * }>}
 * @throws {AppleIdentityError} always with a named `reason`
 */
export async function verifyAppleIdToken(token, options = {}) {
  const raw = typeof token === "string" ? token.trim() : "";
  if (!raw) fail(APPLE_IDENTITY_REASONS.TOKEN_MISSING, "No id_token was supplied");
  if (Buffer.byteLength(raw, "utf8") > MAX_TOKEN_BYTES) {
    fail(APPLE_IDENTITY_REASONS.TOKEN_MALFORMED, "id_token is implausibly large");
  }

  const audiences = (Array.isArray(options.audience) ? options.audience : [options.audience])
    .map((a) => String(a || "").trim())
    .filter(Boolean);
  if (audiences.length === 0) {
    // Fail closed. An empty audience list must never be read as "accept any" —
    // that would turn a missing environment variable into an open door.
    fail(APPLE_IDENTITY_REASONS.AUDIENCE_NOT_CONFIGURED, "No Apple client id is configured to check aud against");
  }

  const parts = raw.split(".");
  if (parts.length !== 3) {
    fail(APPLE_IDENTITY_REASONS.TOKEN_MALFORMED, `Expected 3 JWS segments, got ${parts.length}`);
  }
  const [headerSegment, payloadSegment, signatureSegment] = parts;

  const header = decodeJsonSegment(headerSegment, APPLE_IDENTITY_REASONS.HEADER_MALFORMED);
  // RS256 only, and checked BEFORE anything else touches the signature. This is
  // the `alg: "none"` / algorithm-confusion guard: we never let the token
  // choose how it is verified.
  if (header.alg !== "RS256") {
    fail(APPLE_IDENTITY_REASONS.ALGORITHM_UNSUPPORTED, `Unsupported alg "${header.alg}"; only RS256 is accepted`);
  }
  const kid = String(header.kid || "").trim();
  if (!kid) fail(APPLE_IDENTITY_REASONS.KEY_ID_MISSING, "Token header carries no kid");

  const keyStore = options.keyStore || appleKeyStore;
  const jwk = await keyStore.get(kid);

  let publicKey;
  try {
    publicKey = createPublicKey({ key: jwk, format: "jwk" });
  } catch (err) {
    fail(APPLE_IDENTITY_REASONS.SIGNING_KEY_UNUSABLE, `Apple JWK ${kid} could not be imported: ${err?.message || "unknown"}`);
  }

  const signature = base64UrlToBuffer(signatureSegment);
  if (!signature) fail(APPLE_IDENTITY_REASONS.TOKEN_MALFORMED, "Signature segment is not valid base64url");

  // Signature FIRST, claims second. Reading claims out of an unverified token
  // and acting on them is how a "verified" email that nobody signed ends up in
  // an account row.
  const signingInput = Buffer.from(`${headerSegment}.${payloadSegment}`, "ascii");
  let signatureOk = false;
  try {
    signatureOk = verifySignature("sha256", signingInput, publicKey, signature);
  } catch {
    signatureOk = false;
  }
  if (!signatureOk) {
    fail(APPLE_IDENTITY_REASONS.SIGNATURE_INVALID, "id_token signature does not verify against Apple's key");
  }

  const claims = decodeJsonSegment(payloadSegment, APPLE_IDENTITY_REASONS.PAYLOAD_MALFORMED);

  const issuer = String(options.issuer || APPLE_ISSUER);
  if (String(claims.iss || "") !== issuer) {
    fail(APPLE_IDENTITY_REASONS.ISSUER_MISMATCH, `Expected iss "${issuer}", got "${claims.iss}"`);
  }

  // `aud` may be a string or an array per RFC 7519. Apple sends a string, but
  // accepting only a string would be a latent break if that ever changes.
  const tokenAudiences = (Array.isArray(claims.aud) ? claims.aud : [claims.aud])
    .map((a) => String(a || "").trim())
    .filter(Boolean);
  const matchedAudience = tokenAudiences.find((a) => audiences.includes(a));
  if (!matchedAudience) {
    fail(APPLE_IDENTITY_REASONS.AUDIENCE_MISMATCH, "id_token aud is not this application's client id");
  }

  const nowMs = typeof options.now === "function" ? Number(options.now()) : Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const skewSec = Math.max(0, Number(options.clockSkewSec ?? DEFAULT_CLOCK_SKEW_SEC));
  const maxIatAgeSec = Math.max(60, Number(options.maxIatAgeSec ?? DEFAULT_MAX_IAT_AGE_SEC));

  const exp = Number(claims.exp);
  if (!Number.isFinite(exp)) fail(APPLE_IDENTITY_REASONS.EXPIRY_MISSING, "id_token has no usable exp");
  if (nowSec > exp + skewSec) {
    fail(APPLE_IDENTITY_REASONS.TOKEN_EXPIRED, `id_token expired at ${new Date(exp * 1000).toISOString()}`);
  }

  const iat = Number(claims.iat);
  if (!Number.isFinite(iat)) fail(APPLE_IDENTITY_REASONS.ISSUED_AT_MISSING, "id_token has no usable iat");
  if (iat > nowSec + skewSec) {
    fail(APPLE_IDENTITY_REASONS.ISSUED_AT_IN_FUTURE, "id_token claims to have been issued in the future");
  }
  if (nowSec - iat > maxIatAgeSec + skewSec) {
    // An id_token that verifies but is an hour old did not come from the
    // exchange we just performed — it came from somewhere it was stored.
    fail(APPLE_IDENTITY_REASONS.ISSUED_AT_TOO_OLD, "id_token is too old to belong to this sign-in");
  }

  const expectedNonce = String(options.expectedNonce || "").trim();
  const requireNonce = options.requireNonce ?? Boolean(expectedNonce);
  let nonceChecked = false;
  if (requireNonce) {
    if (!expectedNonce) {
      fail(APPLE_IDENTITY_REASONS.NONCE_MISSING, "A nonce check was required but none was supplied to verify against");
    }
    const tokenNonce = String(claims.nonce || "").trim();
    if (!tokenNonce) {
      // We asked for a nonce and Apple returned a token without one. That is
      // either a replayed token from a nonce-less request or a substitution.
      fail(APPLE_IDENTITY_REASONS.NONCE_MISSING, "id_token carries no nonce although one was requested");
    }
    if (!constantTimeEquals(tokenNonce, expectedNonce)) {
      fail(APPLE_IDENTITY_REASONS.NONCE_MISMATCH, "id_token nonce does not match the one issued for this sign-in");
    }
    nonceChecked = true;
  }

  const subject = String(claims.sub || "").trim();
  if (!subject) {
    // `sub` is the ONLY stable Apple identifier. An email can change and a
    // relay address can be disabled; without `sub` there is no account to find.
    fail(APPLE_IDENTITY_REASONS.SUBJECT_MISSING, "id_token has no sub");
  }

  const email = String(claims.email || "").trim().toLowerCase() || null;

  return Object.freeze({
    provider: "apple",
    subject,
    email,
    // Apple only ever sends an address it controls or has verified, but we
    // still report what the token SAYS rather than assuming true.
    emailVerified: email ? appleBoolean(claims.email_verified) : false,
    isPrivateEmail: appleBoolean(claims.is_private_email),
    nonceChecked,
    audience: matchedAudience,
    issuer,
    issuedAt: new Date(iat * 1000).toISOString(),
    expiresAt: new Date(exp * 1000).toISOString(),
    authTime: Number.isFinite(Number(claims.auth_time))
      ? new Date(Number(claims.auth_time) * 1000).toISOString()
      : null,
    // 0 = unsupported, 1 = unknown, 2 = likely real. Apple only populates this
    // for native app flows; recorded, never acted on.
    realUserStatus: Number.isFinite(Number(claims.real_user_status))
      ? Number(claims.real_user_status)
      : null,
    claims: Object.freeze({ ...claims }),
  });
}
