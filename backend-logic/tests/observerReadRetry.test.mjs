// REFINEMENT #2998: the observer's collector reads retry ONCE on Envoy's keep-alive reset (shared/observerReadRetry.js).
// The Envoy replies below are byte-for-byte what envoyproxy/envoy:v1.39.0 (the data host's image) sends when the
// upstream closes the connection before headers: GET carries the 95-byte text; HEAD carries only its length.
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  ENVOY_CONNECTION_TERMINATION,
  RETRY_JITTER_MS,
  inObserverRead,
  isEnvoyConnectionTermination,
  isIdempotentRead,
  retryObserverReads,
  runObserverRead,
} from "../shared/observerReadRetry.js";
import { runCollector } from "../observerArch/collectors/index.js";

const REST = "http://data.invalid/rest/v1";
const envoyHeaders = () => ({ "content-type": "text/plain", "content-length": "95", server: "envoy" });
const envoyReset = () => new Response(ENVOY_CONNECTION_TERMINATION, { status: 503, headers: envoyHeaders() });
const envoyResetHead = () => new Response(null, { status: 503, headers: envoyHeaders() });
const ok = (body = [{ id: 1 }]) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

function harness(replies, { random = () => 0.5 } = {}) {
  const calls = [];
  const sleeps = [];
  const warnings = [];
  const fetchImpl = vi.fn(async (input, init = {}) => {
    calls.push({ input, method: init.method || "GET" });
    const next = replies.shift();
    return typeof next === "function" ? next() : next;
  });
  const wrapped = retryObserverReads(fetchImpl, {
    random,
    sleep: async (ms) => { sleeps.push(ms); },
    logger: { warn: (fields, message) => warnings.push({ fields, message }) },
  });
  return { wrapped, calls, sleeps, warnings };
}

describe("the Envoy connection-termination reply is recognised exactly", () => {
  test("GET: the 95-byte text on a 503", async () => {
    expect(ENVOY_CONNECTION_TERMINATION.length).toBe(95);
    expect(await isEnvoyConnectionTermination(envoyReset(), "GET")).toBe(true);
  });
  test("HEAD: no body, so its length and type stand in", async () => {
    expect(await isEnvoyConnectionTermination(envoyResetHead(), "HEAD")).toBe(true);
    expect(await isEnvoyConnectionTermination(new Response(null, { status: 503, headers: { "content-type": "text/plain", "content-length": "19" } }), "HEAD")).toBe(false);
    expect(await isEnvoyConnectionTermination(new Response(null, { status: 503, headers: { "content-type": "application/json", "content-length": "95" } }), "HEAD")).toBe(false);
  });
  test("other 503s and other statuses are not it", async () => {
    const postgrest = new Response(JSON.stringify({ code: "PGRST000", message: "Database client error. Retrying the connection." }), { status: 503, headers: { "content-type": "application/json" } });
    expect(await isEnvoyConnectionTermination(postgrest, "GET")).toBe(false);
    const otherReset = new Response("upstream connect error or disconnect/reset before headers. reset reason: connection failure", { status: 503, headers: { "content-type": "text/plain" } });
    expect(await isEnvoyConnectionTermination(otherReset, "GET")).toBe(false);
    expect(await isEnvoyConnectionTermination(new Response(ENVOY_CONNECTION_TERMINATION, { status: 502 }), "GET")).toBe(false);
    expect(await isEnvoyConnectionTermination(ok(), "GET")).toBe(false);
  });
});

describe("only idempotent reads qualify", () => {
  test("GET and HEAD, and POST to a read-only RPC", () => {
    expect(isIdempotentRead(`${REST}/platform_heartbeats?select=*`)).toBe(true);
    expect(isIdempotentRead(`${REST}/system_settings`, { method: "HEAD" })).toBe(true);
    expect(isIdempotentRead(`${REST}/rpc/control_plane_postgres_stats`, { method: "POST" })).toBe(true);
  });
  test("writes and other RPCs never", () => {
    expect(isIdempotentRead(`${REST}/platform_heartbeats`, { method: "POST" })).toBe(false);
    expect(isIdempotentRead(`${REST}/rpc/some_other_function`, { method: "POST" })).toBe(false);
    expect(isIdempotentRead(`${REST}/platform_heartbeats?id=eq.1`, { method: "PATCH" })).toBe(false);
    expect(isIdempotentRead(`${REST}/platform_heartbeats?id=eq.1`, { method: "DELETE" })).toBe(false);
    expect(isIdempotentRead(`${REST}/platform_heartbeats`, { method: "PUT" })).toBe(false);
  });
});

