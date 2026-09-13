// PROTECTED DATA — the properties the encryption layer must have.
//
// Synthetic keys only. Every test here is a claim the rest of the programme
// depends on: tampering is rejected, a ciphertext cannot be moved between
// records or purposes, old keys still read after rotation, the active key is
// what new writes use, short-code digests cannot be recomputed without the
// verifier key, and failures are explicit codes — never plaintext.

import { describe, expect, test } from "vitest";
import {
  FAMILIES, ProtectedDataError, __test, blindIndex, blindIndexCandidates, constantTimeEqual, decryptField,
  encryptField, generateKeyMaterial, isEnvelope, keyringStatus, loadKeyring, lookupHash, parseEnvelope,
  protectedDataReady, resetKeyringCache, rotateField, verifierDigest, verifierMatches,
} from "../shared/protectedData.js";

function syntheticEnv(overrides = {}) {
  return {
    RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(),
    RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
    RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
    ...overrides,
  };
}

const env = syntheticEnv();

describe("keyring", () => {
  test("reports ids and activity, never material", () => {
    const status = keyringStatus(env);
    expect(status.data).toEqual({ active: "k1", available: ["k1"], configured: true });
    expect(JSON.stringify(status)).not.toContain(env.RORA_DATA_KEY_K1);
    expect(protectedDataReady(undefined, env)).toBe(true);
  });

  test("a missing family is reported at use, naming the variable", () => {
    const partial = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: env.RORA_DATA_KEY_K1 };
    expect(protectedDataReady([FAMILIES.DATA], partial)).toBe(true);
    expect(protectedDataReady([FAMILIES.INDEX], partial)).toBe(false);
    expect(() => blindIndex({ purpose: "email", value: "a@b.c", env: partial }))
      .toThrow(expect.objectContaining({ code: "protected_data_key_missing" }));
  });

  test("an active id without material, or malformed material, is refused at load", () => {
    expect(() => loadKeyring({ RORA_DATA_KEY_ACTIVE: "k9" })).toThrow(expect.objectContaining({ code: "protected_data_key_missing" }));
    expect(() => loadKeyring({ RORA_DATA_KEY_K1: "short" })).toThrow(expect.objectContaining({ code: "protected_data_key_invalid" }));
    expect(() => loadKeyring({ "RORA_DATA_KEY_BAD-ID": generateKeyMaterial() })).toThrow(expect.objectContaining({ code: "protected_data_key_invalid" }));
  });
});

