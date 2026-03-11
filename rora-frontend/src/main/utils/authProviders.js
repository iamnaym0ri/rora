function envFlag(value, fallback) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  return fallback;
}

export const AUTH_PROVIDER_FLAGS = {
  google: envFlag(import.meta.env.VITE_AUTH_GOOGLE_ENABLED, false),
  discord: envFlag(import.meta.env.VITE_AUTH_DISCORD_ENABLED, true),
};

export function isAuthProviderEnabled(provider) {
  const key = String(provider || "").trim().toLowerCase();
  return Boolean(AUTH_PROVIDER_FLAGS[key]);
}
