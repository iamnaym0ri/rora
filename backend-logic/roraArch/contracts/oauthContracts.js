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
  const primaryEmail = emails.find((e) => e.verified === true) || emails[0];

  return {
    provider: "google",
    providerUserId: String(profile.id || ""),
    email: primaryEmail?.value || profile.email || null,
    emailVerified: primaryEmail ? primaryEmail.verified === true : profile.email_verified === true,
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
    providerUserId: String(profile.id || ""),
    email: profile.email || null,
    emailVerified: profile.verified === true,
    name: profile.global_name || profile.username || null,
    avatar: profile.avatar
      ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
      : null,
  };
}

// ─── Connector snapshot (Discord) ────────────────────────────────────
//
// Deliberately NOT part of extractDiscordProfile. That function's output is the
// shared auth shape, and handleOAuthCallback treats Google's and Discord's
// interchangeably — adding provider-specific keys there would quietly break
// that. The connector snapshot rides alongside on the passport user object and
// is only read by the account-linking path.

/**
 * Discord connection types we have a Rora tile for, mapped to that tile's key.
 * Anything not listed still shows as a verified connection, it just doesn't
 * light up a tile.
 */
export const DISCORD_CONNECTION_TILE_MAP = {
  steam: "steam",
  spotify: "spotify",
  youtube: "youtube",
  xbox: "xbox",
  playstation: "playstation",
  twitch: "twitch",
  github: "github",
};

/**
 * Discord snowflakes encode their creation time in the high bits: the top 42
 * bits are milliseconds since the first second of 2015.
 *
 * passport-discord-auth computes this with float division, which loses
 * precision on a 64-bit id. BigInt gets it exactly right, and "member since"
 * being off by a day is the kind of small wrongness people notice on their own
 * profile.
 */
export function discordAccountCreatedAt(snowflake) {
  const DISCORD_EPOCH_MS = 1420070400000n;
  try {
    const id = BigInt(String(snowflake || "").trim());
    if (id <= 0n) return null;
    return new Date(Number((id >> 22n) + DISCORD_EPOCH_MS)).toISOString();
  } catch {
    return null;
  }
}

/**
 * Which of a person's Discord connections we are willing to surface.
 *
 * The bar is deliberately high, and `visibility === 1` is the important one:
 * that is Discord's own "display on profile" toggle. Honouring it means we only
 * ever repeat something the person already chose to make public on Discord —
 * we never turn a private link into a public one on their behalf.
 */
export function selectPublicDiscordConnections(connections) {
  if (!Array.isArray(connections)) return [];
  return connections
    .filter((c) => (
      c
      && typeof c === "object"
      && c.verified === true
      && c.revoked !== true
      && Number(c.visibility) === 1
      && String(c.type || "").trim()
    ))
    .map((c) => ({
      type: String(c.type).trim().toLowerCase(),
      name: String(c.name || "").trim() || null,
      tileKey: DISCORD_CONNECTION_TILE_MAP[String(c.type).trim().toLowerCase()] || null,
    }))
    // One row per service. Someone with two Steam accounts linked gets one
    // Steam row, not a duplicated tile.
    .filter((c, i, all) => all.findIndex((o) => o.type === c.type) === i)
    .slice(0, 12);
}

/**
 * Everything the connector card needs from a Discord OAuth profile.
 * Returns null when the profile is unusable, so callers can skip the write
 * rather than storing a half-empty row.
 */
export function buildDiscordConnectorSnapshot(profile) {
  if (!profile || !profile.id) return null;
  return {
    provider: "discord",
    externalId: String(profile.id),
    username: String(profile.username || "").trim() || null,
    displayName: String(profile.global_name || profile.username || "").trim() || null,
    avatar: profile.avatar
      ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
      : null,
    accountCreatedAt: discordAccountCreatedAt(profile.id),
    connections: selectPublicDiscordConnections(profile.connections),
  };
}

/**
 * Supported providers list.
 */
export const SUPPORTED_PROVIDERS = ["google", "discord"];

/**
 * Human-readable provider names for user-facing copy: "Google",
 * "Google or Discord". Kept here so login, signup and account settings all
 * phrase it identically.
 */
export function describeProviders(providers) {
  const names = (Array.isArray(providers) ? providers : [providers])
    .map((p) => String(p || "").trim().toLowerCase())
    .filter((p) => SUPPORTED_PROVIDERS.includes(p))
    .map((p) => (p === "google" ? "Google" : "Discord"));

  const unique = [...new Set(names)];
  if (unique.length === 0) return "another sign-in method";
  if (unique.length === 1) return unique[0];
  return `${unique.slice(0, -1).join(", ")} or ${unique[unique.length - 1]}`;
}

/**
 * Validate a provider name.
 */
export function isValidProvider(provider) {
  return SUPPORTED_PROVIDERS.includes(String(provider || "").toLowerCase());
}
