/**
 * Sign in with Apple — a passport Strategy written in-repo.
 *
 * WHY THIS ISN'T AN npm PACKAGE
 * -----------------------------
 * `passport-apple` is not a dependency here and adding one to the auth path
 * was ruled out. It would also not save much: Apple's flow differs from the
 * OAuth2 shape `passport-oauth2` implements in three ways that each need
 * custom handling anyway.
 *
 *   1. The client secret is a JWT WE mint, per exchange, and it expires.
 *      See appleClientSecret.js.
 *   2. The identity is an `id_token`, not a userinfo call. There is nothing to
 *      GET; the token is the answer and it must be cryptographically verified.
 *      See appleIdentity.js.
 *   3. THE CALLBACK IS A POST. Asking Apple for the `name` or `email` scope
 *      forces `response_mode=form_post`, so Apple returns the person to us by
 *      auto-submitting an HTML form from appleid.apple.com. That is a
 *      cross-site POST, which has two consequences nothing else in this
 *      codebase has to think about:
 *
 *        (a) The route must parse `application/x-www-form-urlencoded`. The app
 *            only installs `express.json()` globally, so the Apple callback
 *            route mounts its own urlencoded parser (mainController.js).
 *        (b) The session cookie must be `SameSite=None; Secure` or the browser
 *            will not send it on that POST, and the OAuth state check then
 *            fails for every single sign-in. Production already sets
 *            SameSite=None (server.js). A local run with
 *            ALLOW_INSECURE_LOCAL_COOKIES=1 uses SameSite=Lax and therefore
 *            CANNOT complete an Apple sign-in — that is a property of the
 *            cookie, not a bug in this file.
 *
 * WHAT PROTECTS THE ROUND TRIP
 * ----------------------------
 * The same `OAuthStateStore` the Discord strategy uses (session-bound,
 * single-use, expiring, timing-safe) plus a per-attempt `nonce` that is echoed
 * inside the signed id_token. State proves the callback belongs to a round trip
 * this browser started; the nonce proves the id_token was minted for THAT round
 * trip and is not a replay of an older one.
 *
 * PASSPORT INTERNALS THAT CONSTRAIN THIS FILE
 * -------------------------------------------
 * passport's authenticate middleware runs `Object.create(strategy)` and calls
 * `authenticate()` on the DERIVED object (passport/lib/middleware/authenticate.js:195).
 * Private class fields live on the instance and are not reachable through that
 * prototype link, so this strategy uses `this._name`-style properties and
 * module-level functions only. A `#private` here would throw at the first
 * sign-in and not before.
 */

import { randomBytes } from "node:crypto";
import { verifyAppleIdToken, AppleIdentityError, APPLE_IDENTITY_REASONS } from "../contracts/appleIdentity.js";
import { extractAppleProfile, parseAppleUserPayload } from "../contracts/oauthContracts.js";

export const APPLE_AUTHORIZE_URL = "https://appleid.apple.com/auth/authorize";
export const APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";

/** Where the per-attempt nonce lives on the session. */
export const APPLE_NONCE_SESSION_KEY = "appleAuthNonce";

/** A nonce outlives a realistic consent screen and nothing more. */
const NONCE_TTL_MS = 15 * 60 * 1000;

/** Apple's token exchange gets one bounded shot. A sign-in must not hang. */
const DEFAULT_TOKEN_TIMEOUT_MS = 8_000;

/** The first-authorization `user` blob is a small JSON object; refuse anything else. */
const MAX_USER_PAYLOAD_BYTES = 4 * 1024;

function readParam(req, key) {
  const body = req?.body && typeof req.body === "object" ? req.body : null;
  const query = req?.query && typeof req.query === "object" ? req.query : null;
  const value = (body ? body[key] : undefined) ?? (query ? query[key] : undefined);
  return typeof value === "string" ? value.trim() : "";
}

function buildAuthorizeUrl({ authorizeUrl, clientId, callbackUrl, scope, state, nonce }) {
  const url = new URL(authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callbackUrl);
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  const scopeValue = (Array.isArray(scope) ? scope : String(scope || "").split(/\s+/))
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" ");
  if (scopeValue) {
    url.searchParams.set("scope", scopeValue);
    // Apple's rule, not ours: requesting `name` or `email` makes form_post
    // mandatory and a query-mode request is rejected outright. We set it
    // unconditionally when a scope is present so the two can never drift.
    url.searchParams.set("response_mode", "form_post");
  }
  return url.href;
}

function verifyState(stateStore, req, supplied) {
  return new Promise((resolve) => {
    try {
      stateStore.verify(req, supplied, (err, ok) => resolve(!err && ok === true));
    } catch {
      resolve(false);
    }
  });
}

