// EVIDENCE SEAL — encrypt match evidence to the owner's public key
// ============================================================================
// Brief §4.2: the original bytes are stored ENCRYPTED in a restricted evidence
// store separate from normal media. The API seals them to the owner's RSA
// public key (RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY, PEM, at least 3072 bits),
// so the API can write evidence and can never read it back: decryption needs
// the private key, which the owner keeps offline.
//
// Envelope `rora-evidence-seal.v1`:
//   a fresh 256-bit data key per match → AES-256-GCM over the content and,
//   separately (own IV), over the sealed facts (exact address, user agent,
//   original filename); the data key wrapped with RSA-OAEP / SHA-256.
//   keyId = first 16 hex of sha256(SPKI DER), so the owner knows which private
//   key opens it after a rotation.
// The exact client address is sealed here and nowhere else (shared/ipMinimization.js:
// "where an exact value is ever needed again it must be sealed, not stored plain").
import crypto from "node:crypto";
import { KNOWN_CONTENT_ENV } from "./contract.js";

export const SEAL_ALGORITHM = "rora-evidence-seal.v1:RSA-OAEP-256+A256GCM";
const MIN_MODULUS_BITS = 3072;

export class EvidenceSealError extends Error {
  constructor(code) {
    super(code);
    this.name = "EvidenceSealError";
    this.code = code;
  }
}

/** The configured public key, or null with a reason. Never returns key material in an error. */
export function loadEvidencePublicKey(env = process.env) {
  const pem = String(env?.[KNOWN_CONTENT_ENV.EVIDENCE_PUBLIC_KEY] || "").replace(/\\n/g, "\n").trim();
  if (!pem) return { key: null, reason: "evidence_key_absent" };
  let key;
  try { key = crypto.createPublicKey(pem); } catch { return { key: null, reason: "evidence_key_invalid" }; }
  if (key.asymmetricKeyType !== "rsa") return { key: null, reason: "evidence_key_not_rsa" };
  if (Number(key.asymmetricKeyDetails?.modulusLength) < MIN_MODULUS_BITS) return { key: null, reason: "evidence_key_too_short" };
  const keyId = crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex").slice(0, 16);
  return { key, keyId, reason: null };
}

function gcm(dataKey, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv, tag: cipher.getAuthTag(), ciphertext };
}

/**
 * Seal `content` (Buffer) and `facts` (a small JSON object) to `publicKey`.
 * Returns the content ciphertext (for the evidence bucket) and the envelope
 * fields the database row keeps (base64, no plaintext).
 */
export function sealEvidence({ content, facts, publicKey, keyId }) {
  if (!Buffer.isBuffer(content) || !content.length) throw new EvidenceSealError("evidence_content_required");
  if (!publicKey) throw new EvidenceSealError("evidence_key_absent");
  const dataKey = crypto.randomBytes(32);
  try {
    const body = gcm(dataKey, content);
    const sealedFacts = gcm(dataKey, Buffer.from(JSON.stringify(facts || {}), "utf8"));
    const wrappedKey = crypto.publicEncrypt(
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
      dataKey,
    );
    return {
      contentCiphertext: body.ciphertext,
      envelope: {
        alg: SEAL_ALGORITHM,
        keyId,
        wrappedKey: wrappedKey.toString("base64"),
        contentIv: body.iv.toString("base64"),
        contentTag: body.tag.toString("base64"),
        contentCiphertextSha256: crypto.createHash("sha256").update(body.ciphertext).digest("hex"),
        factsIv: sealedFacts.iv.toString("base64"),
        factsTag: sealedFacts.tag.toString("base64"),
        factsCiphertext: sealedFacts.ciphertext.toString("base64"),
      },
    };
  } finally {
    dataKey.fill(0);
  }
}

function unwrap(envelope, privateKey) {
  return crypto.privateDecrypt(
    { key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(envelope.wrappedKey, "base64"),
  );
}

function openPart(dataKey, iv, tag, data) {
  const decipher = crypto.createDecipheriv("aes-256-gcm", dataKey, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

/**
 * The owner's side: open ONLY the sealed facts (exact address, user agent,
 * original name) for a CyberTipline report, without decrypting the image.
 * The runbook uses this; the material itself stays sealed.
 */
export function openEvidenceFacts({ envelope, privateKey }) {
  const dataKey = unwrap(envelope, privateKey);
  try {
    return JSON.parse(openPart(dataKey, envelope.factsIv, envelope.factsTag, Buffer.from(envelope.factsCiphertext, "base64")).toString("utf8"));
  } finally {
    dataKey.fill(0);
  }
}

/**
 * The owner's side, for a lawful preservation request and the round-trip test only: open an
 * envelope with the PRIVATE key. The API never holds a private key, so nothing
 * in the request path can call this successfully.
 */
export function openEvidence({ envelope, contentCiphertext, privateKey }) {
  const dataKey = unwrap(envelope, privateKey);
  try {
    const content = openPart(dataKey, envelope.contentIv, envelope.contentTag, contentCiphertext);
    const facts = JSON.parse(openPart(dataKey, envelope.factsIv, envelope.factsTag, Buffer.from(envelope.factsCiphertext, "base64")).toString("utf8"));
    return { content, facts };
  } finally {
    dataKey.fill(0);
  }
}
