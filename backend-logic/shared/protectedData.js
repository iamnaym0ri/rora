// PROTECTED DATA — one small cryptographic boundary for the backend.
//
// What this is: authenticated field encryption (AES-256-GCM), keyed blind
// indexes for equality lookup of low-entropy identifiers, and keyed verifiers
// for short codes and tokens. Three independent key FAMILIES (data, index,
// verifier), each with a versioned set of keys and an active write key, so a
// compromise or rotation of one family never touches another, and no purpose
// ever reuses SESSION_SECRET.
//
// What it is NOT: end-to-end encryption. The backend that holds the keys can
// read everything it wrote. It protects data at rest against a reader of the
// database, a copy of a dump, or a stolen volume — not against a compromised
// backend, a leaked key, unauthorized API access or excessive retention.
//
// FORMATS (all bounded, all versioned, all carry the key id):
//
//   ciphertext   v1.<purpose>.<kid>.<base64url( nonce[12] || ct || tag[16] )>
//   blind index  bidx.v1.<purpose>.<kid>.<base64url( HMAC-SHA256(subkey, normalized) )>
//   verifier     vfy.v1.<purpose>.<kid>.<base64url( HMAC-SHA256(subkey, context || 0 || secret) )>
//
// CONTEXT BINDING. Every ciphertext is authenticated against
// `v1|<purpose>|<context>` as GCM additional data, where the caller supplies a
// stable record/field context such as `session:<sidHash>` or `rora:42:email`.
// A ciphertext copied into another row, another column or another purpose
// fails authentication instead of decrypting to somebody else's value.
//
// PURPOSE SUBKEYS. Each family key is a 32-byte root; the key actually used
// for a purpose is HKDF-SHA256(root, salt=DOMAIN, info=`<family>/<purpose>`).
// A purpose is a short lowercase label; adding one costs nothing and reusing a
// subkey across purposes is impossible by construction.
//
// KEYS come from the environment only:
//   RORA_DATA_KEY_ACTIVE=k1      RORA_DATA_KEY_K1=<base64 32 bytes>   (and K2, K3… for reads)
//   RORA_INDEX_KEY_ACTIVE=k1     RORA_INDEX_KEY_K1=…
//   RORA_VERIFIER_KEY_ACTIVE=k1  RORA_VERIFIER_KEY_K1=…
// Rotation: add RORA_<FAMILY>_KEY_<NEWID>, move *_ACTIVE to it, re-encrypt with
// `scripts/protectedKeys.mjs`, then retire the old id. Old ids stay readable
// until the last row that names them is rewritten — the format says which.
//
// FAILURES are explicit `ProtectedDataError`s with a stable `code`. Nothing
// here ever returns plaintext on a failed authentication, treats an unknown
// format as plaintext, or falls back to an unencrypted write. Nothing here
// logs; the caller decides what a safe correlation id is.

import {
  createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual,
} from "node:crypto";

export const PROTECTED_DATA_VERSION = "v1";
const DOMAIN = "rora-protected-data/v1";
export const FAMILIES = Object.freeze({ DATA: "data", INDEX: "index", VERIFIER: "verifier" });
const FAMILY_ENV = Object.freeze({ data: "RORA_DATA_KEY", index: "RORA_INDEX_KEY", verifier: "RORA_VERIFIER_KEY" });

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const KID_PATTERN = /^[a-z0-9]{1,16}$/;
const PURPOSE_PATTERN = /^[a-z0-9][a-z0-9_.-]{0,31}$/;
const MAX_CONTEXT_CHARS = 256;
const MAX_PLAINTEXT_BYTES = 256 * 1024;
const MAX_ENVELOPE_CHARS = 512 * 1024;
const B64URL = /^[A-Za-z0-9_-]+$/;
// eslint-disable-next-line no-control-regex
const CONTEXT_FORBIDDEN = /[\u0000-\u001f\u007f|]/;

export class ProtectedDataError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "ProtectedDataError";
    this.code = code;
  }
}

const fail = (code, message) => { throw new ProtectedDataError(code, message); };

// ─── Keyring ────────────────────────────────────────────────────────────────

let keyringCache = null;
let keyringEnvSignature = null;
const subkeyCache = new Map();

function readKeyMaterial(raw, name) {
  const value = String(raw || "").trim();
  if (!value) return null;
  const buffer = Buffer.from(value, "base64");
  if (buffer.length !== KEY_BYTES) fail("protected_data_key_invalid", `${name} must be ${KEY_BYTES} bytes of base64.`);
  return buffer;
}

/**
 * Read every key for every family from `env`. Missing families are allowed at
 * load time (a deployment may only use sessions); using an absent family
 * fails explicitly at the call, naming the variable that would fix it.
 */
