// The public projection of provider availability.
//
// Exactly one boolean per provider and nothing else: no client id, no
// callback URL, no reason. A signed-out screen needs to know whether a button
// would work; it does not need to know why one would not.

export const AUTH_PROVIDERS = Object.freeze(["google", "discord", "apple"]);

export function authProvidersProjection(availability = {}) {
  const providers = {};
  for (const provider of AUTH_PROVIDERS) {
    providers[provider] = Object.freeze({ available: availability[provider] === true });
  }
  return Object.freeze({ providers: Object.freeze(providers) });
}
