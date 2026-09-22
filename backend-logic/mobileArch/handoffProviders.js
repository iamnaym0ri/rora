/**
 * Which providers may complete a system-browser round trip into the app.
 *
 * One list, read by the attempt store (at creation) and by every completion
 * predicate (at redemption), so the two can never disagree. Apple is listed
 * because its start and callback routes already carry the handoff wrappers
 * (`prepareMobileTrialOAuth("apple")`, `captureMobileTrialCallback`); listing
 * it here widens nothing on its own — the Apple strategy is registered only
 * when fully configured, and an unconfigured start route answers
 * `oauth_provider_unavailable` exactly as before.
 *
 * The frontend mirror is `rora-frontend/src/platform/mobileOAuth.js`.
 */
export const HANDOFF_PROVIDERS = Object.freeze(['google', 'discord', 'apple']);

export function isHandoffProvider(value) {
  return HANDOFF_PROVIDERS.includes(value);
}
