/**
 * OAuth contract test.
 *
 * Before this file there was NO automated coverage of the authentication
 * onboarding surface at all — not the profile extractors, not the redirect
 * guard, not the intent vocabulary. The two defects that shipped because of
 * that (account linking that could never fire, and an error code with no copy
 * anywhere in the SPA) are both pinned here.
 *
 * This is a no-DB contract test: it asserts on pure functions and on the source
 * of the route table. It cannot prove the live flow works — only a browser run
 * can do that — but it does prove the things that were silently wrong.
 *
 *   node tests/authOAuthContract.mjs
 */

import assert from "node:assert/strict";
import "./noExternalServices.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const repoFile = (p) => resolve(HERE, "..", p);
const frontendFile = (p) => resolve(HERE, "..", "..", "rora-frontend", p);

// The redirect guard reads the frontend origin from the environment at call
// time, so this has to be set before the module is exercised.
process.env.FRONTEND_ORIGIN = "https://rorasocial.com";

const { extractGoogleProfile, extractDiscordProfile, SUPPORTED_PROVIDERS, isValidProvider } =
  await import("../roraArch/contracts/oauthContracts.js");
const { resolveFrontendRedirectTarget, appendQueryParams } =
  await import("../roraArch/contracts/oauthRedirects.js");

let passed = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    failures.push({ name, message: err?.message || String(err) });
  }
}

// ═══════════════════════════════════════════════════════════════════════
// 1. Profile extraction — against the shapes the real packages produce
// ═══════════════════════════════════════════════════════════════════════

// Exactly what passport-google-oauth20's lib/profile/openid.js builds from the
// OpenID userinfo response. If the package changes this shape, this fails.
const GOOGLE_PROFILE = {
  id: "104729384756102938475",
  displayName: "Ada Lovelace",
  name: { familyName: "Lovelace", givenName: "Ada" },
  emails: [{ value: "ada@example.com", verified: true }],
  photos: [{ value: "https://lh3.googleusercontent.com/a/abc123" }],
};

// Exactly what passport-discord-auth's userProfile() builds from /users/@me.
const DISCORD_PROFILE = {
  provider: "discord",
  id: "289476152938475610",
  username: "ada",
  global_name: "Ada",
  discriminator: "0",
  avatar: "a1b2c3d4e5f6",
  email: "ada@example.com",
  verified: true,
};

check("google profile normalizes to the shared shape", () => {
  const out = extractGoogleProfile(GOOGLE_PROFILE);
  assert.equal(out.provider, "google");
  assert.equal(out.providerUserId, "104729384756102938475");
  assert.equal(out.email, "ada@example.com");
  assert.equal(out.emailVerified, true);
  assert.equal(out.name, "Ada Lovelace");
  assert.equal(out.avatar, "https://lh3.googleusercontent.com/a/abc123");
});

check("google providerUserId is always a string", () => {
  // The unique index is on text; a numeric id here would still insert, but the
  // lookup on the next sign-in would compare differently.
  const out = extractGoogleProfile({ ...GOOGLE_PROFILE, id: 12345 });
  assert.equal(typeof out.providerUserId, "string");
  assert.equal(out.providerUserId, "12345");
});

check("google unverified email is reported as unverified", () => {
  const out = extractGoogleProfile({
    ...GOOGLE_PROFILE,
    emails: [{ value: "ada@example.com", verified: false }],
  });
  assert.equal(out.emailVerified, false);
});

check("google profile with no email does not invent one", () => {
  const out = extractGoogleProfile({ ...GOOGLE_PROFILE, emails: undefined });
  assert.equal(out.email, null);
});

check("google prefers a verified address over an unverified one", () => {
  const out = extractGoogleProfile({
    ...GOOGLE_PROFILE,
    emails: [
      { value: "unverified@example.com", verified: false },
      { value: "verified@example.com", verified: true },
    ],
  });
  assert.equal(out.email, "verified@example.com");
  assert.equal(out.emailVerified, true);
});

check("discord profile normalizes to the same shape", () => {
  const out = extractDiscordProfile(DISCORD_PROFILE);
  assert.equal(out.provider, "discord");
  assert.equal(out.providerUserId, "289476152938475610");
  assert.equal(out.email, "ada@example.com");
  assert.equal(out.emailVerified, true);
  assert.equal(out.name, "Ada");
  assert.equal(out.avatar, "https://cdn.discordapp.com/avatars/289476152938475610/a1b2c3d4e5f6.png");
});

check("discord falls back to username when global_name is absent", () => {
  const out = extractDiscordProfile({ ...DISCORD_PROFILE, global_name: null });
  assert.equal(out.name, "ada");
});

check("discord account with no avatar yields null, not a broken URL", () => {
  const out = extractDiscordProfile({ ...DISCORD_PROFILE, avatar: null });
  assert.equal(out.avatar, null);
});

check("both extractors agree on the field set", () => {
  const g = Object.keys(extractGoogleProfile(GOOGLE_PROFILE)).sort();
  const d = Object.keys(extractDiscordProfile(DISCORD_PROFILE)).sort();
  assert.deepEqual(g, d, "the callback treats these interchangeably, so they must match");
});

check("provider allowlist covers exactly the three wired providers", () => {
  // handleOAuthCallback refuses any provider not named here, so this list — not
  // the route table and not the strategy registration — is what decides whether
  // a provider can reach an account at all.
  assert.deepEqual([...SUPPORTED_PROVIDERS].sort(), ["apple", "discord", "google"]);
  assert.equal(isValidProvider("GOOGLE"), true);
  assert.equal(isValidProvider("APPLE"), true);
  assert.equal(isValidProvider("facebook"), false);
});

check("REGRESSION: provider display names are a map, not a two-way ternary", async () => {
  // `p === "google" ? "Google" : "Discord"` labelled every provider that was
  // not Google as Discord. Adding a third provider turned that into telling an
  // Apple user to sign in with a service they have never used.
  const { describeProviders } = await import("../roraArch/contracts/oauthContracts.js");
  assert.equal(describeProviders(["apple"]), "Apple");
  assert.equal(describeProviders(["google"]), "Google");
  assert.equal(describeProviders(["discord"]), "Discord");
  assert.equal(describeProviders(["google", "apple"]), "Google or Apple");
  assert.equal(describeProviders(["facebook"]), "another sign-in method");
});

