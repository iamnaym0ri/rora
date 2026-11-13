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

/**
 * Release 2.2.17 (owner item 26): every provider button appears at once. Before the first answer
 * (`availability` null: no server answer yet and nothing remembered), the screen reserves the buttons
 * the build allows, invisibly, so nothing shows and nothing jumps; it shows them when the answer lands.
 * @returns {{providers: string[], pending: boolean}}
 */
export function authProviderButtons(availability, flags) {
  if (!availability) return { providers: PROVIDER_ORDER.filter((provider) => Boolean(flags?.[provider])), pending: true };
  return { providers: visibleAuthProviders(availability, flags), pending: false };
}

/** The last server answer, remembered so the next load starts from it. Only a real answer is kept. */
export function encodeRememberedProviders(availability) {
  if (!availability?.resolved || !availability.providers) return null;
  return JSON.stringify({ v: 1, providers: Object.fromEntries(PROVIDER_ORDER.map((provider) => [provider, availability.providers[provider] === true])) });
}

export function decodeRememberedProviders(raw) {
  try {
    const parsed = JSON.parse(String(raw || ""));
    if (parsed?.v !== 1 || !parsed.providers || typeof parsed.providers !== "object") return null;
    if (!PROVIDER_ORDER.every((provider) => typeof parsed.providers[provider] === "boolean")) return null;
    const providers = Object.freeze(Object.fromEntries(PROVIDER_ORDER.map((provider) => [provider, parsed.providers[provider]])));
    return { resolved: true, providers, remembered: true };
  } catch {
    return null;
  }
}