export function loadKeyring(env = process.env) {
  const keyring = {};
  for (const [family, prefix] of Object.entries(FAMILY_ENV)) {
    const keys = new Map();
    for (const [name, raw] of Object.entries(env)) {
      if (!name.startsWith(`${prefix}_`) || name === `${prefix}_ACTIVE`) continue;
      const kid = name.slice(prefix.length + 1).toLowerCase();
      if (!KID_PATTERN.test(kid)) fail("protected_data_key_invalid", `${name}: key ids are 1-16 letters or digits.`);
      const material = readKeyMaterial(raw, name);
      if (material) keys.set(kid, material);
    }
    const active = String(env[`${prefix}_ACTIVE`] || "").trim().toLowerCase() || null;
    if (active && !keys.has(active)) {
      fail("protected_data_key_missing", `${prefix}_ACTIVE names ${active} but ${prefix}_${active.toUpperCase()} is not set.`);
    }
    keyring[family] = { active, keys };
  }
  return keyring;
}

function envSignature(env) {
  return Object.keys(env)
    .filter((k) => /^RORA_(DATA|INDEX|VERIFIER)_KEY_/.test(k))
    .sort()
    .map((k) => `${k}=${createHash("sha256").update(String(env[k])).digest("base64url").slice(0, 12)}`)
    .join(";");
}

function keyring(env = process.env) {
  const signature = envSignature(env);
  if (!keyringCache || keyringEnvSignature !== signature) {
    keyringCache = loadKeyring(env);
    keyringEnvSignature = signature;
    subkeyCache.clear();
  }
  return keyringCache;
}

/** Forget cached keys (tests, rotation drivers that mutate the environment). */
export function resetKeyringCache() {
  keyringCache = null;
  keyringEnvSignature = null;
  subkeyCache.clear();
}

function familyKey(family, kid, env) {
  const ring = keyring(env)[family];
  const material = ring.keys.get(kid);
  if (!material) {
    fail("protected_data_key_unknown", `No ${family} key with id ${kid}; set ${FAMILY_ENV[family]}_${String(kid).toUpperCase()} to read it.`);
  }
  return material;
}

function activeKid(family, env) {
  const ring = keyring(env)[family];
  if (!ring.active) fail("protected_data_key_missing", `${FAMILY_ENV[family]}_ACTIVE is not set; protected ${family} operations are unavailable.`);
  return ring.active;
}

function subkey(family, kid, purpose, env) {
  keyring(env);
  const cacheKey = `${family}|${kid}|${purpose}`;
  let derived = subkeyCache.get(cacheKey);
  if (!derived) {
    derived = Buffer.from(hkdfSync("sha256", familyKey(family, kid, env), DOMAIN, `${family}/${purpose}`, KEY_BYTES));
    subkeyCache.set(cacheKey, derived);
  }
  return derived;
}

/** Which key ids exist and which is active, per family. Never the material. */
export function keyringStatus(env = process.env) {
  const ring = keyring(env);
  return Object.fromEntries(Object.entries(ring).map(([family, entry]) => [family, {
    active: entry.active,
    available: [...entry.keys.keys()].sort(),
    configured: Boolean(entry.active),
  }]));
}

/** True when every named family has an active key. */
export function protectedDataReady(families = Object.values(FAMILIES), env = process.env) {
  const status = keyringStatus(env);
  return families.every((family) => status[family]?.configured);
}

// ─── Validation helpers ─────────────────────────────────────────────────────

function checkPurpose(purpose) {
  if (!PURPOSE_PATTERN.test(String(purpose || ""))) fail("protected_data_purpose_invalid", "A purpose is 1-32 lowercase characters.");
  return purpose;
}

function checkContext(context) {
  const value = String(context ?? "");
  if (!value || value.length > MAX_CONTEXT_CHARS || CONTEXT_FORBIDDEN.test(value)) {
    fail("protected_data_context_invalid", "A context is 1-256 printable characters without '|'.");
  }
  return value;
}

function aadFor(purpose, context) {
  return Buffer.from(`${PROTECTED_DATA_VERSION}|${purpose}|${context}`, "utf8");
}

function b64u(buffer) { return buffer.toString("base64url"); }
function fromB64u(text) {
  if (!B64URL.test(text)) fail("protected_data_unknown_format", "Envelope payload is not base64url.");
  return Buffer.from(text, "base64url");
}

// ─── Encryption ─────────────────────────────────────────────────────────────

/**
 * Encrypt `plaintext` (string or Buffer) for `purpose`, bound to `context`.
 * Uses the family's active key; the returned envelope names it.
 */
