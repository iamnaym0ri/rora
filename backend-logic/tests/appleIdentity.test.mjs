/**
 * Apple identity verification — behavioural tests.
 *
 *   node --test tests/appleIdentity.test.mjs
 *
 * These are NOT mocks of the verification. A real 2048-bit RSA keypair is
 * generated here, real JWTs are signed with it, and a stub JWKS endpoint
 * serves the real public key. Every token below goes through the same
 * `verifyAppleIdToken` a live Apple callback would, with only three things
 * injected: the clock, the fetch function, and the key store's configuration.
 *
 * That distinction matters. A test that stubbed out the signature check would
 * pass for ever while the production path trusted anything — which is exactly
 * the failure mode this file exists to make impossible.
 *
 * The client secret provider (appleClientSecret.js) is covered here too: it is
 * the other half of the Apple credential path and it has no other test.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign as signBuffer, randomBytes } from "node:crypto";

import {
  verifyAppleIdToken,
  createAppleKeyStore,
  AppleIdentityError,
  APPLE_IDENTITY_REASONS,
  APPLE_ISSUER,
  APPLE_KEYS_URL,
} from "../roraArch/contracts/appleIdentity.js";
import {
  extractAppleProfile,
  parseAppleUserPayload,
  isApplePrivateRelayEmail,
  extractGoogleProfile,
} from "../roraArch/contracts/oauthContracts.js";
import {
  createAppleClientSecretProvider,
  normalizeApplePrivateKey,
  AppleClientSecretError,
} from "../roraArch/contracts/appleClientSecret.js";

// ═══════════════════════════════════════════════════════════════════════
// Fixtures: real keys, real signatures, a stub JWKS
// ═══════════════════════════════════════════════════════════════════════

const CLIENT_ID = "com.example.rora.service";
const FIXED_NOW_MS = Date.UTC(2026, 8, 22, 12, 0, 0);
const nowSec = () => Math.floor(FIXED_NOW_MS / 1000);

function makeKey(kid) {
  // No encoding options, so these come back as KeyObjects — the JWK is
  // exported from the real public key rather than hand-written, which means
  // the verification below runs against genuine RSA material.
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    kid,
    publicKey,
    privateKey,
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }),
    jwk: { ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" },
  };
}

const KEY_A = makeKey("rora-test-key-a");
const KEY_B = makeKey("rora-test-key-b");

const b64url = (value) => Buffer.from(value).toString("base64url");

/** Sign a real RS256 JWT with one of the fixture keys. */
function signToken(key, claims, headerOverrides = {}) {
  const header = b64url(JSON.stringify({ alg: "RS256", kid: key.kid, typ: "JWT", ...headerOverrides }));
  const payload = b64url(JSON.stringify(claims));
  const signature = signBuffer(
    "sha256",
    Buffer.from(`${header}.${payload}`, "ascii"),
    key.privateKey,
  ).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

function appleClaims(overrides = {}) {
  return {
    iss: APPLE_ISSUER,
    aud: CLIENT_ID,
    sub: "001234.fedcba9876543210fedcba9876543210.1234",
    iat: nowSec() - 5,
    exp: nowSec() + 600,
    email: "ada@example.com",
    email_verified: "true",
    is_private_email: "false",
    auth_time: nowSec() - 5,
    nonce_supported: true,
    ...overrides,
  };
}

/**
 * A stub JWKS endpoint. `serve` decides what the next fetch returns, and
 * `calls` records how many times Apple was actually asked — which is how the
 * cache and the refresh throttle are observed rather than assumed.
 */
function makeJwks(initialKeys = [KEY_A]) {
  const state = { keys: initialKeys, calls: 0, failNext: 0, lastUrl: "" };
  const fetchImpl = async (url) => {
    state.calls += 1;
    state.lastUrl = String(url);
    if (state.failNext > 0) {
      state.failNext -= 1;
      throw new Error("simulated network failure");
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ keys: state.keys.map((k) => k.jwk) }),
    };
  };
  return { state, fetchImpl };
}

