import test from "node:test";
import assert from "node:assert/strict";

import { mintCsrfToken } from "../../middlewares/csrfDoubleSubmit.js";
import { webViewAllowedOrigins, configuredNativeOrigins, parseNativeOrigin, CAPACITOR_WEBVIEW_ORIGINS } from "../webViewOrigins.js";

/** Captures what `res.cookie(name, value, options)` was called with. */
function captureCookie() {
  const calls = [];
  return { calls, res: { cookie: (name, value, options) => calls.push({ name, value, options }) } };
}

function withEnv(overrides, run) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = process.env[key];
    if (overrides[key] === undefined) delete process.env[key];
    else process.env[key] = overrides[key];
  }
  try {
    return run();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("the CSRF cookie never asks for SameSite=None without Secure", () => {
  // Every tier that is not the explicit local-insecure one. A non-production
  // HTTPS deployment (the mobile trial tier) used to land here with
  // SameSite=None and Secure=false, which browsers discard outright.
  for (const nodeEnv of ["production", "staging", "development", undefined]) {
    withEnv({ NODE_ENV: nodeEnv, ALLOW_INSECURE_LOCAL_COOKIES: undefined }, () => {
      const { calls, res } = captureCookie();
      mintCsrfToken({}, res);

      const { options } = calls[0];
      assert.equal(options.sameSite, "none", `NODE_ENV=${nodeEnv}`);
      assert.equal(options.secure, true, `NODE_ENV=${nodeEnv}: SameSite=None requires Secure`);
      assert.equal(options.httpOnly, false, "the double-submit cookie is read by the client on purpose");
    });
  }
});

test("the explicit local-insecure tier stays on a usable pairing", () => {
  withEnv({ ALLOW_INSECURE_LOCAL_COOKIES: "1", NODE_ENV: "development" }, () => {
    const { calls, res } = captureCookie();
    mintCsrfToken({}, res);

    const { options } = calls[0];
    assert.equal(options.sameSite, "lax");
    assert.equal(options.secure, false, "plain-HTTP local development must not demand Secure");
  });
});

test("the CSRF and session cookies agree on the Secure/SameSite pairing", () => {
  // server.js derives the session cookie from the SAME flag. If these two ever
  // diverge again, one of the pair is silently dropped by the browser.
  for (const insecure of [undefined, "1"]) {
    withEnv({ ALLOW_INSECURE_LOCAL_COOKIES: insecure, NODE_ENV: "staging" }, () => {
      const { calls, res } = captureCookie();
      mintCsrfToken({}, res);
      const { options } = calls[0];

      const sessionSameSite = insecure === "1" ? "lax" : "none";
      const sessionSecure = insecure !== "1";
      assert.equal(options.sameSite, sessionSameSite);
      assert.equal(options.secure, sessionSecure);
    });
  }
});

test("WebView origins are absent unless a non-production trial is configured", () => {
  assert.deepEqual(webViewAllowedOrigins({}), [], "no trial, no extra origins");

  assert.deepEqual(
    webViewAllowedOrigins({ RORA_MOBILE_TRIAL_ENABLED: "1", RORA_DEPLOYMENT_TIER: "production" }),
    [],
    "a production tier never receives the WebView origins",
  );

  assert.deepEqual(
    webViewAllowedOrigins({
      RORA_MOBILE_TRIAL_ENABLED: "1",
      RORA_DEPLOYMENT_TIER: "staging",
      RORA_MOBILE_TRIAL_API_ORIGIN: "https://api.rorasocial.com",
      RORA_MOBILE_TRIAL_CALLBACK: "roratrial://oauth/return",
      REDIS_URL: "redis://example",
    }),
    [],
    "a production API origin disqualifies the trial, so CORS is not widened",
  );
});

test("a configured non-production trial allowlists exactly the two WebView origins", () => {
  const origins = webViewAllowedOrigins({
    RORA_MOBILE_TRIAL_ENABLED: "1",
    RORA_DEPLOYMENT_TIER: "staging",
    RORA_MOBILE_TRIAL_API_ORIGIN: "https://api.mobile-trial.example",
    RORA_MOBILE_TRIAL_CALLBACK: "roratrial://oauth/return",
    REDIS_URL: "redis://example",
  });

  assert.deepEqual(origins, ["https://localhost", "capacitor://localhost"]);
  assert.equal(origins.includes("*"), false, "never a wildcard");
  for (const origin of origins) {
    assert.match(origin, /^(https|capacitor):\/\/localhost$/, "exact origins only, no patterns");
  }
});

test("the exported origin list is frozen and matches capacitor.config.ts", () => {
  assert.equal(Object.isFrozen(CAPACITOR_WEBVIEW_ORIGINS), true);
  // androidScheme: 'https', iosScheme: 'capacitor', hostname: 'localhost'
  assert.deepEqual([...CAPACITOR_WEBVIEW_ORIGINS], ["https://localhost", "capacitor://localhost"]);
});

// ─── The release path, separate from the trial path ─────────────────

test("a release deployment can allow native origins without any trial machinery", () => {
  const origins = webViewAllowedOrigins({
    RORA_NATIVE_APP_ORIGINS: "https://localhost, capacitor://localhost",
    NODE_ENV: "production",
    RORA_DEPLOYMENT_TIER: "production",
  });
  assert.deepEqual(origins, ["https://localhost", "capacitor://localhost"]);
});

test("the two paths are independent, and neither implies the other", () => {
  // Production with no configuration: nothing, which is the correct default.
  assert.deepEqual(webViewAllowedOrigins({ RORA_DEPLOYMENT_TIER: "production" }), []);

  // Configured release origins do NOT switch on the trial's endpoints, and the
  // trial does not require the release variable to be set.
  assert.deepEqual(configuredNativeOrigins({ RORA_NATIVE_APP_ORIGINS: "https://localhost" }), ["https://localhost"]);
  assert.deepEqual(configuredNativeOrigins({}), []);
});

test("a configured origin is an origin, or it is refused", () => {
  for (const bad of [
    "*", "", "   ", "localhost", "http://localhost", "ftp://localhost",
    "https://localhost/app", "https://localhost?x=1", "https://localhost#f",
    "https://user:pass@localhost", "not a url", "https://",
  ]) {
    assert.equal(parseNativeOrigin(bad), null, `bad=${JSON.stringify(bad)}`);
  }
  assert.equal(parseNativeOrigin("https://localhost"), "https://localhost");
  assert.equal(parseNativeOrigin("capacitor://localhost"), "capacitor://localhost");
  assert.equal(parseNativeOrigin("  https://app.example:8443  "), "https://app.example:8443");
  assert.equal(parseNativeOrigin("https://localhost/"), "https://localhost", "a bare root path is still an origin");
});

test("a wildcard can never reach the allowlist", () => {
  assert.deepEqual(webViewAllowedOrigins({ RORA_NATIVE_APP_ORIGINS: "*" }), []);
  assert.deepEqual(webViewAllowedOrigins({ RORA_NATIVE_APP_ORIGINS: "*, https://localhost" }), ["https://localhost"]);
});

test("duplicate origins across both paths collapse", () => {
  const origins = webViewAllowedOrigins({
    RORA_NATIVE_APP_ORIGINS: "https://localhost",
    RORA_MOBILE_TRIAL_ENABLED: "1",
    RORA_DEPLOYMENT_TIER: "staging",
    RORA_MOBILE_TRIAL_API_ORIGIN: "https://api.mobile-trial.example",
    RORA_MOBILE_TRIAL_CALLBACK: "roratrial://oauth/return",
    REDIS_URL: "redis://example",
  });
  assert.deepEqual(origins, ["https://localhost", "capacitor://localhost"]);
  assert.equal(new Set(origins).size, origins.length, "no duplicates");
});
