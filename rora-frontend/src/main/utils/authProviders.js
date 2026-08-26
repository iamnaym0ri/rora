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
 */
export const AUTH_PROVIDER_FLAGS = {
  google: envFlag(import.meta.env.VITE_AUTH_GOOGLE_ENABLED, true),
  discord: envFlag(import.meta.env.VITE_AUTH_DISCORD_ENABLED, true),
};

export function isAuthProviderEnabled(provider) {
  const key = String(provider || "").trim().toLowerCase();
  return Boolean(AUTH_PROVIDER_FLAGS[key]);
}
