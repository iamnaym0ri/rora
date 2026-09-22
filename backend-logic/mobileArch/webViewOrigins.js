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
 * does not widen the browser attack surface, but it is still gated below so a
 * production deployment never carries it.
 */
export const CAPACITOR_WEBVIEW_ORIGINS = Object.freeze([
  "https://localhost",     // Android, androidScheme: 'https'
  "capacitor://localhost", // iOS, iosScheme: 'capacitor'
]);

/**
 * Returns the WebView origins to add to the CORS allowlist, or an empty array.
 *
 * Gated on the mobile trial configuration rather than on a flag of its own.
 * `mobileTrialConfig()` already refuses to resolve unless the deployment tier
 * is development or staging AND the API origin is not a production host, so a
 * production deployment cannot pick these up by accident. Phase 7 replaces this
 * gate with the real release identity; until then the trial gate IS the fence.
 */
export function webViewAllowedOrigins(env = process.env) {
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