/**
 * Take the nonce out of the session. Always removes it, whatever happens next —
 * a nonce that survives one callback is a nonce that can be replayed.
 */
function consumeNonce(req, key) {
  const stored = req?.session?.[key];
  if (req?.session && Object.prototype.hasOwnProperty.call(req.session, key)) {
    delete req.session[key];
  }
  if (!stored || typeof stored !== "object") return "";
  if (!Number.isFinite(Number(stored.expiresAt)) || Date.now() > Number(stored.expiresAt)) return "";
  return String(stored.value || "");
}

async function exchangeCode(strategy, code) {
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: strategy._callbackUrl,
    client_id: strategy._clientId,
    // Minted here, on demand, and re-minted automatically when close to
    // expiry. Never logged, never put on a response, never in an error.
    client_secret: strategy._clientSecret(),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), strategy._timeoutMs);
  let response;
  try {
    response = await strategy._fetch(strategy._tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: params.toString(),
      signal: controller.signal,
    });
  } catch (err) {
    // The word "network" is load-bearing: classifyOAuthFailure in
    // mainController.js reads it and answers `oauth_provider_unreachable`
    // rather than a generic failure.
    const error = new Error(`Apple token endpoint unreachable (network): ${err?.name || "Error"}`);
    error.name = "AppleTokenEndpointError";
    throw error;
  } finally {
    clearTimeout(timer);
  }

  if (!response || response.ok !== true) {
    // Apple's body on a failure carries `error` / `error_description`, which is
    // useful in a log and useless to a person. The phrase below is likewise
    // load-bearing for classifyOAuthFailure.
    let detail = "";
    try {
      const body = await response.json();
      detail = String(body?.error || "").trim();
    } catch { /* a non-JSON body tells us nothing extra */ }
    const error = new Error(
      `Failed to obtain access token from Apple (${response?.status ?? "no status"}${detail ? `: ${detail}` : ""})`,
    );
    error.name = "AppleTokenExchangeError";
    throw error;
  }

  let body;
  try {
    body = await response.json();
  } catch {
    const error = new Error("Failed to obtain access token from Apple (unreadable token response)");
    error.name = "AppleTokenExchangeError";
    throw error;
  }
  return body || {};
}

/**
 * @param {object} options
 * @param {string} options.clientId       the Services ID registered with Apple
 * @param {function|string} options.clientSecret  a provider function (preferred) or a literal
 * @param {string} options.callbackUrl    absolute https URL, registered with Apple
 * @param {string[]} [options.scope]      defaults to name + email
 * @param {object} options.stateStore     an OAuthStateStore
 * @param {object} [options.keyStore]     an Apple JWKS store (tests inject one)
 * @param {string[]} [options.additionalAudiences]  extra accepted `aud` values (native bundle ids)
 * @param {function} verify  (req, tokens, identity, profile, done)
 */
export class AppleStrategy {
  constructor(options = {}, verify) {
    if (typeof verify !== "function") {
      throw new TypeError("AppleStrategy requires a verify callback");
    }
    const clientId = String(options.clientId || "").trim();
    const callbackUrl = String(options.callbackUrl || "").trim();
    if (!clientId) throw new TypeError("AppleStrategy requires a clientId");
    if (!callbackUrl) throw new TypeError("AppleStrategy requires a callbackUrl");
    if (!options.stateStore || typeof options.stateStore.store !== "function") {
      throw new TypeError("AppleStrategy requires an OAuth state store");
    }
    const secret = options.clientSecret;
    if (typeof secret !== "function" && !String(secret || "").trim()) {
      throw new TypeError("AppleStrategy requires a clientSecret provider");
    }

    this.name = String(options.name || "apple");
    this._clientId = clientId;
    this._callbackUrl = callbackUrl;
    this._clientSecret = typeof secret === "function" ? secret : () => String(secret);
    this._scope = Array.isArray(options.scope) ? options.scope : ["name", "email"];
    this._stateStore = options.stateStore;
    this._keyStore = options.keyStore || null;
    this._audiences = [clientId, ...(Array.isArray(options.additionalAudiences) ? options.additionalAudiences : [])]
      .map((a) => String(a || "").trim())
      .filter(Boolean);
    this._authorizeUrl = String(options.authorizeUrl || APPLE_AUTHORIZE_URL);
    this._tokenUrl = String(options.tokenUrl || APPLE_TOKEN_URL);
    this._nonceKey = String(options.nonceSessionKey || APPLE_NONCE_SESSION_KEY);
    this._timeoutMs = Math.max(1000, Number(options.timeoutMs ?? DEFAULT_TOKEN_TIMEOUT_MS));
    this._fetch = typeof options.fetchImpl === "function"
      ? options.fetchImpl
      : (...args) => globalThis.fetch(...args);
    this._verify = verify;
  }

