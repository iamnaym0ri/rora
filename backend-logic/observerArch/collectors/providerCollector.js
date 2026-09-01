import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observation } from "./helpers.js";

async function boundedGet(url, { timeoutMs = 5_000, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  const started = Date.now();
  try {
    const response = await fetch(url, { method: "GET", headers, signal: controller.signal });
    return { reachable: response.ok, status: response.status, latencyMs: Date.now() - started };
  } catch (error) {
    return { reachable: false, status: null, latencyMs: null, reason: error?.name === "AbortError" ? "timeout" : "request_failed" };
  } finally {
    clearTimeout(timer);
  }
}

export async function collectOauthHealth({ env = process.env } = {}) {
  const providers = [
    { key: "google", configured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), url: "https://accounts.google.com/.well-known/openid-configuration" },
    { key: "discord", configured: Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET), url: "https://discord.com/api/v10" },
  ];
  const results = [];
  for (const provider of providers) {
    results.push({ key: provider.key, configured: provider.configured, ...(provider.configured ? await boundedGet(provider.url) : { reachable: null, status: null, latencyMs: null, reason: "not_configured" }) });
  }
  return results;
}

export async function collectMediaHealth({ env = process.env } = {}) {
  const openverse = await boundedGet("https://api.openverse.org/v1/images/?page_size=1");
  return {
    openverse,
    giphy: { configured: Boolean(env.GIPHY_API_KEY), reachability: "not_probed_to_avoid_billable_request" },
    pexels: { configured: Boolean(env.PEXELS_API_KEY), reachability: "not_probed_to_avoid_billable_request" },
    livekit: { configured: Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET), reachability: "not_probed_without_room_mutation" },
    spotify: { configured: Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET), reachability: "not_probed_without_token_exchange" },
  };
}

export const providerCollector = Object.freeze({
  collectorId: "external.provider_health",
  targets: [
    { systemId: "provider.oauth", sourceId: "oauth.health", mechanism: COLLECTION_MECHANISM.POLL, freshnessSeconds: 1800 },
    { systemId: "provider.media_sources", sourceId: "media.provider_health", mechanism: COLLECTION_MECHANISM.POLL, freshnessSeconds: 1800 },
  ],
  async collect({ now = new Date(), env = process.env } = {}) {
    const oauth = await collectOauthHealth({ env });
    const configuredOauth = oauth.filter((entry) => entry.configured);
    const oauthHealth = !configuredOauth.length
      ? HEALTH_STATE.UNAVAILABLE
      : configuredOauth.every((entry) => entry.reachable) ? HEALTH_STATE.HEALTHY : HEALTH_STATE.DEGRADED;
    const media = await collectMediaHealth({ env });
    // One public provider is actively probed; billable/token-minting canaries
    // are intentionally not. This observation is useful configuration and
    // reachability evidence but cannot honestly verdict the aggregate system.
    const mediaHealth = media.openverse.reachable ? null : HEALTH_STATE.UNAVAILABLE;
    return [
      observation({
        systemId: "provider.oauth", sourceId: "oauth.health", mechanism: COLLECTION_MECHANISM.POLL,
        kind: OBSERVATION_KIND.REACHABILITY, observedAt: now, value: { providers: oauth }, healthImplication: oauthHealth,
        freshnessSeconds: 1800, evidenceRef: `provider-health:oauth:${now.toISOString()}`,
        detail: { signInPerformed: false, configuredProviderCount: configuredOauth.length },
      }),
      observation({
        systemId: "provider.media_sources", sourceId: "media.provider_health", mechanism: COLLECTION_MECHANISM.POLL,
        kind: OBSERVATION_KIND.REACHABILITY, observedAt: now, value: media, healthImplication: mediaHealth,
        freshnessSeconds: 1800, evidenceRef: `provider-health:media:${now.toISOString()}`,
        detail: { partialCoverage: true, reason: "billable_or_mutating_provider_canaries_not_authorized" },
      }),
    ];
  },
});
