export function mobileTrialConfig(env = process.env) {
  if (env.RORA_MOBILE_TRIAL_ENABLED !== '1') return null;
  if (!['development', 'staging'].includes(env.RORA_DEPLOYMENT_TIER)) throw new Error('Mobile trial requires an explicit non-production deployment tier');
  const api = new URL(env.RORA_MOBILE_TRIAL_API_ORIGIN);
  if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash
    || ['api.rorasocial.com', 'rorasocial.com', 'www.rorasocial.com'].includes(api.hostname)) throw new Error('Mobile trial requires a non-production HTTPS API origin');
  const callback = env.RORA_MOBILE_TRIAL_CALLBACK;
  // A custom-scheme development callback is NOT a verified universal link.
  if (callback !== 'roratrial://oauth/return') throw new Error('Unsupported mobile trial callback');
  if (!env.REDIS_URL) throw new Error('Mobile trial requires existing Redis; no memory fallback');
  return { apiOrigin: api.origin, callback };
}

// ─── Production app sign-in (API release 2.2.13b, owner brief 11 Nov 2026) ─────────────────────────────────────
//
// The function above is the DEVELOPMENT trial and is unchanged: it never resolves against production. The shipped
// iPhone and Android apps (2.2.13 and later) nevertheless sign in with exactly this handoff, so production needs an
// explicit mode of its own, OFF unless the operator sets both variables:
//
//   RORA_MOBILE_HANDOFF_ENABLED=1
//   RORA_MOBILE_HANDOFF_API_ORIGIN=https://api.rorasocial.com
//
// It resolves only when:
//   - the origin is exactly https://api.rorasocial.com (no port, path, query, fragment or credentials), AND it is the
//     API's own public origin: every configured OAuth callback (GOOGLE_/DISCORD_/APPLE_CALLBACK_URL) is on it. The
//     browser leg's session cookie is set at /auth/<provider>/start on this origin and must come back to the
//     provider callback on the same origin, or no browser leg could ever complete;
//   - the development trial is not also enabled (the two are exclusive, so a production mode can never inherit the
//     trial's development CORS origins, see webViewOrigins.js);
//   - Redis is configured (REDIS_URL). There is no memory fallback: attempts must survive instances and restarts and
//     be consumed atomically (handoffStore.js compare-and-swap).
// The callback is FIXED at roratrial://oauth/return, the only return the shipped apps accept (AndroidManifest intent
// filter; iOS ASWebAuthenticationSession callbackURLScheme "roratrial"; urlPolicy.js parseOAuthReturn). It is not a
// variable, so it cannot be pointed anywhere else.
//
// Why a private-use scheme is acceptable here (RFC 8252 §7.1, §8.1), and what carries the security:
//   - PKCE S256: the app sends only challenge = BASE64URL(SHA-256(verifier)); the 256-bit verifier never leaves the
//     app until redemption, over the app's own TLS connection.
//   - state: 256 bits, returned in the callback and compared (timing-safe) at redemption, and by the app.
//   - the attempt is bound to the app's session: its record holds a digest of the app session id, the app session
//     holds the attempt id, and redemption requires both, plus the verifier and the one-time 120-second code.
//   - so an Android app that intercepts the roratrial:// redirect learns attempt, state and code but cannot redeem
//     them: it has neither the Rora app's session cookie (in the Rora WebView's own cookie jar) nor the verifier.
//   - on iOS, ASWebAuthenticationSession delivers the callback only to the session that started it.
//   - the browser leg is bound too: begin() records the browser session, complete() requires the same one, and an
//     attempt completes only as the outcome its intent asked for; every step is compare-and-swap, single use.
// Residual risk (disclosed, inherent to any private-use scheme): a user tricked into opening a link to an attempt that
// an attacker created, on a device that also runs a malicious app claiming roratrial://, would hand that app a code
// the attacker can redeem. A claimed https redirect (App Links / Universal Links) removes it; that needs an app change.
export const MOBILE_HANDOFF_CALLBACK = "roratrial://oauth/return";
export const PRODUCTION_HANDOFF_ORIGIN = "https://api.rorasocial.com";
const OAUTH_CALLBACK_VARIABLES = Object.freeze(["GOOGLE_CALLBACK_URL", "DISCORD_CALLBACK_URL", "APPLE_CALLBACK_URL"]);

export function mobileProductionHandoffConfig(env = process.env) {
  if (env.RORA_MOBILE_HANDOFF_ENABLED !== "1") return null;
  if (env.RORA_MOBILE_TRIAL_ENABLED === "1") throw new Error("Mobile handoff: production mode and the development trial are exclusive");
  let api;
  try { api = new URL(env.RORA_MOBILE_HANDOFF_API_ORIGIN); } catch { throw new Error("Mobile handoff requires the production API origin"); }
  if (api.protocol !== "https:" || api.username || api.password || api.port || api.pathname !== "/" || api.search || api.hash
    || api.origin !== PRODUCTION_HANDOFF_ORIGIN) throw new Error("Mobile handoff requires the production API origin");
  const callbacks = OAUTH_CALLBACK_VARIABLES.map((name) => String(env[name] || "").trim()).filter(Boolean);
  if (!callbacks.length) throw new Error("Mobile handoff requires the API's OAuth callback URLs");
  for (const value of callbacks) {
    let origin = null;
    try { origin = new URL(value).origin; } catch { origin = null; }
    if (origin !== api.origin) throw new Error("Mobile handoff origin is not the API's own public origin");
  }
  if (!env.REDIS_URL) throw new Error("Mobile handoff requires existing Redis; no memory fallback");
  return { apiOrigin: api.origin, callback: MOBILE_HANDOFF_CALLBACK, mode: "production" };
}

/**
 * The handoff configuration every consumer uses: the development trial (unchanged) or the production mode, never
 * both. null when neither is enabled, which is production's behaviour before 2.2.13b. Throws on a misconfiguration,
 * which each consumer treats as closed.
 */
export function mobileHandoffConfig(env = process.env) {
  const trial = mobileTrialConfig(env);
  if (trial) {
    if (env.RORA_MOBILE_HANDOFF_ENABLED === "1") throw new Error("Mobile handoff: production mode and the development trial are exclusive");
    return { ...trial, mode: "trial" };
  }
  return mobileProductionHandoffConfig(env);
}
