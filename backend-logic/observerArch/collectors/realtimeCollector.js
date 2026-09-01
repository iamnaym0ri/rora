import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observerConfig } from "../config.js";
import { observation } from "./helpers.js";

export async function runRealtimeCanary({ client = supabase, timeoutMs = observerConfig().realtimeTimeoutMs } = {}) {
  const nonce = crypto.randomUUID();
  const channel = client.channel(`observer-canary-${nonce}`, { config: { broadcast: { self: true } } });
  const startedAt = Date.now();
  let timer;
  try {
    return await new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };
      channel.on("broadcast", { event: "observer-canary" }, (payload) => {
        if (payload?.payload?.nonce === nonce) done({ delivered: true, latencyMs: Date.now() - startedAt, reason: null });
      });
      timer = setTimeout(() => done({ delivered: false, latencyMs: null, reason: "realtime_canary_timeout" }), timeoutMs);
      timer.unref?.();
      channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          try {
            const response = await channel.send({ type: "broadcast", event: "observer-canary", payload: { nonce } });
            if (response !== "ok") done({ delivered: false, latencyMs: null, reason: `realtime_send_${String(response)}` });
          } catch {
            done({ delivered: false, latencyMs: null, reason: "realtime_send_failed" });
          }
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          done({ delivered: false, latencyMs: null, reason: `realtime_${status.toLowerCase()}` });
        }
      });
    });
  } finally {
    clearTimeout(timer);
    await client.removeChannel(channel).catch(() => {});
  }
}

export const realtimeCollector = Object.freeze({
  collectorId: "supabase.realtime_canary",
  targets: [Object.freeze({
    systemId: "supabase.realtime",
    sourceId: "realtime.delivery",
    mechanism: COLLECTION_MECHANISM.EVENT,
    freshnessSeconds: 900,
  })],
  async collect({ now = new Date(), realtimeClient = supabase } = {}) {
    const result = await runRealtimeCanary({ client: realtimeClient });
    return [observation({
      systemId: "supabase.realtime",
      sourceId: "realtime.delivery",
      mechanism: COLLECTION_MECHANISM.EVENT,
      kind: result.delivered ? OBSERVATION_KIND.LATENCY : OBSERVATION_KIND.ERROR,
      observedAt: now,
      value: { delivered: result.delivered, latencyMs: result.latencyMs },
      healthImplication: result.delivered ? HEALTH_STATE.HEALTHY : HEALTH_STATE.UNAVAILABLE,
      freshnessSeconds: 900,
      evidenceRef: `realtime-canary:${now.toISOString()}`,
      detail: { reason: result.reason, canary: "private_ephemeral_broadcast", productDataTouched: false },
    })];
  },
});