/** A key store wired to a stub JWKS and a controllable clock. */
function makeStore(jwks, clock, overrides = {}) {
  return createAppleKeyStore({
    fetchImpl: jwks.fetchImpl,
    now: () => clock.ms,
    ...overrides,
  });
}

function makeClock(startMs = FIXED_NOW_MS) {
  return { ms: startMs, advance(ms) { this.ms += ms; } };
}

/** Run a verification and return the AppleIdentityError reason it refused with. */
async function refusalReason(promise) {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof AppleIdentityError, `expected an AppleIdentityError, got ${err?.name}: ${err?.message}`);
    return err.reason;
  }
  assert.fail("verification was expected to refuse, but it accepted the token");
}

const verify = (token, opts = {}) => verifyAppleIdToken(token, {
  audience: CLIENT_ID,
  now: () => FIXED_NOW_MS,
  ...opts,
});

// ═══════════════════════════════════════════════════════════════════════
// 1. The happy path
// ═══════════════════════════════════════════════════════════════════════

test("a valid Apple id_token verifies and yields the identity", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims());

  const identity = await verify(token, { keyStore: makeStore(jwks, clock) });

  assert.equal(identity.provider, "apple");
  assert.equal(identity.subject, "001234.fedcba9876543210fedcba9876543210.1234");
  assert.equal(identity.email, "ada@example.com");
  assert.equal(identity.emailVerified, true, 'Apple sends "true" as a STRING; it must not be read as unverified');
  assert.equal(identity.isPrivateEmail, false);
  assert.equal(identity.nonceChecked, false, "no nonce was expected, so none was checked");
  assert.equal(identity.audience, CLIENT_ID);
  assert.equal(identity.issuer, APPLE_ISSUER);
  assert.equal(jwks.state.calls, 1, "the first verification fetches the key set exactly once");
  assert.equal(jwks.state.lastUrl, APPLE_KEYS_URL);
});

test("a second token reuses the cached key set instead of re-asking Apple", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  await verify(signToken(KEY_A, appleClaims({ sub: "second.subject.1" })), { keyStore });

  assert.equal(jwks.state.calls, 1, "the cache exists to make this one fetch, not two");
});

test('Apple\'s boolean-as-string claims are read correctly in both spellings', async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  const asBooleans = await verify(
    signToken(KEY_A, appleClaims({ email_verified: true, is_private_email: true })),
    { keyStore },
  );
  assert.equal(asBooleans.emailVerified, true);
  assert.equal(asBooleans.isPrivateEmail, true);

  const asFalseString = await verify(
    signToken(KEY_A, appleClaims({ email_verified: "false" })),
    { keyStore },
  );
  assert.equal(asFalseString.emailVerified, false, 'the STRING "false" must not be truthy');
});

// ═══════════════════════════════════════════════════════════════════════
// 2. Claim checks
// ═══════════════════════════════════════════════════════════════════════

test("a token minted for a different aud is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({ aud: "com.someone.else.service" }));

  assert.equal(
    await refusalReason(verify(token, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.AUDIENCE_MISMATCH,
  );
});

test("an audience that is not configured at all fails closed", async () => {
  // A missing APPLE_CLIENT_ID must never be read as "accept any audience".
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims());

  assert.equal(
    await refusalReason(verifyAppleIdToken(token, {
      audience: "",
      now: () => FIXED_NOW_MS,
      keyStore: makeStore(jwks, clock),
    })),
    APPLE_IDENTITY_REASONS.AUDIENCE_NOT_CONFIGURED,
  );
  assert.equal(jwks.state.calls, 0, "it should refuse before asking Apple for anything");
});

test("an extra configured audience (a native bundle id) is accepted", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({ aud: "com.example.rora.ios" }));

  const identity = await verify(token, {
    audience: [CLIENT_ID, "com.example.rora.ios"],
    keyStore: makeStore(jwks, clock),
  });
  assert.equal(identity.audience, "com.example.rora.ios");
});

test("a token from a different issuer is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({ iss: "https://appleid.apple.com.evil.example" }));

  assert.equal(
    await refusalReason(verify(token, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.ISSUER_MISMATCH,
  );
});

test("an expired token is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({
    iat: nowSec() - 4000,
    exp: nowSec() - 3600,
  }));

  assert.equal(
    await refusalReason(verify(token, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.TOKEN_EXPIRED,
  );
});

