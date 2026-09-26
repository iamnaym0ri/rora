/**
 * Sign in with Apple — the round trip, driven through REAL passport.
 *
 *   node --test tests/appleOAuthFlow.test.mjs
 *
 * appleIdentity.test.mjs proves the token verification. This file proves the
 * thing around it: that the strategy registers, that the authorize leg asks
 * Apple for the right shape, that a form_post callback produces the shared
 * profile, and that a replayed or forged callback does not.
 *
 * It runs `passport.authenticate("apple", ...)` rather than calling the
 * strategy directly, on purpose. passport executes `Object.create(strategy)`
 * and calls `authenticate()` on the DERIVED object
 * (passport/lib/middleware/authenticate.js:195), so anything stored as a
 * private class field is unreachable at request time. A strategy that looks
 * correct in isolation can fail on its very first real sign-in for that reason
 * alone, and only running it through passport catches it.
 *
 * Apple itself is stubbed at the two network edges — the JWKS endpoint and the
 * token endpoint — and nothing else. The signing, the verification, the state
 * store and the nonce are all the production code paths.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign as signBuffer } from "node:crypto";
import passport from "passport";

import { AppleStrategy } from "../roraArch/services/appleOAuthStrategy.js";
import { OAuthStateStore } from "../roraArch/contracts/oauthStateStore.js";
import { createAppleKeyStore } from "../roraArch/contracts/appleIdentity.js";

const CLIENT_ID = "com.example.rora.service";
const CALLBACK_URL = "https://api.example.com/rora/main/auth/apple/callback";
const STRATEGY_NAME = "apple-flow-test";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KID = "apple-flow-test-key";
const JWK = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "RS256", use: "sig" };

const b64url = (value) => Buffer.from(value).toString("base64url");

function signIdToken(claims) {
  const header = b64url(JSON.stringify({ alg: "RS256", kid: KID, typ: "JWT" }));
  const payload = b64url(JSON.stringify(claims));
  const signature = signBuffer("sha256", Buffer.from(`${header}.${payload}`, "ascii"), privateKey).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

/** What the stub Apple will assert on the next token exchange. */
const apple = { nonce: null, tokenCalls: 0, lastTokenBody: null, sub: "001999.abcabcabcabc.0001" };

passport.use(
  STRATEGY_NAME,
  new AppleStrategy(
    {
      name: STRATEGY_NAME,
      clientId: CLIENT_ID,
      clientSecret: () => "minted.client.secret",
      callbackUrl: CALLBACK_URL,
      scope: ["name", "email"],
      stateStore: new OAuthStateStore("apple"),
      keyStore: createAppleKeyStore({
        fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ keys: [JWK] }) }),
      }),
      fetchImpl: async (_url, init) => {
        apple.tokenCalls += 1;
        apple.lastTokenBody = new URLSearchParams(init.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: "at", refresh_token: "rt", expires_in: 3600,
            id_token: signIdToken({
              iss: "https://appleid.apple.com",
              aud: CLIENT_ID,
              sub: apple.sub,
              iat: Math.floor(Date.now() / 1000) - 3,
              exp: Math.floor(Date.now() / 1000) + 600,
              email: "ada@privaterelay.appleid.com",
              email_verified: "true",
              is_private_email: "true",
              nonce: apple.nonce,
            }),
          }),
        };
      },
    },
    (req, tokens, identity, profile, done) => done(null, profile),
  ),
);

/** A session that behaves like express-session's: async save, plain properties. */
const makeSession = () => ({ save(cb) { setImmediate(() => cb(null)); } });

/**
 * Run one request through passport and resolve with whatever the strategy did:
 * a redirect (the authorize leg) or a success/failure (the callback leg).
 */
