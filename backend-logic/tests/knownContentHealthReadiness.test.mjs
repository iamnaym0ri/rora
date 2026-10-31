// Release 2.1 / PS-MON-API-062 (P3): after a restart, /health knownContent reported "holding" (reason not_checked)
// until the first upload computed readiness, although uploads would be admitted. Now /health reports "unchecked"
// until the same readiness admission uses (configuration and the evidence store) has been computed in the
// background, then the truthful state. No scan and no matcher call is ever made for this.
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");

const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const settle = () => new Promise((resolve) => setImmediate(resolve));

function stage({ storeReady = true, matchers = 1, clock = { t: 1_000_000 } } = {}) {
  const probes = { getBucket: 0, rpc: 0, match: 0 };
  const matcher = { id: "arachnid_shield", enabled: true, match: async () => { probes.match += 1; throw new Error("no scan may run for health"); } };
  const enabled = matchers ? [matcher] : [];
  const db = {
    storage: { getBucket: async () => { probes.getBucket += 1; return { data: { public: false }, error: null }; } },
    rpc: async (name) => { probes.rpc += 1; return { data: name === "known_content_evidence_store_ready_v1" ? storeReady : null, error: null }; },
  };
  const s = createKnownContentStage({
    env: ENV, log: quiet, db, now: () => clock.t,
    registry: { enabled, all: enabled, describe: () => enabled.map((m) => ({ provider: m.id, enabled: true })) },
    handleMatch: async () => {}, matchFence: { hold() {}, known: () => false },
    health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }), now: () => clock.t }),
  });
  return { s, probes, clock };
}

describe("PS-MON-API-062: knownContent health is truthful after a restart, with no scan", () => {
  test("a fresh process says unchecked (not holding), then ready once the background readiness check ran", async () => {
    const { s, probes } = stage();
    const first = s.healthSnapshot();
    expect(first.state).toBe("unchecked");
    expect(first.reason).toBe("not_checked");
    await settle();
    const second = s.healthSnapshot();
    expect(second.state).toBe("ready");
    expect(second.reason).toBeUndefined();
    expect(second.configuration).toMatchObject({ enabledMatchers: 1, evidenceKey: "present", evidenceStore: "ready", alertRoute: "present" });
    expect(second.window.scans).toBe(0);
    expect(second.holds).toEqual({ not_ready: 0, matcher_error: 0 });
    expect(probes.match).toBe(0);
  });

  test("an unavailable evidence store is reported as holding with its reason; no upload is counted as held", async () => {
    const { s, probes } = stage({ storeReady: false });
    expect(s.healthSnapshot().state).toBe("unchecked");
    await settle();
    const snap = s.healthSnapshot();
    expect(snap.state).toBe("holding");
    expect(snap.reason).toBe("evidence_store_unavailable");
    expect(snap.holds.not_ready).toBe(0);
    expect(probes.match).toBe(0);
  });

  test("missing configuration is holding immediately, whatever the background check says", () => {
    const { s } = stage({ matchers: 0 });
    const snap = s.healthSnapshot();
    expect(snap.state).toBe("holding");
    expect(snap.reason).toBe("no_enabled_matchers");
  });

  test("the background check runs at most once a minute, however often /health is read", async () => {
    const { s, probes, clock } = stage();
    s.healthSnapshot(); await settle();
    for (let i = 0; i < 5; i += 1) { s.healthSnapshot(); await settle(); }
    expect(probes.getBucket).toBe(1);
    clock.t += 61_000;
    s.healthSnapshot(); await settle();
    expect(probes.getBucket).toBe(2);
    expect(probes.match).toBe(0);
  });
});