test("a token that verifies but is far too old to be this sign-in is refused", async () => {
  // Still inside `exp`, but issued an hour ago: it did not come from the
  // exchange we just performed, it came from wherever it was stored.
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({
    iat: nowSec() - 3600,
    exp: nowSec() + 600,
  }));

  assert.equal(
    await refusalReason(verify(token, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.ISSUED_AT_TOO_OLD,
  );
});

test("a token with no sub is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const claims = appleClaims();
  delete claims.sub;

  assert.equal(
    await refusalReason(verify(signToken(KEY_A, claims), { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.SUBJECT_MISSING,
  );
});

test("small clock skew is tolerated in both directions", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  // Apple's clock is 20s ahead of ours: iat is "in the future".
  const ahead = await verify(signToken(KEY_A, appleClaims({ iat: nowSec() + 20 })), { keyStore });
  assert.equal(ahead.subject, "001234.fedcba9876543210fedcba9876543210.1234");

  // Apple's clock is behind: the token expired 20 seconds ago.
  const behind = await verify(
    signToken(KEY_A, appleClaims({ iat: nowSec() - 30, exp: nowSec() - 20 })),
    { keyStore },
  );
  assert.equal(behind.subject, "001234.fedcba9876543210fedcba9876543210.1234");
});

// ═══════════════════════════════════════════════════════════════════════
// 3. Signature and token structure
// ═══════════════════════════════════════════════════════════════════════

test("a tampered signature is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims());
  const [header, payload, signature] = token.split(".");
  // Flip one character in the MIDDLE of the signature, keeping it valid
  // base64url so the structural checks all pass and the cryptography is what
  // refuses. Deliberately not the last character: base64url discards the
  // trailing padding bits of a 256-byte signature, so several spellings of the
  // final character decode to identical bytes and nothing would be tampered.
  const at = Math.floor(signature.length / 2);
  const flipped = `${signature.slice(0, at)}${signature[at] === "A" ? "B" : "A"}${signature.slice(at + 1)}`;
  assert.notEqual(flipped, signature);

  assert.equal(
    await refusalReason(verify(`${header}.${payload}.${flipped}`, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.SIGNATURE_INVALID,
  );
});

test("a tampered payload is refused even though the claims look perfect", async () => {
  // The real attack: keep Apple's signature, swap in someone else's `sub`.
  const jwks = makeJwks();
  const clock = makeClock();
  const [header, , signature] = signToken(KEY_A, appleClaims()).split(".");
  const forged = b64url(JSON.stringify(appleClaims({ sub: "victims.apple.subject.9999" })));

  assert.equal(
    await refusalReason(verify(`${header}.${forged}.${signature}`, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.SIGNATURE_INVALID,
  );
});

test('an "alg": "none" token is refused before any key is fetched', async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const header = b64url(JSON.stringify({ alg: "none", kid: KEY_A.kid, typ: "JWT" }));
  const payload = b64url(JSON.stringify(appleClaims()));

  assert.equal(
    await refusalReason(verify(`${header}.${payload}.`, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.ALGORITHM_UNSUPPORTED,
  );
  assert.equal(jwks.state.calls, 0);
});

test("a token signed with a key Apple never published is refused", async () => {
  // KEY_B is a perfectly valid RSA key — it is simply not Apple's. A verifier
  // that trusted the embedded kid, or the token's own key material, would
  // accept this.
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const token = signToken(KEY_B, appleClaims());

  assert.equal(
    await refusalReason(verify(token, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.SIGNING_KEY_UNKNOWN,
  );
});

test("a structurally broken token is named malformed, not failed", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  assert.equal(await refusalReason(verify("", { keyStore })), APPLE_IDENTITY_REASONS.TOKEN_MISSING);
  assert.equal(await refusalReason(verify("only.two", { keyStore })), APPLE_IDENTITY_REASONS.TOKEN_MALFORMED);
  assert.equal(
    await refusalReason(verify("not-base64url!.also!.nope!", { keyStore })),
    APPLE_IDENTITY_REASONS.HEADER_MALFORMED,
  );
});

test("a token header with no kid is refused", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify(appleClaims()));
  const signature = signBuffer("sha256", Buffer.from(`${header}.${payload}`, "ascii"), KEY_A.privateKey).toString("base64url");

  assert.equal(
    await refusalReason(verify(`${header}.${payload}.${signature}`, { keyStore: makeStore(jwks, clock) })),
    APPLE_IDENTITY_REASONS.KEY_ID_MISSING,
  );
});

// ═══════════════════════════════════════════════════════════════════════
// 4. Key rotation
// ═══════════════════════════════════════════════════════════════════════

test("an unknown kid forces a refresh, and the rotated key then verifies", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  // Warm the cache with the old key set.
  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  assert.equal(jwks.state.calls, 1);

  // Apple rotates. The next token is signed with a key we have never seen.
  jwks.state.keys = [KEY_A, KEY_B];
  clock.advance(90_000); // past the refresh cooldown

  const identity = await verify(signToken(KEY_B, appleClaims()), { keyStore });
  assert.equal(identity.subject, "001234.fedcba9876543210fedcba9876543210.1234");
  assert.equal(jwks.state.calls, 2, "the unknown kid must trigger exactly one refresh");
  assert.deepEqual(keyStore.stats().kids.sort(), [KEY_A.kid, KEY_B.kid].sort());
});

test("an unknown kid that is still unknown after a refresh is refused", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  clock.advance(90_000);

  // Apple is asked again and answers with the same key set: KEY_B genuinely is
  // not theirs.
  assert.equal(
    await refusalReason(verify(signToken(KEY_B, appleClaims()), { keyStore })),
    APPLE_IDENTITY_REASONS.SIGNING_KEY_UNKNOWN,
  );
  assert.equal(jwks.state.calls, 2, "it refreshed once before refusing");
});

test("a storm of unknown kids does not become a storm of requests to Apple", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock, { refreshCooldownMs: 60_000 });

  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  clock.advance(90_000);

  for (let i = 0; i < 5; i += 1) {
    await refusalReason(verify(signToken(KEY_B, appleClaims()), { keyStore }));
  }
  assert.equal(jwks.state.calls, 2, "one warm-up plus one refresh; the cooldown absorbs the rest");
});

test("an expired cache is refreshed on its own", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock, { cacheTtlMs: 1_000 });

  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  clock.advance(5_000);
  await verify(signToken(KEY_A, appleClaims()), { keyStore });

  assert.equal(jwks.state.calls, 2);
});