const { extractAppleProfile, parseAppleUserPayload } =
  await import("../roraArch/contracts/oauthContracts.js");

// What verifyAppleIdToken returns once an id_token has been checked. Apple has
// no profile endpoint — this IS the profile.
const APPLE_IDENTITY = {
  provider: "apple",
  subject: "001234.fedcba9876543210fedcba9876543210.1234",
  email: "ada@example.com",
  emailVerified: true,
  isPrivateEmail: false,
};

check("apple profile normalizes to the same shape as the other two", () => {
  const out = extractAppleProfile(
    APPLE_IDENTITY,
    '{"name":{"firstName":"Ada","lastName":"Lovelace"},"email":"ada@example.com"}',
  );
  assert.equal(out.provider, "apple");
  assert.equal(out.providerUserId, "001234.fedcba9876543210fedcba9876543210.1234");
  assert.equal(out.email, "ada@example.com");
  assert.equal(out.emailVerified, true);
  assert.equal(out.name, "Ada Lovelace");
  assert.equal(out.avatar, null, "Apple never supplies a photo");
  assert.deepEqual(
    Object.keys(out).sort(),
    Object.keys(extractGoogleProfile(GOOGLE_PROFILE)).sort(),
    "the callback treats all three interchangeably, so the field sets must match",
  );
});

check("REGRESSION: an already-parsed Apple name payload survives a second pass", () => {
  // The callback parses Apple's `user` field and hands the RESULT to
  // extractAppleProfile, which parses again. Reading only Apple's nested wire
  // shape made that second pass return empty strings — and because Apple sends
  // a name exactly once, ever, the name would have been lost permanently.
  const parsed = parseAppleUserPayload('{"name":{"firstName":"Ada","lastName":"Lovelace"}}');
  assert.equal(extractAppleProfile(APPLE_IDENTITY, parsed).name, "Ada Lovelace");
});

check("a repeat Apple login carries no name and must not invent one", () => {
  assert.equal(extractAppleProfile(APPLE_IDENTITY, null).name, null);
  assert.equal(extractAppleProfile(APPLE_IDENTITY, "").name, null);
});

check("SECURITY: Apple's unsigned user payload cannot set the email", () => {
  const out = extractAppleProfile(
    APPLE_IDENTITY,
    '{"name":{"firstName":"Mal"},"email":"victim@example.com"}',
  );
  assert.equal(out.email, "ada@example.com", "only the signed id_token decides the address");
});

// ═══════════════════════════════════════════════════════════════════════
// 2. Redirect safety — every OAuth exit is a redirect
// ═══════════════════════════════════════════════════════════════════════

check("relative paths resolve onto the frontend origin", () => {
  assert.equal(resolveFrontendRedirectTarget("/settings", "/login"), "https://rorasocial.com/settings");
});

check("a cross-origin absolute target is refused", () => {
  assert.equal(
    resolveFrontendRedirectTarget("https://evil.example/steal", "/login"),
    "https://rorasocial.com/login",
  );
});

check("a protocol-relative target is refused", () => {
  assert.equal(
    resolveFrontendRedirectTarget("//evil.example/steal", "/login"),
    "https://rorasocial.com/login",
  );
});

check("a javascript: target is refused", () => {
  const out = resolveFrontendRedirectTarget("javascript:alert(1)", "/login");
  assert.ok(out.startsWith("https://rorasocial.com/"), `got ${out}`);
  assert.ok(!out.includes("javascript:"), `got ${out}`);
});

check("same-origin absolute targets keep their path and query", () => {
  assert.equal(
    resolveFrontendRedirectTarget("https://rorasocial.com/app?tab=verses", "/login"),
    "https://rorasocial.com/app?tab=verses",
  );
});

check("appendQueryParams overwrites rather than duplicating a key", () => {
  const out = appendQueryParams("https://rorasocial.com/login?error=a", { error: "b" });
  assert.equal(new URL(out).searchParams.getAll("error").length, 1);
  assert.equal(new URL(out).searchParams.get("error"), "b");
});

check("appendQueryParams drops empty values instead of emitting error=", () => {
  const out = appendQueryParams("https://rorasocial.com/login", { error: "", provider: "google" });
  assert.equal(new URL(out).searchParams.has("error"), false);
  assert.equal(new URL(out).searchParams.get("provider"), "google");
});

// ═══════════════════════════════════════════════════════════════════════
// 3. Intent vocabulary + the connect-intent injection guard
// ═══════════════════════════════════════════════════════════════════════