function drive(req, { withCallback = true } = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("the strategy neither redirected, succeeded nor failed")),
      5000,
    );
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(key, value) { this.headers[String(key).toLowerCase()] = value; },
      // passport's own `redirect` writes the Location header and ends the
      // response; it does not call res.redirect().
      end() { clearTimeout(timer); resolve({ kind: "redirect", status: this.statusCode, location: this.headers.location }); },
      redirect(url) { clearTimeout(timer); resolve({ kind: "redirect", status: 302, location: url }); },
    };
    const handler = withCallback
      ? passport.authenticate(STRATEGY_NAME, { session: false }, (err, user, info) => {
        clearTimeout(timer);
        resolve({ kind: "callback", err, user, info });
      })
      : passport.authenticate(STRATEGY_NAME, { session: false });
    handler(req, res, (err) => {
      clearTimeout(timer);
      reject(err || new Error("the strategy fell through to next()"));
    });
  });
}

const startRequest = (session) => ({ method: "GET", query: {}, body: {}, session, headers: {} });
const callbackRequest = (session, body) => ({ method: "POST", query: {}, body, session, headers: {} });

/**
 * Do the authorize leg and hand back the state Apple would echo, plus the
 * nonce — which the stub Apple is then told to embed, exactly as the real one
 * would.
 */
async function beginSignIn(session) {
  const start = await drive(startRequest(session), { withCallback: false });
  assert.equal(start.kind, "redirect");
  const url = new URL(start.location);
  apple.nonce = url.searchParams.get("nonce");
  return { url, state: url.searchParams.get("state"), nonce: apple.nonce };
}

// ═══════════════════════════════════════════════════════════════════════

test("the strategy registers under a name passport can resolve", () => {
  // requireStrategy() in mainController.js gates every start route on exactly
  // this lookup; without it the route throws "Unknown authentication strategy"
  // and renders a 500 HTML page.
  assert.ok(passport._strategy(STRATEGY_NAME));
});

test("the authorize leg asks Apple for the right thing", async () => {
  const session = makeSession();
  const { url, state, nonce } = await beginSignIn(session);

  assert.equal(`${url.origin}${url.pathname}`, "https://appleid.apple.com/auth/authorize");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(
    url.searchParams.get("response_mode"), "form_post",
    "requesting name/email obliges Apple to use form_post; a query-mode request is rejected outright",
  );
  assert.equal(url.searchParams.get("scope"), "name email");
  assert.equal(url.searchParams.get("client_id"), CLIENT_ID);
  assert.equal(url.searchParams.get("redirect_uri"), CALLBACK_URL);

  assert.ok(state && state.length >= 32, "a CSRF state must be issued");
  assert.ok(nonce && nonce.length >= 32, "a per-attempt nonce must be issued");
  assert.equal(session["oauthState:apple"].state, state, "state is held in the session, not just in the URL");
  assert.equal(session.appleAuthNonce.value, nonce, "the nonce is held in the session so the token can be matched to it");
});

test("a form_post callback produces the shared profile shape", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);
  const before = apple.tokenCalls;

  const result = await drive(callbackRequest(session, {
    code: "apple-authorization-code",
    state,
    user: '{"name":{"firstName":"Ada","lastName":"Lovelace"},"email":"ada@example.com"}',
  }));

  assert.equal(result.err, null, String(result.err?.message || ""));
  assert.ok(result.user, `the callback failed: ${JSON.stringify(result.info)}`);
  assert.deepEqual(
    Object.keys(result.user).sort(),
    ["avatar", "email", "emailVerified", "name", "provider", "providerUserId"],
    "handleOAuthCallback destructures this shape and treats all providers alike",
  );
  assert.equal(result.user.provider, "apple");
  assert.equal(result.user.providerUserId, apple.sub);
  assert.equal(result.user.name, "Ada Lovelace", "the first authorization is the only time Apple sends a name");
  assert.equal(result.user.emailVerified, true);
  assert.equal(result.user.avatar, null);

  assert.equal(apple.tokenCalls, before + 1);
  assert.equal(apple.lastTokenBody.get("grant_type"), "authorization_code");
  assert.equal(apple.lastTokenBody.get("redirect_uri"), CALLBACK_URL);
  assert.equal(
    apple.lastTokenBody.get("client_secret"), "minted.client.secret",
    "the client secret is resolved per exchange, not held as a value",
  );

  assert.equal(session.appleAuthNonce, undefined, "the nonce is single-use");
  assert.equal(session["oauthState:apple"], undefined, "the state is single-use");
});