// ═══════════════════════════════════════════════════════════════════════
// 5. JWKS failure handling
// ═══════════════════════════════════════════════════════════════════════

test("a JWKS fetch failure is refused and is NOT cached as a success", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);
  jwks.state.failNext = 1;

  assert.equal(
    await refusalReason(verify(signToken(KEY_A, appleClaims()), { keyStore })),
    APPLE_IDENTITY_REASONS.JWKS_UNAVAILABLE,
  );
  // The cache must still be empty and, crucially, must not believe it was
  // refreshed. If `fetchedAt` had advanced, the next TTL's worth of sign-ins
  // would all fail against an empty key set even after Apple recovered.
  assert.equal(keyStore.stats().fetchedAt, 0, "a failed fetch must never look like a successful one");
  assert.deepEqual(keyStore.stats().kids, []);

  // Apple recovers; the very next attempt succeeds.
  const identity = await verify(signToken(KEY_A, appleClaims()), { keyStore });
  assert.equal(identity.subject, "001234.fedcba9876543210fedcba9876543210.1234");
  assert.ok(keyStore.stats().fetchedAt > 0);
});

test("a non-200 from Apple's JWKS endpoint is a named refusal", async () => {
  const clock = makeClock();
  const keyStore = createAppleKeyStore({
    now: () => clock.ms,
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
  });

  assert.equal(
    await refusalReason(verify(signToken(KEY_A, appleClaims()), { keyStore })),
    APPLE_IDENTITY_REASONS.JWKS_UNAVAILABLE,
  );
});

