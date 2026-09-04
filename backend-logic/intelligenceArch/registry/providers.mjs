// Intelligence Core — provider identity.
//
// Provider identity is CODE, never a database row. A table that names an
// executable adapter is an arbitrary-code-selection surface reachable by
// whoever can write that table; the database owns enablement and routing, which
// are decisions, not code paths.
//
// The `configured` predicate is per provider. The old seam had ONE credential
// check — `ANTHROPIC_API_KEY` non-empty — and it gated all three workloads plus
// the platform health observation, which is why an installed-but-unused second
// provider would have made the whole platform look unhealthy. Here, only an
// EFFECTIVE ROUTE whose provider is unconfigured degrades anything.

const PROVIDERS = Object.freeze([
  Object.freeze({
    id: "anthropic",
    label: "Anthropic",
    credentialEnv: "ANTHROPIC_API_KEY",
    adapter: () => import("../adapters/anthropicAdapter.mjs"),
  }),
  Object.freeze({
    id: "openai",
    label: "OpenAI",
    credentialEnv: "OPENAI_API_KEY",
    adapter: () => import("../adapters/openaiAdapter.mjs"),
  }),
]);

const BY_ID = new Map(PROVIDERS.map((p) => [p.id, p]));

export function providerEntry(id) {
  return BY_ID.get(id) || null;
}

export function listProviders() {
  return PROVIDERS;
}

export function providerIds() {
  return PROVIDERS.map((p) => p.id);
}

/**
 * Is this provider's credential present?
 *
 * Trimmed, unlike the seam's `.length > 0`, which passed a whitespace-only key
 * and then failed as an auth error at request time — "configured" answered
 * twice, differently.
 */
export function isProviderConfigured(id, env = process.env) {
  const entry = BY_ID.get(id);
  if (!entry) return false;
  const value = env[entry.credentialEnv];
  return typeof value === "string" && value.trim().length > 0;
}

export function configuredProviderIds(env = process.env) {
  return providerIds().filter((id) => isProviderConfigured(id, env));
}
