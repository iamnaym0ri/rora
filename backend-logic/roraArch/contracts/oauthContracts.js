/**
 * OAuth Contracts — Shared parsing + profile extraction for Google & Discord providers.
 */

/**
 * Extract a normalized profile from a Google OAuth profile object.
 * @param {object} profile - Passport-style profile or raw token info
 * @returns {{ providerUserId: string, email: string|null, emailVerified: boolean, name: string|null, avatar: string|null }}
 */
export function extractGoogleProfile(profile) {
  const emails = profile.emails || [];
  const primaryEmail = emails.find((e) => e.verified !== false) || emails[0];

  return {
    provider: "google",
    providerUserId: String(profile.id),
    email: primaryEmail?.value || profile.email || null,
    emailVerified: primaryEmail?.verified !== false,
    name: profile.displayName || profile.name?.givenName || null,
    avatar: profile.photos?.[0]?.value || null,
  };
}

/**
 * Extract a normalized profile from a Discord OAuth profile object.
 * @param {object} profile - Passport-style profile or raw Discord user
 * @returns {{ providerUserId: string, email: string|null, emailVerified: boolean, name: string|null, avatar: string|null }}
 */
export function extractDiscordProfile(profile) {
  return {
    provider: "discord",
    providerUserId: String(profile.id),
    email: profile.email || null,
    emailVerified: !!profile.verified,
    name: profile.global_name || profile.username || null,
    avatar: profile.avatar
      ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
      : null,
  };
}

/**
 * Supported providers list.
 */
export const SUPPORTED_PROVIDERS = ["google", "discord"];

/**
 * Validate a provider name.
 */
export function isValidProvider(provider) {
  return SUPPORTED_PROVIDERS.includes(String(provider || "").toLowerCase());
}
