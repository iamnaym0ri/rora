import { mobileTrialConfig } from "./trialConfig.js";

/**
 * The origins a bundled Capacitor WebView presents as `Origin` on every API
 * call.
 *
 * A bundled app does NOT serve the document from the API origin. Capacitor
 * hands the WebView a local origin derived from `capacitor.config.ts`
 * (`androidScheme: 'https'`, `iosScheme: 'capacitor'`, `hostname: 'localhost'`),
 * so every request the app makes is cross-origin and needs an exact CORS
 * allowlist entry. Without one the browser refuses the credentialed response
 * and the app looks "logged out" while the session is perfectly valid.
 *
 * These are exact strings, never a wildcard and never a pattern. `capacitor:`
 * is an opaque scheme: it cannot be reached from a web page, so allowlisting it
 * does not widen the browser attack surface.
 *
 * ─── Two ways in, deliberately separate ────────────────────────────────────
 *
 * `RORA_NATIVE_APP_ORIGINS` is the RELEASE path: an explicit, operator-set
 * list, empty by default, which a production deployment can carry without any
 * trial machinery being present. The trial gate below is the DEVELOPMENT path
 * and stays confined to non-production tiers.
 *
 * They are separate because the trial config also turns on development-only
 * endpoints. Making release origins depend on it would mean shipping those
 * endpoints to production to make media load, which is exactly backwards.
 */
export const CAPACITOR_WEBVIEW_ORIGINS = Object.freeze([
  "https://localhost",     // Android, androidScheme: 'https'
  "capacitor://localhost", // iOS, iosScheme: 'capacitor'
]);

/** Schemes a bundled document can legitimately present. */
const NATIVE_SCHEMES = new Set(["https:", "capacitor:", "ionic:"]);

/**
 * Parse one configured origin, or return null.
 *
 * Strict on purpose: an origin is a scheme, host and optional port and nothing
 * else. A value carrying a path, query, fragment or credentials is a
 * misconfiguration, and silently trimming it to something that "works" is how a
 * wrong entry ends up in a CORS allowlist.
 */
export function parseNativeOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "*" || raw.length > 253) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!NATIVE_SCHEMES.has(url.protocol)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname && url.pathname !== "/") return null;
  if (!url.host) return null;
  // NOT `url.origin`. `capacitor:` and `ionic:` are non-special schemes, and
  // the URL standard defines the origin of a non-special URL as opaque — Node
  // returns the literal string "null" for them. Comparing that against an
  // incoming `Origin` header would match nothing, or worse, match a header that
  // literally says "null", which is what a sandboxed frame sends. Build it from
  // the parts instead.
  return `${url.protocol}//${url.host}`;
}

/** The explicitly configured release origins. Empty unless an operator sets it. */
export function configuredNativeOrigins(env = process.env) {
  return String(env.RORA_NATIVE_APP_ORIGINS || "")
    .split(",")
    .map((entry) => parseNativeOrigin(entry))
    .filter(Boolean);
}

/**
 * The trial's development origins, or an empty list.
 *
 * Gated on the mobile trial configuration rather than on a flag of its own.
 * `mobileTrialConfig()` already refuses to resolve unless the deployment tier
 * is development or staging AND the API origin is not a production host, so a
 * production deployment cannot pick these up by accident.
 */
export function trialWebViewOrigins(env = process.env) {
  let config = null;
  try {
    config = mobileTrialConfig(env);
  } catch {
    // A misconfigured trial is a closed trial. trialConfig throws on a bad
    // origin/callback; that must not widen CORS, and it must not crash boot
    // here — server.js surfaces the same misconfiguration on its own path.
    return [];
  }
  return config ? [...CAPACITOR_WEBVIEW_ORIGINS] : [];
}

/**
 * Every native origin this deployment accepts: configured release origins plus
 * the trial's, de-duplicated. Empty on a production deployment that has not
 * been told about an app, which is the correct default.
 */
export function webViewAllowedOrigins(env = process.env) {
  return Array.from(new Set([...configuredNativeOrigins(env), ...trialWebViewOrigins(env)]));
}
