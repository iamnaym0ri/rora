function envFlag(value, fallback) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  return fallback;
}

/**
 * Which providers the auth screens offer.
 *
 * Google defaulted to `false` while the strategy was being built. It has been
 * live on the backend for some time — /auth/google/start returns a correct 302
 * to Google — so the default now matches reality. Either flag can still be
 * forced off from the environment (VITE_AUTH_GOOGLE_ENABLED=false) without a
 * deploy of this file, which is the switch to reach for if a provider needs to
 * be pulled in a hurry.
 *
 * Apple defaults to FALSE, and the rule above is why. The backend strategy is
 * written and wired, but no Apple registration exists yet: no Services ID, no
 * key, no registered Return URL. A default of `true` would put a button on the
 * login screen that can only ever land on "Apple sign-in is unavailable".
 * Turning it on is the last step of the Apple Developer setup, not the first —
 * set VITE_AUTH_APPLE_ENABLED=true once /auth/apple/start actually redirects
 * to appleid.apple.com.
 */
export const AUTH_PROVIDER_FLAGS = {
  google: envFlag(import.meta.env.VITE_AUTH_GOOGLE_ENABLED, true),
  discord: envFlag(import.meta.env.VITE_AUTH_DISCORD_ENABLED, true),
  apple: envFlag(import.meta.env.VITE_AUTH_APPLE_ENABLED, false),
};

export function isAuthProviderEnabled(provider) {
  const key = String(provider || "").trim().toLowerCase();
  return Boolean(AUTH_PROVIDER_FLAGS[key]);
}
