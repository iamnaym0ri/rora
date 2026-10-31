/**
 * OAuth Contracts — Shared parsing + profile extraction for Google, Discord
 * and Apple.
 *
 * The one rule this file exists to hold: every extractor returns the SAME
 * five-key shape, because handleOAuthCallback treats them interchangeably.
 * A provider-specific key added here is a silent break of that contract —
 * see the Discord connector snapshot note further down for what to do instead.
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

// ─── Apple ───────────────────────────────────────────────────────────
//
// Apple is a different shape of provider and the differences are not cosmetic.
//
//   * There is no profile endpoint. Everything we are ever told arrives inside
//     a signed `id_token` (verified in appleIdentity.js) plus, ONCE, an
//     unsigned `user` field in the first callback POST.
//   * The name is supplied on the FIRST authorization only. Never again — not
//     on the second sign-in, not after the person revokes and re-authorizes.
//     If we do not capture it then, it is gone, and Apple considers that a
//     feature.
//   * The email may be a per-app relay address ending in privaterelay.appleid.com.
//     It is a real, deliverable address that forwards to the person, and it is
//     stable for this app. It must be treated as an ordinary address.
//   * The email may be absent entirely: a person can decline to share it, and a
//     repeat sign-in can arrive without one. `sub` is the only guaranteed field.

/** Apple's per-app forwarding domain. */
export const APPLE_PRIVATE_RELAY_DOMAIN = "privaterelay.appleid.com";

/**
 * Whether an address is one of Apple's relay addresses.
 *
 * Not used to refuse anything — a relay address is a legitimate way to have an
 * account here. It exists so surfaces that explain "we emailed you" can say
 * something true about where that mail actually goes.
 */
export function isApplePrivateRelayEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  return clean.endsWith(`@${APPLE_PRIVATE_RELAY_DOMAIN}`);
}

/**
 * Parse the `user` form field Apple posts on a first authorization.
 *
 * Apple sends it as a JSON *string* inside the form body, shaped
 * `{"name":{"firstName":"Ada","lastName":"Lovelace"},"email":"ada@example.com"}`.
 *
 * This payload is NOT signed. Anything security-relevant — the subject, the
 * address we key an account on — comes from the id_token instead. Returns null
 * rather than throwing, because a repeat login legitimately has no `user` field
 * at all and that is not an error.
 */
export function parseAppleUserPayload(raw) {
  if (raw && typeof raw === "object") return normalizeAppleUserPayload(raw);
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    return normalizeAppleUserPayload(JSON.parse(text));
  } catch {
    return null;
  }
}

function normalizeAppleUserPayload(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  // Two shapes arrive here and both must work. Apple's wire format nests the
  // name — `{name:{firstName,lastName},email}` — while an ALREADY-normalized
  // payload is flat. The callback parses the wire format and then passes the
  // result to extractAppleProfile, which parses again; reading only the nested
  // shape meant that second pass quietly returned two empty strings, and every
  // Apple account would have been created with no name at all. Since Apple
  // sends the name exactly once, for ever, that name would never have come
  // back.
  const nested = parsed.name && typeof parsed.name === "object" ? parsed.name : {};
  const firstName = String(nested.firstName ?? parsed.firstName ?? "").trim();
  const lastName = String(nested.lastName ?? parsed.lastName ?? "").trim();
  const email = String(parsed.email || "").trim().toLowerCase();
  if (!firstName && !lastName && !email) return null;
  return { firstName, lastName, email: email || null };
}

/**
 * Extract a normalized profile from a VERIFIED Apple identity.
 *
 * @param {object} identity     output of verifyAppleIdToken — already verified
 * @param {object|null} userPayload  the first-authorization name payload, if any
 * @returns {{ provider: string, providerUserId: string, email: string|null, emailVerified: boolean, name: string|null, avatar: string|null }}
 */
export function extractAppleProfile(identity, userPayload = null) {
  const supplied = parseAppleUserPayload(userPayload);
  const first = supplied?.firstName || "";
  const last = supplied?.lastName || "";
  const fullName = `${first} ${last}`.trim();

  return {
    provider: "apple",
    providerUserId: String(identity?.subject || ""),
    // Only the signed token decides the address. The `user` payload carries one
    // too, but it is attacker-controllable in a way the id_token is not, and
    // the email is what the account-linking path matches on.
    email: identity?.email || null,
    emailVerified: identity?.emailVerified === true,
    // Null on every sign-in after the first. handleOAuthCallback already copes
    // with a null name (Google can produce one too) by falling back to the
    // username step, so this needs no special case downstream.
    name: fullName || null,
    // Apple never supplies a photo, at all, by design. Returning null keeps the
    // shared shape whole rather than dropping the key.
    avatar: null,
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
    // CS-1 (PS-SAFE-API-906): only Discord's avatar HASH is kept, never a cdn.discordapp.com URL. Rora
    // never shows an external image it hasn't scanned; the card shows an avatar only once one is imported
    // through admission (connectorContract.js discordIdentity / buildConnectorCardView).
    avatarHash: discordAvatarHash(profile.avatar),
    accountCreatedAt: discordAccountCreatedAt(profile.id),
    connections: selectPublicDiscordConnections(profile.connections),
  };
}

/** Discord's avatar hash (32 hex, "a_" when animated), or null for anything else. */
export function discordAvatarHash(value) {
  const hash = typeof value === "string" ? value.trim() : "";
  return /^(?:a_)?[0-9a-f]{32}$/.test(hash) ? hash : null;
}

/**
 * Supported providers list.
 *
 * handleOAuthCallback refuses anything not named here, so a provider is not
 * actually reachable until it appears in this array — whatever else is wired.
 */
export const SUPPORTED_PROVIDERS = ["google", "discord", "apple"];

/**
 * Display names. A map rather than a ternary: the old
 * `p === "google" ? "Google" : "Discord"` labelled every future provider
 * "Discord", which would have told an Apple user to go and sign in with a
 * service they have never used.
 */
const PROVIDER_DISPLAY_NAMES = {
  google: "Google",
  discord: "Discord",
  apple: "Apple",
};

/**
 * Human-readable provider names for user-facing copy: "Google",
 * "Google or Discord". Kept here so login, signup and account settings all
 * phrase it identically.
 */
export function describeProviders(providers) {
  const names = (Array.isArray(providers) ? providers : [providers])
    .map((p) => String(p || "").trim().toLowerCase())
    .filter((p) => SUPPORTED_PROVIDERS.includes(p))
    .map((p) => PROVIDER_DISPLAY_NAMES[p]);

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
