/**
 * Which providers a SIGNED-OUT screen may offer — the pure decision.
 *
 * Two authorities, both required:
 *   · the build flag says a provider may be SHOWN;
 *   · the server (`GET /rora/main/auth/providers`) says it is actually ready —
 *     registered, and for Apple also able to store the token it must revoke
 *     at deletion.
 *
 * A flag alone never advertises a provider, and a server answer never shows one
 * the build has switched off. While the server has not answered (or could not
 * be reached), a provider that is live by default keeps its button and a
 * provider that is dark by default (Apple) waits for an explicit "available".
 */
export const PROVIDER_ORDER = Object.freeze(["apple", "google", "discord"]);

/** Live by default: offered before the server answers. Apple is not. */
export const DEFAULT_LIVE = Object.freeze({ google: true, discord: true, apple: false });

/** Turn the server's projection into one boolean per known provider. */
export function normalizeProviderAvailability(payload) {
  const providers = payload?.providers && typeof payload.providers === "object" ? payload.providers : {};
  const result = {};
  for (const provider of PROVIDER_ORDER) {
    const entry = providers[provider];
    result[provider] = Boolean(entry && typeof entry === "object" && entry.available === true);
  }
  return Object.freeze(result);
}

/**
 * @param {{resolved:boolean, providers:object|null}|null} availability
 * @param {object} flags — the build flags
 * @returns {string[]} providers to render, in order
 */
export function visibleAuthProviders(availability, flags) {
  return PROVIDER_ORDER.filter((provider) => {
    if (!flags?.[provider]) return false;
    if (availability?.resolved) return availability.providers?.[provider] === true;
    return DEFAULT_LIVE[provider] === true;
  });
}
