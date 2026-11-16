// Release 2.2.19g (owner brief B1, B2): the Anthropic adapter's request and accounting for Verse assembly on
// Claude Opus 5.5 / Sonnet 5.5. A fake fetch stands in for the API, so every byte the SDK would send is visible
// and nothing is spent.
import { describe, expect, test } from "vitest";
import adapter, { buildRequest, declinedAttempts, toAnthropicSystem, SERVER_SIDE_FALLBACK_BETA }
  from "../intelligenceArch/adapters/anthropicAdapter.mjs";
import { executeInvocation } from "../intelligenceArch/execute.mjs";
import { normalizeInvocation, instructionsText } from "../intelligenceArch/contract/invocation.mjs";
import { textPart } from "../intelligenceArch/contract/content.mjs";

const SCHEMA = { type: "object", additionalProperties: false, required: ["a"], properties: { a: { type: "string" } } };
const PARTS = [{ text: "CATALOGUE", cache: "1h" }, { text: "STEP" }];

function okMessage({ model = "claude-opus-5-5", usage = {}, content = [{ type: "text", text: "{\"a\":\"b\"}" }] } = {}) {
  return { id: "msg_1", type: "message", role: "assistant", model, stop_reason: "end_turn", content,
    usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...usage } };
}
function fakeFetch(responses, seen) {
  let i = 0;
  return async (url, init) => {
    seen.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers || {})), body: JSON.parse(String(init?.body || "{}")) });
    const [status, body] = responses[Math.min(i, responses.length - 1)];
    i += 1;
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "request-id": `req_${i}` } });
  };
}
const invocation = (overrides = {}) => normalizeInvocation({
  workload: "translation", callRole: "recipe", instructions: PARTS, content: [textPart("hello")], schema: SCHEMA,
  reasoning: "high", maxOutputTokens: 8000, ...overrides,
});

