// Release 2.2.19g (owner, 16 Nov 2026): "switch verse creation to claude api intead of chatgot".
// Verse setup (the `translation` workload) goes to Anthropic only, on Claude Opus 5.5 through an activated routing
// revision, and the request it sends is one Claude Opus 5.5 accepts.
import { describe, expect, it } from "vitest";

import { assertLegalProviderBoundary } from "../intelligenceArch/contract/legalInputBoundary.mjs";
import { resolveRoute } from "../intelligenceArch/policy/routingPolicy.mjs";
import { capabilitiesForModel, isRegisteredModel } from "../intelligenceArch/registry/models.mjs";
import { buildRequest } from "../intelligenceArch/adapters/anthropicAdapter.mjs";

const revision = { revision_seq: 9, rules: [
  { workload: "translation", call_role: null, provider_id: "anthropic", model_policy_key: "deep", enabled: true },
] };

describe("Verse setup runs on the Claude API", () => {
  it("only Anthropic may receive setup text; OpenAI is refused before any request", () => {
    expect(() => assertLegalProviderBoundary("translation", "anthropic")).not.toThrow();
    expect(() => assertLegalProviderBoundary("translation", "openai")).toThrow(/notice/);
  });

  it("an activated Anthropic revision runs all four setup calls on Claude Opus 5.5", () => {
    const env = { ANTHROPIC_API_KEY: "k", TRANSLATION_MODEL_FRAMING: "claude-sonnet-5", TRANSLATION_MODEL: "claude-opus-5" };
    for (const callRole of ["recipe", "structure", "overrides", "framing"]) {
      const route = resolveRoute({ workload: "translation", callRole, revision, env });
      expect(route.provider).toBe("anthropic");
      expect(route.model).toBe("claude-opus-5-5");
      expect(route.source).toBe("policy");
    }
  });

  it("2.2.19g routing revision 3: understanding and design on Claude Opus 5.5, fine-tuning and writing on Sonnet 5.5", () => {
    const seq3 = { revision_seq: 3, rules: [
      { workload: "translation", call_role: "recipe", provider_id: "anthropic", model_policy_key: "deep", enabled: true },
      { workload: "translation", call_role: "structure", provider_id: "anthropic", model_policy_key: "deep", enabled: true },
      { workload: "translation", call_role: "overrides", provider_id: "anthropic", model_policy_key: "balanced", enabled: true },
      { workload: "translation", call_role: "framing", provider_id: "anthropic", model_policy_key: "balanced", enabled: true },
    ] };
    const env = { ANTHROPIC_API_KEY: "k" };
    const model = (callRole) => resolveRoute({ workload: "translation", callRole, revision: seq3, env }).model;
    expect([model("recipe"), model("structure"), model("overrides"), model("framing")])
      .toEqual(["claude-opus-5-5", "claude-opus-5-5", "claude-sonnet-5-5", "claude-sonnet-5-5"]);
    expect(isRegisteredModel("anthropic", "claude-sonnet-5-5")).toBe(true);
    // Neither is a Covered Model (Fable or Mythos), whose retention would make About AI setup's 30-day sentence wrong.
    for (const id of ["claude-opus-5-5", "claude-sonnet-5-5"]) expect(id).not.toMatch(/fable|mythos/i);
  });

  it("Claude Opus 5.5 is registered with the effort levels the setup calls send", () => {
    expect(isRegisteredModel("anthropic", "claude-opus-5-5")).toBe(true);
    const caps = capabilitiesForModel("anthropic", "claude-opus-5-5");
    expect(caps.structuredOutput).toBe(true);
    for (const effort of ["low", "high", "max"]) expect(caps.reasoningEfforts).toContain(effort);
  });

  it("the request is one Claude Opus 5.5 accepts: effort and a JSON schema, never disabled thinking or sampling knobs", () => {
    const request = buildRequest({
      model: "claude-opus-5-5", instructions: "Plan a Verse.",
      content: [{ kind: "text", text: "A quiet archive of hiking postcards." }],
      schema: { type: "object", properties: { kind: { type: "string" } }, required: ["kind"], additionalProperties: false },
      reasoning: "high", maxOutputTokens: 16000,
    });
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.effort).toBe("high");
    expect(request.output_config.format.type).toBe("json_schema");
    for (const key of ["thinking", "temperature", "top_p", "top_k", "tool_choice"]) expect(request).not.toHaveProperty(key);
  });
});