describe("field encryption", () => {
  test("round-trips, names the key, and never repeats a nonce", () => {
    const a = encryptField({ purpose: "email", context: "rora:1:email", plaintext: "Person@Example.com", env });
    const b = encryptField({ purpose: "email", context: "rora:1:email", plaintext: "Person@Example.com", env });
    expect(parseEnvelope(a)).toMatchObject({ version: "v1", purpose: "email", kid: "k1" });
    expect(a).not.toBe(b);
    expect(decryptField({ purpose: "email", context: "rora:1:email", ciphertext: a, env })).toBe("Person@Example.com");
    expect(isEnvelope(a)).toBe(true);
    expect(isEnvelope("Person@Example.com")).toBe(false);
  });

  test("tampering with any byte fails authentication", () => {
    const sealed = encryptField({ purpose: "session", context: "session:abc", plaintext: JSON.stringify({ user: { id: 1 } }), env });
    const parts = sealed.split(".");
    const payload = Buffer.from(parts[3], "base64url");
    for (const offset of [0, __test.NONCE_BYTES + 1, payload.length - 1]) {
      const flipped = Buffer.from(payload);
      flipped[offset] ^= 0x01;
      const bad = [...parts.slice(0, 3), flipped.toString("base64url")].join(".");
      expect(() => decryptField({ purpose: "session", context: "session:abc", ciphertext: bad, env }))
        .toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    }
  });

  test("a ciphertext is bound to its record and its purpose", () => {
    const sealed = encryptField({ purpose: "email", context: "rora:1:email", plaintext: "one@example.com", env });
    // Copied into another row: refused.
    expect(() => decryptField({ purpose: "email", context: "rora:2:email", ciphertext: sealed, env }))
      .toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    // Read as another purpose: refused before any key is touched.
    expect(() => decryptField({ purpose: "birthday", context: "rora:1:email", ciphertext: sealed, env }))
      .toThrow(expect.objectContaining({ code: "protected_data_purpose_mismatch" }));
  });

  test("garbage is an unknown format, not plaintext", () => {
    for (const value of ["", "hello", "v1.email.k1", "v1.email.k1.!!!", "v2.email.k1.AAAA", null]) {
      expect(() => decryptField({ purpose: "email", context: "rora:1:email", ciphertext: value, env }))
        .toThrow(ProtectedDataError);
    }
  });

  test("limits: oversized plaintext and invalid contexts are refused", () => {
    expect(() => encryptField({ purpose: "email", context: "x", plaintext: Buffer.alloc(__test.MAX_PLAINTEXT_BYTES + 1), env }))
      .toThrow(expect.objectContaining({ code: "protected_data_too_large" }));
    expect(() => encryptField({ purpose: "email", context: "", plaintext: "x", env }))
      .toThrow(expect.objectContaining({ code: "protected_data_context_invalid" }));
    expect(() => encryptField({ purpose: "email", context: "a|b", plaintext: "x", env }))
      .toThrow(expect.objectContaining({ code: "protected_data_context_invalid" }));
    expect(() => encryptField({ purpose: "Email", context: "a", plaintext: "x", env }))
      .toThrow(expect.objectContaining({ code: "protected_data_purpose_invalid" }));
  });

  test("binary plaintext survives with encoding null", () => {
    const bytes = Buffer.from([0, 255, 1, 2, 3]);
    const sealed = encryptField({ purpose: "blob", context: "b:1", plaintext: bytes, env });
    expect(decryptField({ purpose: "blob", context: "b:1", ciphertext: sealed, env, encoding: null }).equals(bytes)).toBe(true);
  });
});

describe("rotation", () => {
  test("old keys still read, new writes use the active key, rotation is idempotent", () => {
    const before = encryptField({ purpose: "email", context: "rora:7:email", plaintext: "seven@example.com", env });
    const rotated = { ...env, RORA_DATA_KEY_ACTIVE: "k2", RORA_DATA_KEY_K2: generateKeyMaterial() };
    resetKeyringCache();

    expect(decryptField({ purpose: "email", context: "rora:7:email", ciphertext: before, env: rotated })).toBe("seven@example.com");
    const fresh = encryptField({ purpose: "email", context: "rora:7:email", plaintext: "seven@example.com", env: rotated });
    expect(parseEnvelope(fresh).kid).toBe("k2");

    const first = rotateField({ purpose: "email", context: "rora:7:email", ciphertext: before, env: rotated });
    expect(first.changed).toBe(true);
    expect(parseEnvelope(first.value).kid).toBe("k2");
    const again = rotateField({ purpose: "email", context: "rora:7:email", ciphertext: first.value, env: rotated });
    expect(again).toEqual({ changed: false, value: first.value });

    // Retiring k1 makes the OLD ciphertext unreadable by name, not silently.
    const retired = { ...rotated };
    delete retired.RORA_DATA_KEY_K1;
    resetKeyringCache();
    expect(() => decryptField({ purpose: "email", context: "rora:7:email", ciphertext: before, env: retired }))
      .toThrow(expect.objectContaining({ code: "protected_data_key_unknown" }));
    expect(decryptField({ purpose: "email", context: "rora:7:email", ciphertext: first.value, env: retired })).toBe("seven@example.com");
    resetKeyringCache();
  });

  test("index rotation: candidates try the active key first, then older keys", () => {
    const rotated = { ...env, RORA_INDEX_KEY_ACTIVE: "k2", RORA_INDEX_KEY_K2: generateKeyMaterial() };
    resetKeyringCache();
    const old = blindIndex({ purpose: "email", value: "Same@Example.com", kid: "k1", env: rotated });
    const candidates = blindIndexCandidates({ purpose: "email", value: " same@example.com ", env: rotated });
    expect(candidates).toHaveLength(2);
    expect(candidates[0]).toMatch(/^bidx\.v1\.email\.k2\./);
    expect(candidates[1]).toBe(old);
    resetKeyringCache();
  });
});