test("SECURITY: the unsigned user payload cannot override the signed email", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);

  const result = await drive(callbackRequest(session, {
    code: "apple-authorization-code",
    state,
    user: '{"name":{"firstName":"Mal"},"email":"victim@example.com"}',
  }));

  assert.ok(result.user);
  assert.equal(
    result.user.email, "ada@privaterelay.appleid.com",
    "the `user` form field is not signed; only the id_token decides the address",
  );
});

test("a private relay address arrives as an ordinary, usable address", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);
  const result = await drive(callbackRequest(session, { code: "c", state }));

  assert.ok(result.user);
  assert.ok(result.user.email.endsWith("@privaterelay.appleid.com"));
  assert.equal(result.user.emailVerified, true, "a relay address is a real, verified address");
});

test("a repeat sign-in carries no name and must not invent one", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);

  // No `user` field: this is every sign-in after the first, for ever.
  const result = await drive(callbackRequest(session, { code: "c", state }));

  assert.ok(result.user);
  assert.equal(result.user.name, null);
  assert.equal(result.user.providerUserId, apple.sub, "the subject still identifies the same account");
});

test("SECURITY: a replayed callback is refused", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);
  const body = { code: "apple-authorization-code", state };

  const first = await drive(callbackRequest(session, body));
  assert.ok(first.user);

  const second = await drive(callbackRequest(session, body));
  assert.equal(second.user, false, "a spent state must not authenticate anybody a second time");
  assert.match(second.info?.message || "", /state/i, "the message must classify as oauth_state_mismatch");
});

test("SECURITY: a forged cross-site POST is refused", async () => {
  // This is the request the CSRF exemption makes possible, and the reason the
  // exemption is safe: the attacker cannot know the victim's session state.
  const result = await drive(callbackRequest(makeSession(), {
    code: "attacker-code",
    state: "attacker-chosen-state",
  }));

  assert.equal(result.user, false);
  assert.match(result.info?.message || "", /state/i);
});

test("SECURITY: a genuine Apple token from a DIFFERENT attempt is refused", async () => {
  // State alone does not catch this: the state is valid for THIS round trip.
  // Only the nonce ties the signed token to the attempt that asked for it.
  const first = makeSession();
  await beginSignIn(first);
  const staleNonce = apple.nonce;

  const second = makeSession();
  const { state } = await beginSignIn(second);
  apple.nonce = staleNonce; // Apple hands back a token minted for the first attempt.

  const result = await drive(callbackRequest(second, { code: "c", state }));

  assert.equal(result.user, false);
  assert.equal(result.info?.name, "AppleIdentityError", "classifyOAuthFailure keys on this name");
  assert.equal(result.info?.reason, "nonce_mismatch");
});

test("a cancelled sign-in comes back as a failure, not an error", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);

  const result = await drive(callbackRequest(session, { error: "user_cancelled_login", state }));

  assert.equal(result.err, null, "a person changing their mind is not a server error");
  assert.equal(result.user, false);
  // classifyOAuthFailure reads `error` off the request body for Apple and turns
  // this into oauth_cancelled, which has its own copy.
  assert.match(result.info?.message || "", /user_cancelled_login/);
});

test("a cancellation that cannot be tied to a round trip is refused too", async () => {
  // Apple saying "cancelled" is still an unauthenticated POST from the open
  // internet. Acting on it without a state check would let anyone clear
  // somebody else's pending sign-in.
  const result = await drive(callbackRequest(makeSession(), { error: "user_cancelled_login" }));
  assert.equal(result.user, false);
  assert.match(result.info?.message || "", /state/i);
});

test("a POST with no code and no error still fails closed", async () => {
  const session = makeSession();
  const { state } = await beginSignIn(session);
  const result = await drive(callbackRequest(session, { state }));
  assert.equal(result.user, false);
  assert.match(result.info?.message || "", /no authorization code/i);
});

test("the strategy stores nothing in private class fields", () => {
  // The Object.create trap, asserted directly rather than only implied by the
  // tests above passing.
  const instance = passport._strategy(STRATEGY_NAME);
  const derived = Object.create(instance);
  assert.equal(derived._clientId, CLIENT_ID, "configuration must be reachable through the prototype link");
  assert.equal(typeof derived.authenticate, "function");
});