const { register: disabledLegacyRegister } = await import("../roraArch/services/identityService.js");
for (const environment of ["test", "development", "production"]) {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = environment;
  const response = { status(code) { this.code=code;return this; }, json(body) { this.body=body;return this; } };
  await disabledLegacyRegister({}, response);
  check(`legacy registration cannot bypass birthday screening in ${environment}`, () => {
    assert.equal(response.code,410);assert.equal(response.body.code,"register_disabled");
  });
  if (previous===undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV=previous;
}

const { __oauthTestables } = await import("../roraArch/services/authOnboardingService.js");
const { normalizeOAuthIntent, consumeOAuthIntent } = __oauthTestables;

check("intent vocabulary is exactly login | signup | connect", () => {
  assert.equal(normalizeOAuthIntent("login"), "login");
  assert.equal(normalizeOAuthIntent("signup"), "signup");
  assert.equal(normalizeOAuthIntent("connect"), "connect");
  assert.equal(normalizeOAuthIntent("CONNECT"), "connect");
  assert.equal(normalizeOAuthIntent("delete"), "");
  assert.equal(normalizeOAuthIntent(""), "");
  assert.equal(normalizeOAuthIntent(null), "");
});

check("connect intent is honoured from the session snapshot", () => {
  const req = {
    query: {},
    session: {
      oauthIntent: { provider: "google", intent: "connect", createdAt: Date.now(), maxAgeMs: 900000 },
    },
  };
  assert.equal(consumeOAuthIntent(req, "google").intent, "connect");
});

check("SECURITY: connect intent is refused from the query string", () => {
  // A crafted /auth/google/callback?intent=connect&code=<attacker's code> must
  // never reach the linking branch, or the attacker's provider account gets
  // attached to whoever's session is present.
  const req = { query: { intent: "connect" }, session: {} };
  assert.equal(consumeOAuthIntent(req, "google").intent, "", "query-supplied connect must be dropped");
});

check("SECURITY: a query connect cannot override a session login intent", () => {
  const req = {
    query: { intent: "connect" },
    session: {
      oauthIntent: { provider: "google", intent: "login", createdAt: Date.now(), maxAgeMs: 900000 },
    },
  };
  assert.equal(consumeOAuthIntent(req, "google").intent, "login");
});

check("an intent stashed for a different provider is not reused", () => {
  const req = {
    query: {},
    session: {
      oauthIntent: { provider: "discord", intent: "connect", createdAt: Date.now(), maxAgeMs: 900000 },
    },
  };
  assert.equal(consumeOAuthIntent(req, "google").intent, "");
});

check("an expired intent snapshot is not honoured", () => {
  const req = {
    query: {},
    session: {
      oauthIntent: {
        provider: "google",
        intent: "connect",
        createdAt: Date.now() - 20 * 60 * 1000,
        maxAgeMs: 15 * 60 * 1000,
      },
    },
  };
  assert.equal(consumeOAuthIntent(req, "google").intent, "");
});

check("consuming an intent clears it so it cannot be replayed", () => {
  const req = {
    query: {},
    session: {
      oauthIntent: { provider: "google", intent: "connect", createdAt: Date.now(), maxAgeMs: 900000 },
    },
  };
  consumeOAuthIntent(req, "google");
  assert.equal(req.session.oauthIntent, undefined);
});

// ═══════════════════════════════════════════════════════════════════════
// 4. Route wiring — the defect that made linking unreachable
// ═══════════════════════════════════════════════════════════════════════

const controllerSrc = readFileSync(repoFile("roraArch/mainController.js"), "utf8");
const passportSrc = readFileSync(repoFile("roraArch/services/passportSetup.js"), "utf8");

check("connect start routes exist for both providers", () => {
  for (const provider of ["google", "discord"]) {
    assert.ok(
      controllerSrc.includes(`/auth/connect/${provider}/start`)
        || controllerSrc.includes("`/auth/connect/${provider}/start`"),
      `missing connect start for ${provider}`,
    );
  }
});

check("REGRESSION: no dead connect callback route is registered", () => {
  // These routes existed and could never fire, because passport-oauth2 resolves
  // `options.callbackURL || this._callbackURL` and they passed no override — so
  // the provider always redirected to the LOGIN callback instead. Connect now
  // rides the login callback with intent=connect. If a connect callback route
  // is reintroduced, it must pass an explicit callbackURL or it is dead again.
  const declaresConnectCallback = /router\.get\(\s*["'`][^"'`]*\/auth\/connect\/\w+\/callback/.test(controllerSrc);
  if (declaresConnectCallback) {
    assert.ok(
      /callbackURL/.test(controllerSrc),
      "a connect callback route exists but no callbackURL override is passed anywhere — it can never fire",
    );
  }
});

check("connect start declares the connect intent explicitly", () => {
  assert.ok(
    /beginOAuth\([^)]*"connect"\s*\)/s.test(controllerSrc),
    "connect start must force intent=connect rather than read it from the query",
  );
});

check("both strategies enable CSRF state on the STRATEGY, not on authenticate()", () => {
  // passport-oauth2 chooses its state store in the constructor
  // (lib/strategy.js:106-113). `state: true` passed to passport.authenticate()
  // is read as a literal state VALUE and silently gives no protection — which
  // is exactly the trap this assertion exists to catch.
  const googleBlock = passportSrc.slice(passportSrc.indexOf("GoogleStrategy("), passportSrc.indexOf("Discord Strategy"));
  const discordBlock = passportSrc.slice(passportSrc.indexOf("DiscordStrategy("));
  assert.ok(/state:\s*true/.test(googleBlock), "Google strategy is missing `state: true`");
  assert.ok(/state:\s*true/.test(discordBlock), "Discord strategy is missing `state: true`");
});

check("both strategies are registered behind an env guard", () => {
  assert.ok(passportSrc.includes("GOOGLE_CLIENT_ID"));
  assert.ok(passportSrc.includes("DISCORD_CLIENT_ID"));
});

// ── Apple ────────────────────────────────────────────────────────────

check("Apple is registered behind a complete env guard and fails closed", () => {
  // Every one of these is required. A partial configuration must leave the
  // strategy unregistered, so the start route answers oauth_provider_unavailable
  // instead of throwing "Unknown authentication strategy" out of passport.
  for (const name of ["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_CALLBACK_URL"]) {
    assert.ok(passportSrc.includes(name), `Apple guard must require ${name}`);
  }
  assert.ok(/APPLE_CONFIGURED\s*=\s*Boolean\(/.test(passportSrc), "the guard must be an explicit all-present check");
});

check("Apple's client secret is minted, never a static string", () => {
  // Apple does not issue a client secret. It issues a .p8 key, and the secret
  // is a short-lived ES256 JWT signed with it. A static value here would expire
  // and take Apple sign-in down with no other symptom.
  assert.ok(passportSrc.includes("createAppleClientSecretProvider"));
  assert.ok(
    /clientSecret:\s*\(\)\s*=>\s*clientSecretProvider\.get\(\)/.test(passportSrc),
    "the secret must be resolved per exchange so it can be re-minted before expiry",
  );
});

check("Apple's callback is a POST, with its own urlencoded parser", () => {
  // response_mode=form_post is mandatory once name/email scopes are requested,
  // so Apple returns the person by submitting a form. The app installs only
  // express.json() globally, so without this the body is empty and every Apple
  // sign-in fails on a missing code.
  assert.ok(
    /router\.post\(\s*"\/auth\/apple\/callback"/.test(controllerSrc),
    "Apple's callback must be registered for POST",
  );
  assert.ok(
    /express\.urlencoded\(\{\s*extended:\s*false/.test(controllerSrc),
    "the POST body is application/x-www-form-urlencoded and needs a parser",
  );
});

check("redirecting away from Apple's POST callback is a 303", () => {
  assert.ok(
    /original\(303,\s*args\[0\]\)/.test(controllerSrc),
    "a 302 after a POST relies on a browser deviation rather than the spec",
  );
});

check("Apple rides the SAME callback handler as the other providers", () => {
  // The whole point: login, signup and linking all run through the existing
  // gates. A parallel identity path would need its own copy of every check.
  const block = controllerSrc.slice(controllerSrc.indexOf("appleCallbackHandlers"));
  assert.ok(
    /authOnboarding\.handleOAuthCallback\(req,\s*res,\s*user\)/.test(block),
    "Apple must not have its own identity path",
  );
  assert.ok(controllerSrc.includes('requireStrategy("apple"'), "start must be guarded like the others");
  assert.ok(controllerSrc.includes('/auth/connect/apple/start'), "linking must exist for Apple too");
});

check("Apple asks for the name scope, which is a one-time offer", () => {
  // Apple supplies a person's name on the FIRST authorization only. Drop the
  // scope and every Apple account arrives nameless, permanently.
  assert.ok(/login:\s*\{[^}]*apple:\s*\["name",\s*"email"\]/s.test(controllerSrc));
  assert.ok(/connect:\s*\{[^}]*apple:\s*\["name",\s*"email"\]/s.test(controllerSrc));
});

check("Apple's cross-site POST callback is exempted from CSRF, and only that path", () => {
  // Apple submits the form itself, so no correct client can ever attach the
  // double-submit header. The replacement protection is the session-bound
  // single-use OAuth state plus the nonce inside the signed id_token — the
  // same protection the Google and Discord GET callbacks already rely on.
  const csrfSrc = readFileSync(repoFile("middlewares/csrfDoubleSubmit.js"), "utf8");
  assert.ok(
    csrfSrc.includes('"/rora/main/auth/apple/callback"'),
    "without this the callback answers 403 csrf_invalid on every sign-in",
  );
  assert.ok(
    /CROSS_SITE_PROVIDER_CALLBACKS\.includes\(req\.path\)/.test(csrfSrc),
    "must be an EXACT path match; a startsWith entry could be widened by a crafted suffix",
  );
});

check("the Apple strategy uses no private class fields", () => {
  // passport runs Object.create(strategy) and calls authenticate() on the
  // DERIVED object (passport/lib/middleware/authenticate.js:195). Private
  // fields live on the instance and are unreachable through that prototype
  // link, so a `#field` here throws on the first sign-in and never before.
  const strategySrc = readFileSync(repoFile("roraArch/services/appleOAuthStrategy.js"), "utf8");
  assert.ok(
    !/this\.#/.test(strategySrc),
    "a private field would be unreachable from passport's derived strategy object",
  );
});

check("the Apple round trip is protected by state AND a nonce", () => {
  const strategySrc = readFileSync(repoFile("roraArch/services/appleOAuthStrategy.js"), "utf8");
  assert.ok(/stateStore/.test(strategySrc) && /verifyState\(/.test(strategySrc), "state must be verified");
  assert.ok(/requireNonce:\s*true/.test(strategySrc), "the nonce check must not be optional");
  assert.ok(
    /consumeNonce\(req/.test(strategySrc),
    "the nonce must be single-use or it is not a replay defence",
  );
  assert.ok(
    passportSrc.includes('new OAuthStateStore("apple")'),
    "Apple must use the same expiring, account-bound state store as Discord",
  );
});

check("the Apple id_token verifier accepts RS256 only", () => {
  // The alg-confusion guard. A verifier that let the token choose its own
  // algorithm accepts `alg: "none"`, which anyone can mint.
  const identitySrc = readFileSync(repoFile("roraArch/contracts/appleIdentity.js"), "utf8");
  assert.ok(/header\.alg\s*!==\s*"RS256"/.test(identitySrc));
  assert.ok(/APPLE_ISSUER\s*=\s*"https:\/\/appleid\.apple\.com"/.test(identitySrc));
  assert.ok(
    /AUDIENCE_NOT_CONFIGURED/.test(identitySrc),
    "an unset client id must fail closed, never be read as 'accept any aud'",
  );
});

check("start routes are guarded against an unregistered strategy", () => {
  assert.ok(
    controllerSrc.includes("requireStrategy"),
    "hitting a start route for an unconfigured provider must not throw out of passport",
  );
});

// ═══════════════════════════════════════════════════════════════════════
// 5. Every backend error code has frontend copy
// ═══════════════════════════════════════════════════════════════════════

const serviceSrc = readFileSync(repoFile("roraArch/services/authOnboardingService.js"), "utf8");
const copySrc = readFileSync(frontendFile("src/main/utils/oauthErrorCopy.js"), "utf8");

// Every string literal the backend can put into `?error=`, plus the codes
// classifyOAuthFailure builds. Scanning the source means a newly added code
// fails this test until someone writes the sentence for it.
const emitted = new Set();
for (const src of [serviceSrc, controllerSrc]) {
  for (const m of src.matchAll(/error:\s*"([a-z0-9_]+)"/g)) emitted.add(m[1]);
  for (const m of src.matchAll(/return\s+"((?:oauth|connect)_[a-z0-9_]+)"/g)) emitted.add(m[1]);
}
// Emitted via template literal: `${provider}_failed`.
emitted.add("google_failed");
emitted.add("discord_failed");
emitted.add("apple_failed");

// Codes that belong to other surfaces (appeals, rate limiting) and never reach
// an OAuth screen as `?error=`.
const NOT_OAUTH = new Set(["invalid_signup_mode"]);

check("frontend copy exists for every OAuth error code the backend emits", () => {
  const oauthCodes = [...emitted].filter((c) => !NOT_OAUTH.has(c));
  assert.ok(oauthCodes.length >= 10, `expected to find the code vocabulary, found ${oauthCodes.length}`);

  const missing = oauthCodes.filter((code) => !new RegExp(`\\b${code}\\s*:`).test(copySrc));
  assert.deepEqual(
    missing,
    [],
    `these backend error codes have no entry in oauthErrorCopy.js: ${missing.join(", ")}`,
  );
});

check("REGRESSION: oauth_email_match_needs_link has copy", () => {
  // The specific code that shipped with no handler anywhere in the SPA, so a
  // person whose Google address already had an account saw nothing at all.
  assert.ok(serviceSrc.includes("oauth_email_match_needs_link"), "backend should still emit it");
  assert.ok(copySrc.includes("oauth_email_match_needs_link"), "and the frontend must explain it");
});

check("every mapped code produces a title, a message and an action", async () => {
  const { describeOAuthError, KNOWN_OAUTH_ERROR_CODES } =
    await import(frontendFile("src/main/utils/oauthErrorCopy.js"));

  for (const code of KNOWN_OAUTH_ERROR_CODES) {
    const copy = describeOAuthError(code, "google");
    assert.ok(copy, `${code} produced nothing`);
    assert.ok(copy.title && copy.title.length > 3, `${code} has no usable title`);
    assert.ok(copy.message && copy.message.length > 20, `${code} has no usable message`);
    assert.ok(["is-error", "is-warning", "is-neutral"].includes(copy.variant), `${code} has variant ${copy.variant}`);
    assert.ok(typeof copy.action === "string" && copy.action, `${code} has no action`);
    assert.ok(!/undefined|null|\[object/i.test(copy.message), `${code} message has a formatting hole: ${copy.message}`);
  }
});

check("an unmapped code still yields a real message, never silence", () => {
  return import(frontendFile("src/main/utils/oauthErrorCopy.js")).then(({ describeOAuthError }) => {
    const copy = describeOAuthError("some_future_code_nobody_mapped", "google");
    assert.ok(copy, "an unknown code must not return null — that is how a person gets no message");
    assert.ok(copy.message.includes("some_future_code_nobody_mapped"), "and it should name the code so it can be reported");
  });
});

check("provider names are never guessed as Discord by default", async () => {
  const { providerLabel } = await import(frontendFile("src/main/utils/oauthErrorCopy.js"));
  assert.equal(providerLabel("google"), "Google");
  assert.equal(providerLabel("discord"), "Discord");
  assert.equal(providerLabel(""), "your provider");
  assert.equal(providerLabel("unknown"), "your provider");
});

// ═══════════════════════════════════════════════════════════════════════
// 6. Provider availability flag
// ═══════════════════════════════════════════════════════════════════════

const flagsSrc = readFileSync(frontendFile("src/main/utils/authProviders.js"), "utf8");

check("both live providers are on by default", () => {
  assert.ok(
    /google:\s*envFlag\(import\.meta\.env\.VITE_AUTH_GOOGLE_ENABLED,\s*true\)/.test(flagsSrc),
    "Google is live on the backend; the frontend default must match reality",
  );
  assert.ok(
    /discord:\s*envFlag\(import\.meta\.env\.VITE_AUTH_DISCORD_ENABLED,\s*true\)/.test(flagsSrc),
  );
});

check("Apple is OFF by default, because there is no Apple registration yet", () => {
  // The same rule the Google default follows: the flag states what is actually
  // reachable. With no Services ID and no key, a default of true would put a
  // button on the login screen whose only possible outcome is
  // "Apple sign-in is unavailable".
  assert.ok(
    /apple:\s*envFlag\(import\.meta\.env\.VITE_AUTH_APPLE_ENABLED,\s*false\)/.test(flagsSrc),
    "Apple must stay off until the Apple Developer setup is finished",
  );
});


// ═══════════════════════════════════════════════════════════════════════
// 7. Discord connector — identity + unlocked connections
// ═══════════════════════════════════════════════════════════════════════

const {
  buildDiscordConnectorSnapshot,
  selectPublicDiscordConnections,
  discordAccountCreatedAt,
} = await import("../roraArch/contracts/oauthContracts.js");
const {
  CONNECTOR_CATALOG,
  buildConnectorCardView,
  collectUnlockedTileKeys,
} = await import("../roraArch/contracts/connectorContract.js");

check("a Discord snowflake decodes to the right creation date", () => {
  // Discord's epoch is 2015-01-01T00:00:00Z. An id of exactly 1<<22 is one
  // millisecond after it.
  assert.equal(discordAccountCreatedAt(String(1 << 22)), "2015-01-01T00:00:00.001Z");
  // A real-shaped snowflake must not lose precision through float division,
  // which is what passport-discord-auth's own createdAt does.
  const iso = discordAccountCreatedAt("289476152938475610");
  assert.ok(iso && !Number.isNaN(new Date(iso).getTime()), `got ${iso}`);
  assert.ok(new Date(iso).getUTCFullYear() >= 2015, "cannot predate Discord itself");
});

check("a bad snowflake yields null rather than an Invalid Date", () => {
  assert.equal(discordAccountCreatedAt("not-a-number"), null);
  assert.equal(discordAccountCreatedAt(""), null);
  assert.equal(discordAccountCreatedAt(null), null);
});

check("PRIVACY: only verified, unrevoked, publicly-visible connections surface", () => {
  const picked = selectPublicDiscordConnections([
    { type: "steam", name: "adalovelace", verified: true, revoked: false, visibility: 1 },
    // visibility 0 is Discord's own "don't show this on my profile". Repeating
    // it on Rora would publish something the person chose to keep private.
    { type: "reddit", name: "secret", verified: true, revoked: false, visibility: 0 },
    { type: "twitch", name: "unverified", verified: false, revoked: false, visibility: 1 },
    { type: "github", name: "revoked", verified: true, revoked: true, visibility: 1 },
  ]);
  assert.deepEqual(picked.map((c) => c.type), ["steam"]);
});

check("connections map to tile keys, and unknown services still list", () => {
  const picked = selectPublicDiscordConnections([
    { type: "steam", name: "a", verified: true, revoked: false, visibility: 1 },
    { type: "crunchyroll", name: "b", verified: true, revoked: false, visibility: 1 },
  ]);
  assert.equal(picked.find((c) => c.type === "steam").tileKey, "steam");
  assert.equal(picked.find((c) => c.type === "crunchyroll").tileKey, null);
});

check("duplicate services collapse to one row", () => {
  const picked = selectPublicDiscordConnections([
    { type: "steam", name: "main", verified: true, revoked: false, visibility: 1 },
    { type: "steam", name: "alt", verified: true, revoked: false, visibility: 1 },
  ]);
  assert.equal(picked.length, 1, "two Steam accounts must not render two Steam tiles");
});

check("a malformed connections payload never throws", () => {
  assert.deepEqual(selectPublicDiscordConnections(null), []);
  assert.deepEqual(selectPublicDiscordConnections("nope"), []);
  assert.deepEqual(selectPublicDiscordConnections([null, undefined, 42]), []);
});

check("the connector snapshot carries everything the card needs", () => {
  const snap = buildDiscordConnectorSnapshot({
    ...DISCORD_PROFILE,
    connections: [{ type: "steam", name: "ada", verified: true, revoked: false, visibility: 1 }],
  });
  assert.equal(snap.externalId, "289476152938475610");
  assert.equal(snap.username, "ada");
  assert.equal(snap.displayName, "Ada");
  // CS-1 (PS-SAFE-API-906): the snapshot never carries a cdn.discordapp.com URL, only a validated hash.
  assert.equal(snap.avatar, undefined);
  assert.equal(snap.avatarHash, null, "the fixture's short hash is not a Discord avatar hash");
  const real = buildDiscordConnectorSnapshot({ ...DISCORD_PROFILE, avatar: "a_" + "0123456789abcdef".repeat(2) });
  assert.equal(real.avatarHash, "a_" + "0123456789abcdef".repeat(2));
  assert.equal(JSON.stringify(real).includes("cdn.discordapp.com"), false);
  assert.ok(snap.accountCreatedAt);
  assert.equal(snap.connections.length, 1);
});

check("a profile with no id yields no snapshot rather than a half-empty row", () => {
  assert.equal(buildDiscordConnectorSnapshot({ username: "ghost" }), null);
  assert.equal(buildDiscordConnectorSnapshot(null), null);
});

check("REGRESSION: extractDiscordProfile stays the shared auth shape", () => {
  // The connector snapshot must NOT leak into the auth contract — the callback
  // treats both providers' output interchangeably.
  const keys = Object.keys(extractDiscordProfile(DISCORD_PROFILE));
  assert.ok(!keys.includes("connections"), "connections must not join the auth shape");
  assert.ok(!keys.includes("accountCreatedAt"));
  assert.deepEqual(keys.sort(), Object.keys(extractGoogleProfile(GOOGLE_PROFILE)).sort());
});

check("a stored connector row renders into a card view", () => {
  const view = buildConnectorCardView({
    connector_key: "discord",
    connector_type: "social",
    display_name: "Discord",
    external_username: "ada",
    linked_at: "2026-08-26T12:00:00Z",
    metadata: {
      identity: { username: "ada", displayName: "Ada", avatar: "https://cdn/x.png", accountCreatedAt: "2016-03-01T00:00:00Z" },
      connections: [{ type: "steam", name: "ada", tileKey: "steam" }],
    },
  });
  assert.equal(view.connectorKey, "discord");
  assert.equal(view.identity.displayName, "Ada");
  assert.equal(view.identity.accountCreatedAt, "2016-03-01T00:00:00Z");
  assert.equal(view.connections[0].tileKey, "steam");
});

check("a card view survives a row with no metadata at all", () => {
  const view = buildConnectorCardView({
    connector_key: "discord",
    connector_type: "social",
    external_username: "ada",
  });
  assert.ok(view, "must not return null just because metadata is missing");
  assert.equal(view.identity.username, "ada", "falls back to the column");
  assert.deepEqual(view.connections, []);
});

check("unlocked tile keys are collected across connectors and deduped", () => {
  const keys = collectUnlockedTileKeys([
    { connections: [{ tileKey: "steam" }, { tileKey: null }, { tileKey: "spotify" }] },
    { connections: [{ tileKey: "steam" }] },
    { connections: [] },
    null,
  ]);
  assert.deepEqual(keys.sort(), ["spotify", "steam"]);
});

check("SECURITY: the client connector projection excludes token columns", () => {
  const connectorSrc = readFileSync(repoFile("roraArch/contracts/connectorContract.js"), "utf8");
  const match = /const CONNECTOR_CLIENT_COLUMNS\s*=\s*\n?\s*"([^"]+)"/.exec(connectorSrc);
  assert.ok(match, "getUserConnectors must use an explicit column list, never select('*')");
  const cols = match[1];
  for (const forbidden of ["access_token_enc", "refresh_token_enc", "token_expires_at", "scopes"]) {
    assert.ok(!cols.includes(forbidden), `${forbidden} must never reach the client`);
  }
  assert.ok(
    !/from\("user_connectors"\)\s*\.select\("\*"\)/.test(connectorSrc),
    "no select('*') on user_connectors",
  );
});

check("the Discord catalog entry no longer promises presence", () => {
  const entry = CONNECTOR_CATALOG.discord;
  assert.equal(entry.status, "available");
  assert.ok(
    !/presence/i.test(entry.description),
    `Discord cannot expose presence over OAuth; description says "${entry.description}"`,
  );
});

check("basic Discord links keep basic scopes; explicit import selects the extra scope", () => {
  // Signing in must not demand `connections` — that permission is only
  // justified only by the explicit Import profile action.
  assert.ok(/login:\s*\{[^}]*discord:\s*\["identify",\s*"email"\]/s.test(controllerSrc));
  assert.ok(/connect:\s*\{[^}]*discord:\s*\["identify",\s*"email"\]/s.test(controllerSrc));
  // Release 2.2.18 (owner item 7): the app's Discord link that recorded the import asks for `connections` too
  // (mobileDiscordImportRequested reads the attempt record, never the query string).
  assert.ok(controllerSrc.includes("discordScopes(req.session?.oauthIntent?.profileImport === true || mobileDiscordImportRequested(req))"));
});

check("linking writes the connector without being able to fail the link", () => {
  // The link decision moved into `linkProviderIdentity` so the web redirect
  // flow and the app's JSON flow share one set of collision rules. The
  // invariant is unchanged and is what this pins: the connector write happens
  // on the success path, and it sits inside a catch so its failure can never
  // undo a link that is already durable.
  assert.ok(
    /linkDiscordConnector\(account, connectorSnapshot\)/.test(serviceSrc),
    "connector write must be wired into the link success path",
  );
  const block = serviceSrc.slice(serviceSrc.indexOf("const importConnector = async"));
  assert.ok(
    /try\s*\{[\s\S]{0,400}?catch/.test(block),
    "a connector write failure must never undo a successful account link",
  );
  assert.ok(
    /return \{ outcome: LINK_OUTCOMES\.SUCCESS, importResult: await importConnector\(\) \}/.test(serviceSrc),
    "the success outcome is decided before the connector write is attempted",
  );
});

// ═══════════════════════════════════════════════════════════════════════
// 8. Connector card affordances
// ═══════════════════════════════════════════════════════════════════════

const cardSrc = readFileSync(frontendFile("src/main/profileActivity/cards/ConnectorActivityCard.jsx"), "utf8");
const cardCss = readFileSync(frontendFile("src/main/main.css"), "utf8");
const settingsSrc = readFileSync(frontendFile("src/main/settings/SettingsPage.jsx"), "utf8");

check("the Discord connector uses a Discord mark, not a generic glyph", () => {
  // lucide-react has no Discord icon (it kept github/twitch as legacy brands
  // but never Discord), so the card was standing in a speech bubble.
  assert.ok(cardSrc.includes("DiscordIcon"), "card must import the Discord mark");
  assert.ok(
    !/MessageSquare/.test(cardSrc),
    "no generic speech-bubble stand-in should remain on a brand connector",
  );
});

check("connecting is a navigation to Settings, not a second OAuth entry point", () => {
  assert.ok(
    cardSrc.includes("/settings?section=connectedAccounts"),
    "the profile should hand off to the one place account linking lives",
  );
  assert.ok(
    /<Link\s+to=\{CONNECT_SETTINGS_PATH\}/.test(cardSrc),
    "use a Link so middle-click, right-click and keyboard all behave",
  );
  assert.ok(
    !/auth\/connect\/discord\/start/.test(cardSrc),
    "the card must not start OAuth itself any more",
  );
});

check("Settings honours the ?section= deep link", () => {
  assert.ok(
    /params\.get\("section"\)/.test(settingsSrc),
    "otherwise the redirect drops people at the top of a long page",
  );
  assert.ok(
    /params\.delete\("section"\)/.test(settingsSrc),
    "the param must be consumed so later navigation isn't yanked back",
  );
});

check("the connect affordance is full-width with a real touch target", () => {
  // Slice from the rule's own opening brace to its closing one. Do NOT anchor
  // the end on the :hover rule — an EARLIER grouped rule also matches this
  // class, so indexOf would find that one and hand back an empty string.
  const start = cardCss.indexOf(".profile-connector-connect-btn {");
  assert.ok(start > -1, "the rule must exist");
  const block = cardCss.slice(start, cardCss.indexOf("}", start));
  assert.ok(/width:\s*100%/.test(block), "must span the card");
  assert.ok(/box-sizing:\s*border-box/.test(block), "or padding pushes it past 100%");
  assert.ok(/min-height:\s*4[4-9]px|min-height:\s*[5-9]\dpx/.test(block), "needs a 44px+ touch target");
  // verse.css sets `button { width: fit-content }`, which leaks into this
  // runtime and collapses any width-less control. An explicit display keeps
  // the rule from winning.
  assert.ok(/display:\s*flex/.test(block), "explicit display guards against the button{width:fit-content} leak");
  // An earlier grouped rule sets justify-self: flex-start, and both possible
  // parents are grids — width alone would not reliably span.
  assert.ok(/justify-self:\s*stretch/.test(block), "must override the inherited justify-self: flex-start");
});

// ═══════════════════════════════════════════════════════════════════════
// 9. Sign-in re-sync, and the fetchScope trap it exposed
// ═══════════════════════════════════════════════════════════════════════

const connectorSrcFull = readFileSync(repoFile("roraArch/contracts/connectorContract.js"), "utf8");

check("REGRESSION: passport-discord-auth's own scope fetching is disabled", () => {
  // The trap: fetchScope gates on the CONSTRUCTOR scope, not on what the token
  // was granted —
  //     if (!this.scope.includes(name)) return done(null, null)
  // With `connections` in the constructor scope, every LOGIN would also call
  // /users/@me/connections using a token that only carries identify+email, get
  // a 401, and fail the whole profile fetch. Sign-in would break for everyone.
  // We fetch connections ourselves instead, gated on the GRANTED scope.
  assert.ok(
    /fetchScope:\s*false/.test(passportSrc),
    "fetchScope must be false or a login with a narrower scope 401s and breaks sign-in",
  );
});

check("the Discord verify reads the granted scope, not the requested one", () => {
  assert.ok(
    /async \(req, accessToken, refreshToken, params, profile, done\)/.test(passportSrc),
    "needs the request-aware 6-arg verify so passport supplies the token response",
  );
  assert.ok(
    /params\?\.scope/.test(passportSrc),
    "the granted scope is the only trustworthy signal that connections are readable",
  );
});

check("a failed connections lookup can never fail the sign-in", () => {
  const fn = passportSrc.slice(passportSrc.indexOf("async function fetchDiscordConnections"));
  const body = fn.slice(0, fn.indexOf("\n}"));
  assert.ok(/catch\s*\(/.test(body), "must catch");
  assert.ok(/return null/.test(body), "must degrade to null rather than throwing");
  assert.ok(/AbortController|signal/.test(body), "must not hang a sign-in on a slow Discord");
});

check("DATA LOSS: neither write path overwrites connections it did not fetch", () => {
  // Login requests identify+email, so its snapshot carries an EMPTY connections
  // array. A blind write would replace a real list with nothing.
  assert.ok(
    /snapshot\.connectionsFetched\s*\?/.test(connectorSrcFull),
    "the re-sync must branch on connectionsFetched",
  );
  assert.ok(
    /snapshot\.connectionsFetched === false/.test(connectorSrcFull),
    "the link upsert must also preserve on a failed fetch",
  );
});

check("CONSENT: sign-in re-sync never creates a connector", () => {
  const fn = connectorSrcFull.slice(connectorSrcFull.indexOf("export async function refreshDiscordConnectorOnSignIn"));
  assert.ok(/skipped_no_row/.test(fn), "must have a no-row exit");
  assert.ok(
    !/\.insert\(|linkConnector\(|\.upsert\(/.test(fn),
    "signing in is not consent to display Discord on a profile — Connect is",
  );
  assert.ok(
    /status !== "linked"/.test(fn),
    "a connector the person removed must not be resurrected by signing in",
  );
});

check("re-sync is wired into the existing-identity login branch, best-effort", () => {
  const idx = serviceSrc.indexOf("refreshDiscordConnectorOnSignIn(userRow.id");
  assert.ok(idx > -1, "must run on sign-in");
  const around = serviceSrc.slice(Math.max(0, idx - 400), idx + 600);
  assert.ok(/try\s*\{/.test(around) && /catch/.test(around),
    "a re-sync failure must never cost someone their sign-in");
});

// ═══════════════════════════════════════════════════════════════════════
// 10. Rate limiting, sign-in guidance, and disconnect
// ═══════════════════════════════════════════════════════════════════════

const identitySrc = readFileSync(repoFile("roraArch/services/identityService.js"), "utf8");
const authModelSrc = readFileSync(repoFile("roraArch/models/authOnboardingModel.js"), "utf8");

check("login throttles by IP as well as by identifier", () => {
  // The per-identifier bucket alone does nothing against enumeration: every new
  // address opens a fresh budget. Signup has had both buckets for a while.
  assert.ok(/login:\$\{loginKey\}:\$\{ip\}/.test(identitySrc), "per-identifier bucket must stay");
  assert.ok(/login_ip:\$\{ip\}/.test(identitySrc), "a per-IP bucket is what actually costs a sweeper something");
});

check("REGRESSION: the unreachable no-password branch is gone", () => {
  // `rora.password` is NOT NULL and OAuth signup fills it with random bytes, so
  // `if (!foundUser.password)` could never be true. Everyone who signed up with
  // a provider fell through to "Invalid credentials" for a password they never
  // had — the most confusing answer the endpoint could give.
  // Strip comments first — the code that replaced this branch documents it by
  // name, and matching that would fail forever for the wrong reason.
  const identityCode = identitySrc
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, ""))
    .join("\n");
  assert.ok(
    !/if\s*\(!foundUser\.password\)/.test(identityCode),
    "this branch is dead code; the check must be created_via-based instead",
  );
  assert.ok(
    /oauthProviders\.includes\(createdVia\)/.test(identitySrc),
    "provider-created accounts receive their known sign-in alternatives after a password mismatch",
  );
});

check("a failed sign-in tells the person how they CAN get in", () => {
  assert.ok(/code: "password_login_unavailable"/.test(identitySrc));
  assert.ok(/providers: oauthProviders/.test(identitySrc), "the UI needs the list to render the right button");
  assert.ok(
    /Check the spelling/.test(identitySrc),
    "account_not_found should name the likely causes, not just state the fact",
  );
});

check("signup says HOW an existing account signs in", () => {
  assert.ok(
    /Sign in with \$\{describeProviders\(existingProviders\)\}/.test(serviceSrc),
    "\"email already exists\" is a dead end unless it says which method to use",
  );
});

check("provider naming is shared, so every screen phrases it identically", () => {
  const oauthContractsSrc = readFileSync(repoFile("roraArch/contracts/oauthContracts.js"), "utf8");
  assert.ok(/export function describeProviders/.test(oauthContractsSrc));
  assert.ok(identitySrc.includes("describeProviders"));
  assert.ok(serviceSrc.includes("describeProviders"));
});

check("a provider link can finally be removed", () => {
  // Before this existed, a mistaken link was permanent — and because
  // (provider, provider_user_id) is unique, that provider account could never
  // be attached to the right Rora account either.
  assert.ok(/export async function deleteOAuthIdentity/.test(authModelSrc));
  assert.ok(/export async function listOAuthProviders/.test(authModelSrc));
  assert.ok(
    controllerSrc.includes("/auth/connect/:provider/disconnect"),
    "the route must be registered",
  );
  assert.ok(
    /disconnect",\s*\n\s*requireAuth/.test(controllerSrc) || /requireAuth,\n\s*validate\(disconnectProviderSchema\)/.test(controllerSrc),
    "disconnect must be authenticated and validated",
  );
});

check("SAFETY: disconnect is reauthenticated, and says how to recover", () => {
  const fn = serviceSrc.slice(serviceSrc.indexOf("export async function disconnectProvider"));
  assert.ok(/bcrypt\.compare\(password, user\.password\)/.test(fn),
    "typing the password is the proof of a second way in");
  assert.ok(/password_never_set/.test(fn),
    "someone who signed up via a provider needs the route out, not a retry prompt");
  assert.ok(/Forgot password/.test(fn), "and the message must name it");
  assert.ok(/deleteOAuthIdentity\(userId, provider\)/.test(fn)
    && authModelSrc.includes('disconnect_oauth_identity_v1'),
    "the profile connector is derived from the link and must go with it");
});

// ═══════════════════════════════════════════════════════════════════════

const total = passed + failures.length;
if (failures.length) {
  console.error(`\n✗ OAuth contract: ${failures.length} of ${total} checks failed\n`);
  for (const f of failures) console.error(`  ✗ ${f.name}\n      ${f.message}`);
  process.exit(1);
}
console.log(`✓ OAuth contract: ${passed}/${total} checks passed`);