  authenticate(req, options = {}) {
    const providerError = readParam(req, "error");
    const code = readParam(req, "code");
    const isCallback = Boolean(providerError) || Boolean(code) || req.method === "POST";
    if (isCallback) {
      handleCallback(this, req, providerError, code).catch((err) => this.error(err));
      return;
    }
    handleAuthorize(this, req, options).catch((err) => this.error(err));
  }
}

function handleAuthorize(strategy, req, options) {
  return new Promise((resolve) => {
    if (!req.session) {
      strategy.error(new Error("Apple sign-in requires a session"));
      return resolve();
    }

    const nonce = randomBytes(32).toString("base64url");
    // Written BEFORE the state store runs, because the store's own
    // `req.session.save()` then persists both in a single write. Saving twice
    // would be a second round trip to the session table on every sign-in.
    req.session[strategy._nonceKey] = { value: nonce, expiresAt: Date.now() + NONCE_TTL_MS };

    strategy._stateStore.store(req, (err, state) => {
      if (err || !state) {
        strategy.error(err || new Error("Could not create OAuth state for Apple"));
        return resolve();
      }
      strategy.redirect(buildAuthorizeUrl({
        authorizeUrl: strategy._authorizeUrl,
        clientId: strategy._clientId,
        callbackUrl: strategy._callbackUrl,
        scope: options.scope || strategy._scope,
        state,
        nonce,
      }));
      return resolve();
    });
  });
}

async function handleCallback(strategy, req, providerError, code) {
  const suppliedState = readParam(req, "state");

  // The nonce is consumed FIRST and unconditionally. Whether this callback
  // succeeds, fails or was never ours, that nonce is spent.
  const expectedNonce = consumeNonce(req, strategy._nonceKey);

  // State is checked even on a provider error. Apple saying "the person
  // cancelled" is still an unauthenticated POST from the open internet; a
  // cancellation that cannot be tied to a round trip we started is noise, and
  // acting on it would let anyone clear a pending sign-in.
  const stateOk = await verifyState(strategy._stateStore, req, suppliedState);
  if (!stateOk) {
    return strategy.fail({ message: "OAuth state invalid, expired or account changed" }, 403);
  }

  if (providerError) {
    // classifyOAuthFailure reads `error` off the request itself and turns
    // `user_cancelled_login` into the cancellation copy, so the message here is
    // only ever a log line.
    return strategy.fail({ message: `Apple returned error "${providerError}"` }, 401);
  }

  if (!code) {
    return strategy.fail({ message: "Apple returned no authorization code" }, 400);
  }

  const tokens = await exchangeCode(strategy, code);

  const idToken = String(tokens.id_token || "").trim();
  if (!idToken) {
    // Shaped as an identity failure rather than an exchange failure: Apple
    // answered 200 and simply did not assert an identity.
    return strategy.fail({
      name: "AppleIdentityError",
      reason: APPLE_IDENTITY_REASONS.TOKEN_MISSING,
      message: "Apple token response carried no id_token",
    }, 401);
  }

  let identity;
  try {
    identity = await verifyAppleIdToken(idToken, {
      audience: strategy._audiences,
      expectedNonce,
      // A nonce is ALWAYS required. We always send one, so a token without one
      // did not come from a round trip this server started.
      requireNonce: true,
      ...(strategy._keyStore ? { keyStore: strategy._keyStore } : {}),
    });
  } catch (err) {
    if (err instanceof AppleIdentityError) {
      return strategy.fail({
        name: "AppleIdentityError",
        reason: err.reason,
        message: `Apple id_token did not verify (${err.reason})`,
      }, 401);
    }
    throw err;
  }

  // The `user` field is the ONLY time Apple ever tells us a person's name, and
  // it arrives once, on the very first authorization, in this POST body. It is
  // NOT signed — the id_token is. So it is used for the display-name
  // suggestion and nothing else; the email and the subject come from the token.
  const rawUser = readParam(req, "user");
  const userPayload = Buffer.byteLength(rawUser, "utf8") <= MAX_USER_PAYLOAD_BYTES
    ? parseAppleUserPayload(rawUser)
    : null;

  const profile = extractAppleProfile(identity, userPayload);

  return strategy._verify(req, tokens, identity, profile, (err, user, info) => {
    if (err) return strategy.error(err);
    if (!user) return strategy.fail(info);
    return strategy.success(user, info);
  });
}