test("a JWKS document with no usable RSA key is named malformed", async () => {
  const clock = makeClock();
  const keyStore = createAppleKeyStore({
    now: () => clock.ms,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ keys: [{ kty: "EC", kid: "x" }] }) }),
  });

  assert.equal(
    await refusalReason(verify(signToken(KEY_A, appleClaims()), { keyStore })),
    APPLE_IDENTITY_REASONS.JWKS_MALFORMED,
  );
});

test("a key already held is still usable while Apple is unreachable", async () => {
  // An RSA public key does not become wrong because a web server is down.
  // Failing every sign-in during an Apple blip is the worse outcome.
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock, { cacheTtlMs: 1_000 });

  await verify(signToken(KEY_A, appleClaims()), { keyStore });
  clock.advance(5_000);
  jwks.state.failNext = 1;

  const identity = await verify(signToken(KEY_A, appleClaims()), { keyStore });
  assert.equal(identity.subject, "001234.fedcba9876543210fedcba9876543210.1234");
});

test("concurrent misses share a single fetch", async () => {
  const jwks = makeJwks([KEY_A]);
  const clock = makeClock();
  const keyStore = makeStore(jwks, clock);

  await Promise.all([
    verify(signToken(KEY_A, appleClaims()), { keyStore }),
    verify(signToken(KEY_A, appleClaims({ sub: "b.1" })), { keyStore }),
    verify(signToken(KEY_A, appleClaims({ sub: "c.1" })), { keyStore }),
  ]);

  assert.equal(jwks.state.calls, 1, "a cold start must not multiply by the number of simultaneous sign-ins");
});

// ═══════════════════════════════════════════════════════════════════════
// 6. Nonce
// ═══════════════════════════════════════════════════════════════════════

test("a matching nonce is accepted and recorded as checked", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const nonce = randomBytes(32).toString("base64url");
  const token = signToken(KEY_A, appleClaims({ nonce }));

  const identity = await verify(token, { keyStore: makeStore(jwks, clock), expectedNonce: nonce });
  assert.equal(identity.nonceChecked, true);
});

test("a token with the WRONG nonce is refused", async () => {
  // This is the replay case: a token that is genuinely Apple's, genuinely
  // signed, genuinely for us — but minted for a different round trip.
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({ nonce: randomBytes(32).toString("base64url") }));

  assert.equal(
    await refusalReason(verify(token, {
      keyStore: makeStore(jwks, clock),
      expectedNonce: randomBytes(32).toString("base64url"),
    })),
    APPLE_IDENTITY_REASONS.NONCE_MISMATCH,
  );
});

test("a token with NO nonce is refused when one was requested", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims());

  assert.equal(
    await refusalReason(verify(token, {
      keyStore: makeStore(jwks, clock),
      expectedNonce: randomBytes(32).toString("base64url"),
    })),
    APPLE_IDENTITY_REASONS.NONCE_MISSING,
  );
});

test("requireNonce with no expected value fails closed", async () => {
  // The session lost its nonce (a dropped cookie, an expired entry). That must
  // refuse, not quietly skip the check.
  const jwks = makeJwks();
  const clock = makeClock();
  const token = signToken(KEY_A, appleClaims({ nonce: "anything" }));

  assert.equal(
    await refusalReason(verify(token, {
      keyStore: makeStore(jwks, clock),
      expectedNonce: "",
      requireNonce: true,
    })),
    APPLE_IDENTITY_REASONS.NONCE_MISSING,
  );
});

test("a nonce in the token is ignored when none was requested", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const identity = await verify(signToken(KEY_A, appleClaims({ nonce: "left-over" })), {
    keyStore: makeStore(jwks, clock),
  });
  assert.equal(identity.nonceChecked, false);
});

// ═══════════════════════════════════════════════════════════════════════
// 7. Profile extraction — the shared shape
// ═══════════════════════════════════════════════════════════════════════

