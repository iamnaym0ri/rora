/**
 * Apple client secret — the one OAuth credential you cannot paste into a
 * dashboard.
 *
 * Google and Discord give you a static client secret string. Apple does not.
 * Apple gives you a `.p8` ES256 private key, a Key ID and a Team ID, and
 * expects you to MINT a short-lived JWT and send that as `client_secret` on
 * every token exchange. Apple caps its lifetime at six months; a secret minted
 * once at boot would therefore expire silently, and the first symptom would be
 * "Sign in with Apple stopped working" with a 400 from the token endpoint and
 * no other clue.
 *
 * So this module mints on demand and re-mints before expiry. The default
 * lifetime is deliberately short (minutes, not months): a secret that leaks
 * from a log or a crash dump is worth almost nothing, and the minting cost is
 * a single ECDSA signature.
 *
 * The minted JWT is a bearer credential for the whole Apple app. It is never
 * logged, never returned in an error message and never put on a response.
 *
 * Uses `node:crypto` only — see the note in appleIdentity.js about not adding
 * a JWT dependency to an auth-critical path.
 */

import { createPrivateKey, sign as signBuffer } from "node:crypto";

/** Apple's token endpoint is the only audience a client secret is valid for. */
export const APPLE_CLIENT_SECRET_AUDIENCE = "https://appleid.apple.com";

/** Apple's own ceiling: 15777000 seconds (six months). We stay far below it. */
export const APPLE_CLIENT_SECRET_MAX_TTL_SEC = 15_777_000;

/** Thirty minutes. Long enough to cover a slow exchange, short enough to be dull if leaked. */
const DEFAULT_TTL_SEC = 30 * 60;

/** Re-mint this long before expiry, so a secret can never expire mid-exchange. */
const DEFAULT_REFRESH_MARGIN_SEC = 60;

export class AppleClientSecretError extends Error {
  constructor(reason, message) {
    super(message || `Apple client secret could not be produced: ${reason}`);
    this.name = "AppleClientSecretError";
    this.reason = reason;
  }
}

const b64url = (input) => Buffer.from(input).toString("base64url");

/**
 * Normalize a private key as it arrives from an environment variable.
 *
 * Every provider's dashboard mangles multi-line secrets differently. Railway
 * and Vercel both accept a literal `\n`, which arrives here as a backslash and
 * an "n" rather than a newline — and `createPrivateKey` then reports a PEM
 * error that says nothing about why. Handling both spellings here is the
 * difference between "works" and an hour of staring at a correct-looking key.
 */
export function normalizeApplePrivateKey(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const unescaped = raw.includes("\\n") ? raw.replace(/\\n/g, "\n") : raw;
  return unescaped.replace(/\r\n/g, "\n").trim();
}

/**
 * A client secret provider that mints on demand and reuses until nearly expired.
 *
 * @param {object} options
 * @param {string} options.teamId          Apple Developer Team ID  (JWT `iss`)
 * @param {string} options.clientId        the Services ID          (JWT `sub`)
 * @param {string} options.keyId           the .p8 Key ID           (JWT header `kid`)
 * @param {string} options.privateKey      the .p8 contents, PEM
 * @param {number} [options.ttlSec]
 * @param {number} [options.refreshMarginSec]
 * @param {function} [options.now]         injected clock, ms since epoch
 * @returns {{ get(): string, expiresAt(): number, reset(): void, mintCount(): number }}
 */
export function createAppleClientSecretProvider(options = {}) {
  const teamId = String(options.teamId || "").trim();
  const clientId = String(options.clientId || "").trim();
  const keyId = String(options.keyId || "").trim();
  const privateKeyPem = normalizeApplePrivateKey(options.privateKey);
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const ttlSec = Math.min(
    APPLE_CLIENT_SECRET_MAX_TTL_SEC,
    Math.max(60, Number(options.ttlSec ?? DEFAULT_TTL_SEC)),
  );
  const refreshMarginSec = Math.max(5, Number(options.refreshMarginSec ?? DEFAULT_REFRESH_MARGIN_SEC));

  if (!teamId) throw new AppleClientSecretError("team_id_missing", "Apple team id is not configured");
  if (!clientId) throw new AppleClientSecretError("client_id_missing", "Apple client id is not configured");
  if (!keyId) throw new AppleClientSecretError("key_id_missing", "Apple key id is not configured");
  if (!privateKeyPem) throw new AppleClientSecretError("private_key_missing", "Apple private key is not configured");

  // Import once, at construction. A malformed key must fail at startup, where
  // somebody is watching, and not on the first person's sign-in.
  let keyObject;
  try {
    keyObject = createPrivateKey(privateKeyPem);
  } catch (err) {
    // Deliberately does NOT echo the key material or the underlying OpenSSL
    // text, which can include fragments of the input.
    throw new AppleClientSecretError("private_key_unreadable", "Apple private key is not a readable PEM private key");
  }
  if (keyObject.asymmetricKeyType !== "ec") {
    throw new AppleClientSecretError(
      "private_key_wrong_type",
      `Apple requires an EC (ES256) key; this one is ${keyObject.asymmetricKeyType}`,
    );
  }

  let cachedSecret = "";
  let cachedExpSec = 0;
  let mints = 0;

  function mint() {
    const issuedAtSec = Math.floor(now() / 1000);
    const expSec = issuedAtSec + ttlSec;

    const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
    const payload = b64url(JSON.stringify({
      iss: teamId,
      iat: issuedAtSec,
      exp: expSec,
      aud: APPLE_CLIENT_SECRET_AUDIENCE,
      sub: clientId,
    }));

    // `dsaEncoding: "ieee-p1363"` is the whole trick. Node's default for ECDSA
    // is DER, and a DER signature in a JWT is simply invalid — Apple answers
    // `invalid_client` with no explanation. JOSE requires the raw r||s pair,
    // which is what ieee-p1363 produces.
    const signature = signBuffer(
      "sha256",
      Buffer.from(`${header}.${payload}`, "ascii"),
      { key: keyObject, dsaEncoding: "ieee-p1363" },
    ).toString("base64url");

    cachedSecret = `${header}.${payload}.${signature}`;
    cachedExpSec = expSec;
    mints += 1;
    return cachedSecret;
  }

  return {
    /** The current secret, minting a fresh one if the old one is near expiry. */
    get() {
      const nowSec = Math.floor(now() / 1000);
      if (cachedSecret && nowSec < cachedExpSec - refreshMarginSec) return cachedSecret;
      return mint();
    },
    /** Unix seconds at which the cached secret stops being valid. 0 if none. */
    expiresAt() {
      return cachedExpSec;
    },
    /** Force the next get() to mint. */
    reset() {
      cachedSecret = "";
      cachedExpSec = 0;
    },
    /** How many times we have minted. Observability only — never logged with the secret. */
    mintCount() {
      return mints;
    },
  };
}