describe("retryObserverReads", () => {
  test("outside an observer read it is the plain fetch: no retry", async () => {
    const h = harness([envoyReset, ok]);
    const res = await h.wrapped(`${REST}/platform_heartbeats`);
    expect(res.status).toBe(503);
    expect(h.calls).toHaveLength(1);
    expect(inObserverRead()).toBe(false);
  });

  test("inside: a reset is retried ONCE after a small jitter, and the retry's reply is returned", async () => {
    const h = harness([envoyReset, ok]);
    const res = await runObserverRead(() => h.wrapped(`${REST}/platform_heartbeats?select=*`, { method: "GET" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: 1 }]);
    expect(h.calls).toHaveLength(2);
    expect(h.calls[0].input).toBe(h.calls[1].input);
    expect(h.sleeps).toHaveLength(1);
    expect(h.sleeps[0]).toBeGreaterThanOrEqual(RETRY_JITTER_MS.min);
    expect(h.sleeps[0]).toBeLessThanOrEqual(RETRY_JITTER_MS.max);
    expect(h.warnings).toHaveLength(1);
    expect(h.warnings[0].fields).toMatchObject({ context: "observerReadRetry", method: "GET", path: "/rest/v1/platform_heartbeats" });
    expect(JSON.stringify(h.warnings[0].fields)).not.toContain("select=");
  });

  test("jitter stays within 50–250 ms at both ends of the random range", async () => {
    for (const [random, expected] of [[() => 0, RETRY_JITTER_MS.min], [() => 0.999999, RETRY_JITTER_MS.max]]) {
      const h = harness([envoyReset, ok], { random });
      await runObserverRead(() => h.wrapped(`${REST}/platform_heartbeats`));
      expect(h.sleeps).toEqual([expected]);
    }
  });

  test("a second reset is not retried again: the caller sees it", async () => {
    const h = harness([envoyReset, envoyReset, ok]);
    const res = await runObserverRead(() => h.wrapped(`${REST}/platform_probe_observations`));
    expect(res.status).toBe(503);
    expect(await res.text()).toBe(ENVOY_CONNECTION_TERMINATION);
    expect(h.calls).toHaveLength(2);
  });

  test("HEAD (count reads) retries on the bodiless reset", async () => {
    const h = harness([envoyResetHead, () => new Response(null, { status: 200, headers: { "content-range": "*/0" } })]);
    const res = await runObserverRead(() => h.wrapped(`${REST}/system_settings`, { method: "HEAD" }));
    expect(res.status).toBe(200);
    expect(h.calls).toHaveLength(2);
  });

  test("the read-only stats RPC retries; a write never does", async () => {
    const rpc = harness([envoyReset, ok({ max_connections: 100 })]);
    const res = await runObserverRead(() => rpc.wrapped(`${REST}/rpc/control_plane_postgres_stats`, { method: "POST", body: "{}" }));
    expect(res.status).toBe(200);
    expect(rpc.calls).toHaveLength(2);

    const write = harness([envoyReset, ok]);
    const out = await runObserverRead(() => write.wrapped(`${REST}/platform_observations`, { method: "POST", body: "[]" }));
    expect(out.status).toBe(503);
    expect(write.calls).toHaveLength(1);
    expect(write.sleeps).toHaveLength(0);
  });

  test("any other 503 passes through untouched, body still readable", async () => {
    const pg = new Response(JSON.stringify({ code: "PGRST000" }), { status: 503, headers: { "content-type": "application/json" } });
    const h = harness([pg, ok]);
    const res = await runObserverRead(() => h.wrapped(`${REST}/platform_heartbeats`));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: "PGRST000" });
    expect(h.calls).toHaveLength(1);
  });
});

describe("runCollector runs every collector read inside the retry scope", () => {
  const target = { systemId: "worker.platform_heartbeat", sourceId: "heartbeat.platform", mechanism: "heartbeat" };
  function collectorOver(h) {
    return {
      collectorId: "test.heartbeat",
      targets: [target],
      async collect({ now }) {
        const res = await h.wrapped(`${REST}/platform_heartbeats?select=*`);
        if (!res.ok) throw Object.assign(new Error(await res.text()), { code: "heartbeat_read_failed" });
        return [{ systemId: target.systemId, sourceId: target.sourceId, observedAt: now }];
      },
    };
  }

  test("one reset: the collector succeeds (the sweep stays 41/41)", async () => {
    const h = harness([envoyReset, ok]);
    const result = await runCollector(collectorOver(h), { timeoutMs: 2_000 });
    expect(result).toMatchObject({ ok: true, failedTargets: 0, error: null });
    expect(h.calls).toHaveLength(2);
  });

  test("a reset that persists still fails the collector, as before", async () => {
    const h = harness([envoyReset, envoyReset]);
    const result = await runCollector(collectorOver(h), { timeoutMs: 2_000 });
    expect(result).toMatchObject({ ok: false, failedTargets: 1, error: { code: "heartbeat_read_failed", message: ENVOY_CONNECTION_TERMINATION } });
    expect(h.calls).toHaveLength(2);
  });
});

describe("the shared database client carries the retry (shared/db.js)", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  test("a supabase-js read retries inside an observer read, and only there", async () => {
    const replies = [];
    const seen = [];
    vi.stubGlobal("fetch", vi.fn(async (input, init = {}) => {
      seen.push(String(init.method || "GET"));
      const next = replies.shift();
      return next();
    }));
    vi.resetModules();
    const { supabase } = await import("../shared/db.js");
    const retry = await import("../shared/observerReadRetry.js");

    replies.push(envoyReset, () => ok([{ id: 7 }]));
    // supabase-js builders are lazy: the fetch runs when the builder is awaited, so the await belongs inside the
    // scope, as it is in every collector (each `collect` is an async function awaiting its reads).
    const inside = await retry.runObserverRead(async () => {
      const result = await supabase.from("platform_heartbeats").select("id").limit(1);
      return result;
    });
    expect(inside.error).toBeNull();
    expect(inside.data).toEqual([{ id: 7 }]);
    expect(seen).toEqual(["GET", "GET"]);

    seen.length = 0;
    replies.push(envoyReset, () => ok([{ id: 8 }]));
    const outside = await supabase.from("platform_heartbeats").select("id").limit(1);
    expect(outside.data).toBeNull();
    expect(String(outside.error?.message)).toContain("connection termination");
    expect(seen).toEqual(["GET"]);
    replies.length = 0;
  });
});