describe("release 2.2.19g: the Anthropic adapter on Claude Opus 5.5", () => {
  test("instructions as parts become system blocks; only the frozen prefix carries a 1-hour cache breakpoint", () => {
    expect(toAnthropicSystem(PARTS)).toEqual([
      { type: "text", text: "CATALOGUE", cache_control: { type: "ephemeral", ttl: "1h" } },
      { type: "text", text: "STEP" },
    ]);
    expect(toAnthropicSystem("plain")).toBe("plain");
    expect(instructionsText(PARTS)).toBe("CATALOGUE\n\nSTEP");
  });

  test("Opus 5.5 and Sonnet 5.5 opt into server-side refusal fallback; older models are sent exactly as before", () => {
    for (const model of ["claude-opus-5-5", "claude-sonnet-5-5"]) {
      const body = buildRequest({ model, instructions: PARTS, content: [textPart("x")], schema: SCHEMA, reasoning: "medium", maxOutputTokens: 100 });
      expect(body.betas).toEqual([SERVER_SIDE_FALLBACK_BETA]);
      expect(body.fallbacks).toBe("default");
      expect(body.output_config).toEqual({ effort: "medium", format: { type: "json_schema", schema: SCHEMA } });
      expect(body).not.toHaveProperty("thinking");
      expect(body).not.toHaveProperty("temperature");
    }
    const older = buildRequest({ model: "claude-opus-5", instructions: "s", content: [textPart("x")], schema: SCHEMA, reasoning: "high", maxOutputTokens: 100 });
    expect(older).not.toHaveProperty("betas");
    expect(older).not.toHaveProperty("fallbacks");
    expect(older.system).toBe("s");
  });

  test("the request reaches the beta endpoint with the fallback header; the key is trimmed", async () => {
    const seen = [];
    const result = await adapter.invoke({ invocation: invocation(), model: "claude-opus-5-5",
      env: { ANTHROPIC_API_KEY: "  sk-ant-api03-test\n" }, fetchImpl: fakeFetch([[200, okMessage()]], seen) });
    expect(result.parsed).toEqual({ a: "b" });
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toMatch(/\/v1\/messages(\?beta=true)?$/);
    expect(seen[0].headers["anthropic-beta"]).toContain(SERVER_SIDE_FALLBACK_BETA);
    expect(seen[0].headers["x-api-key"]).toBe("sk-ant-api03-test");
    expect(seen[0].body.fallbacks).toBe("default");
    expect(seen[0].body).not.toHaveProperty("betas");
    expect(seen[0].body.system[0].cache_control).toEqual({ type: "ephemeral", ttl: "1h" });
  });

  test("a 400 while the fallback beta is on is retried once without it (a 400 costs nothing)", async () => {
    const seen = [];
    const result = await adapter.invoke({ invocation: invocation(), model: "claude-opus-5-5",
      env: { ANTHROPIC_API_KEY: "k" },
      fetchImpl: fakeFetch([[400, { type: "error", error: { type: "invalid_request_error", message: "beta not enabled" } }], [200, okMessage()]], seen) });
    expect(result.parsed).toEqual({ a: "b" });
    expect(seen).toHaveLength(2);
    expect(seen[1].body).not.toHaveProperty("fallbacks");
    expect(seen[1].headers["anthropic-beta"] || "").not.toContain(SERVER_SIDE_FALLBACK_BETA);
  });

  test("a declined attempt is billed only when it produced output or its category is billed", () => {
    const served = okMessage({
      model: "claude-opus-4-8",
      usage: { input_tokens: 20, output_tokens: 7, iterations: [
        { type: "message", model: "claude-opus-5-5", input_tokens: 20, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
        { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 20, output_tokens: 7, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
      ] },
      content: [{ type: "fallback", from: { model: "claude-opus-5-5" }, to: { model: "claude-opus-4-8" }, trigger: { type: "refusal", category: "general_harms" } },
        { type: "text", text: "{\"a\":\"b\"}" }],
    });
    expect(declinedAttempts(served)).toEqual([expect.objectContaining({ model: "claude-opus-5-5", category: "general_harms", billingState: "known_unbilled" })]);
    const billed = { ...served, content: served.content.map((b) => (b.type === "fallback" ? { ...b, trigger: { type: "refusal", category: "reasoning_extraction" } } : b)) };
    expect(declinedAttempts(billed)[0].billingState).toBe("known_usage");
    expect(declinedAttempts(okMessage())).toEqual([]);
  });

  test("the executor records the declined attempt and the serving model as separate ledger rows", async () => {
    const original = globalThis.fetch;
    const served = okMessage({
      model: "claude-opus-4-8",
      usage: { input_tokens: 20, output_tokens: 7, iterations: [
        { type: "message", model: "claude-opus-5-5", input_tokens: 20, output_tokens: 3, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
        { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 20, output_tokens: 7, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
      ] },
      content: [{ type: "fallback", from: { model: "claude-opus-5-5" }, to: { model: "claude-opus-4-8" }, trigger: { type: "refusal", category: "cyber" } },
        { type: "text", text: "{\"a\":\"b\"}" }],
    });
    globalThis.fetch = async () => new Response(JSON.stringify(served), { status: 200, headers: { "content-type": "application/json" } });
    try {
      const { result, attempts } = await executeInvocation({ adapter, invocation: invocation(), model: "claude-opus-5-5",
        workload: "translation", callRole: "recipe", env: { ANTHROPIC_API_KEY: "k" } });
      expect(result.model).toBe("claude-opus-4-8");
      expect(attempts.map((a) => [a.model, a.outcome, a.billingState])).toEqual([
        ["claude-opus-5-5", "refused", "known_usage"],
        ["claude-opus-4-8", "ok", "known_usage"],
      ]);
      expect(attempts[0].usage.output).toBe(3);
      expect(attempts[1].usage.output).toBe(7);
    } finally {
      globalThis.fetch = original;
    }
  });

  test("medium and xhigh are accepted effort levels", () => {
    expect(invocation({ reasoning: "medium" }).reasoning).toBe("medium");
    expect(invocation({ reasoning: "xhigh" }).reasoning).toBe("xhigh");
    expect(() => invocation({ reasoning: "extreme" })).toThrow();
    expect(() => invocation({ instructions: [{ text: "x", cache: "2h" }] })).toThrow();
    expect(() => invocation({ instructions: [] })).toThrow();
  });
});