describe("blind index", () => {
  test("equal after normalisation, different purposes never collide, empty is null", () => {
    const a = blindIndex({ purpose: "email", value: "Person@Example.com", env });
    const b = blindIndex({ purpose: "email", value: "  person@example.com\n", env });
    expect(a).toBe(b);
    expect(blindIndex({ purpose: "email", value: "other@example.com", env })).not.toBe(a);
    expect(blindIndex({ purpose: "waitlist_email", value: "person@example.com", env })).not.toBe(a);
    expect(blindIndex({ purpose: "email", value: "   ", env })).toBeNull();
  });

  test("is useless without the key: a different key gives a different index", () => {
    const other = { ...env, RORA_INDEX_KEY_K1: generateKeyMaterial() };
    const a = blindIndex({ purpose: "email", value: "x@y.z", env });
    resetKeyringCache();
    const b = blindIndex({ purpose: "email", value: "x@y.z", env: other });
    expect(a).not.toBe(b);
    resetKeyringCache();
  });
});

describe("verifiers", () => {
  test("a six-digit code verifies only with its purpose, context and key", () => {
    const digest = verifierDigest({ purpose: "signup_code", context: "email:person@example.com", secret: "123456", env });
    expect(digest).toMatch(/^vfy\.v1\.signup_code\.k1\./);
    expect(verifierMatches({ purpose: "signup_code", context: "email:person@example.com", secret: "123456", digest, env })).toBe(true);
    expect(verifierMatches({ purpose: "signup_code", context: "email:person@example.com", secret: "123457", digest, env })).toBe(false);
    expect(verifierMatches({ purpose: "signup_code", context: "email:other@example.com", secret: "123456", digest, env })).toBe(false);
    expect(verifierMatches({ purpose: "reset_code", context: "email:person@example.com", secret: "123456", digest, env })).toBe(false);

    // Without the verifier key the 900,000-code space cannot be searched: the
    // same code under a different key is a different digest.
    const other = { ...env, RORA_VERIFIER_KEY_K1: generateKeyMaterial() };
    resetKeyringCache();
    expect(verifierMatches({ purpose: "signup_code", context: "email:person@example.com", secret: "123456", digest, env: other })).toBe(false);
    resetKeyringCache();
  });

  test("a digest from a retired key is simply false, and legacy or garbage digests never match", () => {
    const digest = verifierDigest({ purpose: "signup_code", context: "c", secret: "000000", env });
    const retired = { ...env, RORA_VERIFIER_KEY_ACTIVE: "k2", RORA_VERIFIER_KEY_K2: generateKeyMaterial() };
    delete retired.RORA_VERIFIER_KEY_K1;
    resetKeyringCache();
    expect(verifierMatches({ purpose: "signup_code", context: "c", secret: "000000", digest, env: retired })).toBe(false);
    resetKeyringCache();
    for (const bad of ["", "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92", "vfy.v1.signup_code.k1", null]) {
      expect(verifierMatches({ purpose: "signup_code", context: "c", secret: "000000", digest: bad, env })).toBe(false);
    }
  });

  test("constant-time equality and lookup hashes", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "ab")).toBe(false);
    expect(lookupHash("sid-1")).toBe(lookupHash("sid-1"));
    expect(lookupHash("sid-1")).not.toBe(lookupHash("sid-2"));
    expect(lookupHash("sid-1", "session")).not.toBe(lookupHash("sid-1", "invite"));
    expect(lookupHash("sid-1")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