export function encryptField({ purpose, context, plaintext, env = process.env }) {
  checkPurpose(purpose);
  const ctx = checkContext(context);
  const data = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(String(plaintext ?? ""), "utf8");
  if (data.length > MAX_PLAINTEXT_BYTES) fail("protected_data_too_large", "Plaintext exceeds the protected field limit.");
  const kid = activeKid(FAMILIES.DATA, env);
  const key = subkey(FAMILIES.DATA, kid, purpose, env);
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(aadFor(purpose, ctx));
  const ct = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PROTECTED_DATA_VERSION}.${purpose}.${kid}.${b64u(Buffer.concat([nonce, ct, tag]))}`;
}

/** Parse an envelope without decrypting: `{ version, purpose, kid, payload }`, or null when it is not one. */
export function parseEnvelope(value) {
  if (typeof value !== "string" || value.length > MAX_ENVELOPE_CHARS) return null;
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== PROTECTED_DATA_VERSION) return null;
  const [, purpose, kid, payload] = parts;
  if (!PURPOSE_PATTERN.test(purpose) || !KID_PATTERN.test(kid) || !B64URL.test(payload)) return null;
  return { version: parts[0], purpose, kid, payload };
}

export function isEnvelope(value) { return parseEnvelope(value) !== null; }

/**
 * Decrypt an envelope produced by `encryptField` for the same purpose and
 * context. Any tampering, any other purpose, any other context and any
 * unknown key id is an error — never a best-effort plaintext.
 */
export function decryptField({ purpose, context, ciphertext, env = process.env, encoding = "utf8" }) {
  checkPurpose(purpose);
  const ctx = checkContext(context);
  const envelope = parseEnvelope(ciphertext);
  if (!envelope) fail("protected_data_unknown_format", "Value is not a protected-data envelope.");
  if (envelope.purpose !== purpose) fail("protected_data_purpose_mismatch", `Envelope purpose ${envelope.purpose} is not ${purpose}.`);
  const raw = fromB64u(envelope.payload);
  if (raw.length < NONCE_BYTES + TAG_BYTES) fail("protected_data_unknown_format", "Envelope payload is too short.");
  const key = subkey(FAMILIES.DATA, envelope.kid, purpose, env);
  const nonce = raw.subarray(0, NONCE_BYTES);
  const tag = raw.subarray(raw.length - TAG_BYTES);
  const ct = raw.subarray(NONCE_BYTES, raw.length - TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
  decipher.setAAD(aadFor(purpose, ctx));
  decipher.setAuthTag(tag);
  let plain;
  try {
    plain = Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    fail("protected_data_auth_failed", "Protected value failed authentication for this purpose and context.");
  }
  return encoding === null ? plain : plain.toString(encoding);
}

/**
 * Re-encrypt under the active key if the envelope names an older one.
 * Returns `{ changed, value }`; used by the restartable rotation driver.
 */
export function rotateField({ purpose, context, ciphertext, env = process.env }) {
  const envelope = parseEnvelope(ciphertext);
  if (!envelope) fail("protected_data_unknown_format", "Value is not a protected-data envelope.");
  if (envelope.kid === activeKid(FAMILIES.DATA, env)) return { changed: false, value: ciphertext };
  const plain = decryptField({ purpose, context, ciphertext, env, encoding: null });
  return { changed: true, value: encryptField({ purpose, context, plaintext: plain, env }) };
}

// ─── Blind indexes ──────────────────────────────────────────────────────────

/** Normalisers per index purpose. Equality semantics live HERE, once. */
export const NORMALIZE = Object.freeze({
  email: (value) => String(value ?? "").normalize("NFKC").trim().toLowerCase(),
  exact: (value) => String(value ?? ""),
});

export function normalizeForIndex(purpose, value, normalizer = null) {
  const fn = normalizer || NORMALIZE[purpose] || NORMALIZE.exact;
  return fn(value);
}

/**
 * A keyed, domain-separated equality token for a low-entropy value such as an
 * email. Stable for equal (normalised) inputs under the same key; useless
 * without the key. It still permits LINKAGE of equal values — it is a lookup
 * aid, not anonymisation.
 */
export function blindIndex({ purpose, value, normalizer = null, kid = null, env = process.env }) {
  checkPurpose(purpose);
  const normalized = normalizeForIndex(purpose, value, normalizer);
  if (!normalized) return null;
  const id = kid || activeKid(FAMILIES.INDEX, env);
  const mac = createHmac("sha256", subkey(FAMILIES.INDEX, id, purpose, env)).update(normalized, "utf8").digest();
  return `bidx.${PROTECTED_DATA_VERSION}.${purpose}.${id}.${b64u(mac)}`;
}

export function parseBlindIndex(value) {
  if (typeof value !== "string" || value.length > 512) return null;
  const parts = value.split(".");
  if (parts.length !== 5 || parts[0] !== "bidx" || parts[1] !== PROTECTED_DATA_VERSION) return null;
  if (!PURPOSE_PATTERN.test(parts[2]) || !KID_PATTERN.test(parts[3]) || !B64URL.test(parts[4])) return null;
  return { purpose: parts[2], kid: parts[3] };
}

/** Every index string a lookup must try: the active key first, then older keys still configured. */
export function blindIndexCandidates({ purpose, value, normalizer = null, env = process.env }) {
  const ring = keyring(env)[FAMILIES.INDEX];
  const active = activeKid(FAMILIES.INDEX, env);
  const ids = [active, ...[...ring.keys.keys()].filter((id) => id !== active).sort()];
  return ids.map((kid) => blindIndex({ purpose, value, normalizer, kid, env })).filter(Boolean);
}

// ─── Verifiers for short codes and tokens ───────────────────────────────────

/**
 * A keyed digest for a secret the server must recognise but never recover:
 * a six-digit verification code, an invitation token. Bound to a purpose and
 * a context (the account, the email, the invite id) so the same code issued
 * to two people produces two different digests.
 *
 * For a SHORT code this is what makes offline guessing useless: without the
 * verifier key, a dump of digests cannot be brute-forced through the 900,000
 * possible codes. Expiry, attempt limits and single use remain the caller's.
 */
export function verifierDigest({ purpose, context, secret, kid = null, env = process.env }) {
  checkPurpose(purpose);
  const ctx = checkContext(context);
  const value = String(secret ?? "");
  if (!value) fail("protected_data_context_invalid", "A verifier needs a secret.");
  const id = kid || activeKid(FAMILIES.VERIFIER, env);
  const mac = createHmac("sha256", subkey(FAMILIES.VERIFIER, id, purpose, env))
    .update(Buffer.concat([Buffer.from(ctx, "utf8"), Buffer.alloc(1, 0), Buffer.from(value, "utf8")]))
    .digest();
  return `vfy.${PROTECTED_DATA_VERSION}.${purpose}.${id}.${b64u(mac)}`;
}

export function parseVerifier(value) {
  if (typeof value !== "string" || value.length > 512) return null;
  const parts = value.split(".");
  if (parts.length !== 5 || parts[0] !== "vfy" || parts[1] !== PROTECTED_DATA_VERSION) return null;
  if (!PURPOSE_PATTERN.test(parts[2]) || !KID_PATTERN.test(parts[3]) || !B64URL.test(parts[4])) return null;
  return { purpose: parts[2], kid: parts[3] };
}

/**
 * Constant-time check of a presented secret against a stored digest. A digest
 * from an older verifier key is recomputed with that key, so rotation never
 * invalidates a code that is still inside its window.
 */
export function verifierMatches({ purpose, context, secret, digest, env = process.env }) {
  const parsed = parseVerifier(digest);
  if (!parsed || parsed.purpose !== purpose) return false;
  let expected;
  try {
    expected = verifierDigest({ purpose, context, secret, kid: parsed.kid, env });
  } catch (err) {
    if (err instanceof ProtectedDataError) return false;
    throw err;
  }
  return constantTimeEqual(expected, digest);
}

export function constantTimeEqual(left, right) {
  const a = Buffer.from(String(left ?? ""), "utf8");
  const b = Buffer.from(String(right ?? ""), "utf8");
  if (a.length !== b.length) {
    // Compare something of equal length anyway so a length mismatch is not a
    // shortcut a timing observer can distinguish from a content mismatch.
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

/** A fresh 32-byte key as base64 — for provisioning scripts, never printed by them. */
export function generateKeyMaterial() { return randomBytes(KEY_BYTES).toString("base64"); }

/**
 * A one-way lookup token for a HIGH-entropy identifier (a session id, an
 * invitation token). Plain SHA-256 is enough for >=128-bit random values: a
 * dump of hashes cannot be inverted, and — unlike the keyed verifier above —
 * no key is needed to recognise the value, so losing a key can never lock
 * every session out. Short or guessable values must use `verifierDigest`.
 */
export function lookupHash(value, label = "lookup") {
  return createHash("sha256").update(`${DOMAIN}|${label}|`, "utf8").update(String(value ?? ""), "utf8").digest("base64url");
}

export const __test = Object.freeze({ MAX_PLAINTEXT_BYTES, NONCE_BYTES, TAG_BYTES, DOMAIN, KEY_BYTES });