test("a first authorization produces a full profile in the shared shape", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const identity = await verify(signToken(KEY_A, appleClaims()), { keyStore: makeStore(jwks, clock) });

  const profile = extractAppleProfile(
    identity,
    '{"name":{"firstName":"Ada","lastName":"Lovelace"},"email":"ada@example.com"}',
  );

  assert.equal(profile.provider, "apple");
  assert.equal(profile.providerUserId, "001234.fedcba9876543210fedcba9876543210.1234");
  assert.equal(profile.email, "ada@example.com");
  assert.equal(profile.emailVerified, true);
  assert.equal(profile.name, "Ada Lovelace");
  assert.equal(profile.avatar, null, "Apple never supplies a photo");

  assert.deepEqual(
    Object.keys(profile).sort(),
    Object.keys(extractGoogleProfile({ id: "1", emails: [] })).sort(),
    "handleOAuthCallback treats the providers interchangeably, so the field sets must match",
  );
});

test("a repeat login has no name payload and must not invent one", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const identity = await verify(signToken(KEY_A, appleClaims()), { keyStore: makeStore(jwks, clock) });

  for (const payload of [undefined, null, "", "{}", "not json at all", '{"name":{}}']) {
    const profile = extractAppleProfile(identity, payload);
    assert.equal(profile.name, null, `payload ${JSON.stringify(payload)} should yield no name`);
    assert.equal(profile.providerUserId, identity.subject, "the subject still identifies the account");
    assert.equal(profile.email, "ada@example.com", "the email comes from the token, not the payload");
  }
});

test("a private relay address is carried through as an ordinary address", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const relay = "ab12cd34ef@privaterelay.appleid.com";
  const identity = await verify(
    signToken(KEY_A, appleClaims({ email: relay, is_private_email: "true" })),
    { keyStore: makeStore(jwks, clock) },
  );

  assert.equal(identity.isPrivateEmail, true);
  assert.equal(extractAppleProfile(identity, null).email, relay);
  assert.equal(extractAppleProfile(identity, null).emailVerified, true);
  assert.equal(isApplePrivateRelayEmail(relay), true);
  assert.equal(isApplePrivateRelayEmail("ada@example.com"), false);
});

test("a sign-in with no email at all yields null, never a placeholder", async () => {
  const jwks = makeJwks();
  const clock = makeClock();
  const claims = appleClaims();
  delete claims.email;
  delete claims.email_verified;

  const identity = await verify(signToken(KEY_A, claims), { keyStore: makeStore(jwks, clock) });
  assert.equal(identity.email, null);
  assert.equal(identity.emailVerified, false);

  const profile = extractAppleProfile(identity, null);
  assert.equal(profile.email, null);
  assert.equal(profile.emailVerified, false);
  assert.equal(profile.providerUserId, identity.subject);
});

test("SECURITY: the unsigned user payload cannot override the signed email", async () => {
  // The `user` form field is attacker-controllable in a way the id_token is
  // not. If it could set the address, anyone could claim someone else's.
  const jwks = makeJwks();
  const clock = makeClock();
  const identity = await verify(signToken(KEY_A, appleClaims()), { keyStore: makeStore(jwks, clock) });

  const profile = extractAppleProfile(
    identity,
    '{"name":{"firstName":"Mal","lastName":"Lory"},"email":"victim@example.com"}',
  );
  assert.equal(profile.email, "ada@example.com", "only the signed token decides the address");
});

test("a partial name payload still produces something usable", () => {
  const identity = { subject: "s.1", email: null, emailVerified: false };
  assert.equal(extractAppleProfile(identity, '{"name":{"firstName":"Ada"}}').name, "Ada");
  assert.equal(extractAppleProfile(identity, '{"name":{"lastName":"Lovelace"}}').name, "Lovelace");
});

test("parseAppleUserPayload accepts both the JSON string and an object", () => {
  const fromString = parseAppleUserPayload('{"name":{"firstName":"Ada","lastName":"L"},"email":"A@Example.com"}');
  assert.deepEqual(fromString, { firstName: "Ada", lastName: "L", email: "a@example.com" });
  assert.deepEqual(parseAppleUserPayload(fromString), fromString, "re-parsing an already-parsed payload is a no-op");
  assert.equal(parseAppleUserPayload("[]"), null);
  assert.equal(parseAppleUserPayload("{"), null);
  assert.equal(parseAppleUserPayload(null), null);
});

// ═══════════════════════════════════════════════════════════════════════
// 8. The client secret
// ═══════════════════════════════════════════════════════════════════════

const EC_KEY = generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

function secretProvider(clock, overrides = {}) {
  return createAppleClientSecretProvider({
    teamId: "TEAMID1234",
    clientId: CLIENT_ID,
    keyId: "KEYID56789",
    privateKey: EC_KEY.privateKey,
    now: () => clock.ms,
    ...overrides,
  });
}

test("the client secret is a well-formed ES256 JWT with Apple's required claims", () => {
  const clock = makeClock();
  const token = secretProvider(clock).get();

  const [header, payload] = token.split(".").slice(0, 2)
    .map((s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8")));

  assert.equal(header.alg, "ES256");
  assert.equal(header.kid, "KEYID56789");
  assert.equal(payload.iss, "TEAMID1234", "iss is the TEAM id");
  assert.equal(payload.sub, CLIENT_ID, "sub is the CLIENT id");
  assert.equal(payload.aud, "https://appleid.apple.com");
  assert.equal(payload.iat, Math.floor(clock.ms / 1000));
  assert.ok(payload.exp > payload.iat);

  // The signature must be the raw 64-byte r||s pair, not DER. A DER signature
  // here is what Apple answers `invalid_client` to, with no further clue.
  assert.equal(Buffer.from(token.split(".")[2], "base64url").length, 64);
});

test("the secret is reused until it is close to expiry, then re-minted", () => {
  const clock = makeClock();
  const provider = secretProvider(clock, { ttlSec: 600, refreshMarginSec: 60 });

  const first = provider.get();
  clock.advance(60_000);
  assert.equal(provider.get(), first, "a secret with minutes left must not be re-minted");
  assert.equal(provider.mintCount(), 1);

  // Step to inside the refresh margin.
  clock.advance(500_000);
  const second = provider.get();
  assert.notEqual(second, first, "a secret near expiry must be replaced before it can fail an exchange");
  assert.equal(provider.mintCount(), 2);
});

test("a missing or unusable key is refused at construction, not at sign-in time", () => {
  const clock = makeClock();
  for (const [field, value] of [["teamId", ""], ["clientId", ""], ["keyId", ""], ["privateKey", ""]]) {
    assert.throws(
      () => secretProvider(clock, { [field]: value }),
      (err) => err instanceof AppleClientSecretError,
      `a missing ${field} must fail loudly`,
    );
  }
  assert.throws(
    () => secretProvider(clock, { privateKey: "-----BEGIN PRIVATE KEY-----\nnope\n-----END PRIVATE KEY-----" }),
    (err) => err instanceof AppleClientSecretError && err.reason === "private_key_unreadable",
  );
});

test("an RSA key is refused: Apple requires ES256", () => {
  const clock = makeClock();
  assert.throws(
    () => secretProvider(clock, { privateKey: KEY_A.privateKeyPem }),
    (err) => err instanceof AppleClientSecretError && err.reason === "private_key_wrong_type",
  );
});

test("a key pasted with literal \\n escapes is still readable", () => {
  // Railway and Vercel both store multi-line secrets this way. Without the
  // unescape, the only symptom is an opaque PEM error.
  const escaped = EC_KEY.privateKey.replace(/\n/g, "\\n");
  assert.equal(normalizeApplePrivateKey(escaped), EC_KEY.privateKey.trim());
  assert.doesNotThrow(() => secretProvider(makeClock(), { privateKey: escaped }));
});

test("the secret's lifetime is bounded below Apple's six-month ceiling", () => {
  const clock = makeClock();
  const provider = secretProvider(clock, { ttlSec: 999_999_999 });
  const payload = JSON.parse(Buffer.from(provider.get().split(".")[1], "base64url").toString("utf8"));
  assert.ok(payload.exp - payload.iat <= 15_777_000, "Apple rejects anything longer outright");
});
