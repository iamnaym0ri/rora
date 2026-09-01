import {
  ANALYSIS_SCHEMA,
  parseIntelligenceOutput,
  resolveIntelligenceTier,
} from "../controlPlaneArch/intelligence.js";
import { generateStructured } from "../verseArch/translation/core/modelProvider.mjs";

const TIER_CALL = Object.freeze({
  fast: { effort: "low", maxTokens: 1_500 },
  reasoning: { effort: "high", maxTokens: 3_000 },
  critical: { effort: "max", maxTokens: 5_000 },
});

export async function analyzeInfrastructure({ tier, context, providerCall = generateStructured, env = process.env }) {
  const resolved = resolveIntelligenceTier(tier, { env });
  if (!resolved.configured) {
    return { status: "unavailable", tier, provider: resolved.provider, model: null, result: null, failureReason: resolved.reason, wallMs: 0, usage: null, providerCalled: false };
  }
  if (resolved.provider !== "anthropic") {
    return { status: "unavailable", tier, provider: resolved.provider, model: resolved.model, result: null, failureReason: `Provider ${resolved.provider} is configured but the existing modelProvider seam does not implement it. No tier substitution was attempted.`, wallMs: 0, usage: null, providerCalled: false };
  }
  const startedAt = Date.now();
  try {
    const response = await providerCall({
      systemPrompt: [
        "You are Rora's read-only infrastructure analyst.",
        "Use only the supplied evidence. Distinguish measured fact, deterministic derivation, and hypothesis.",
        "Never emit commands, SQL, credentials, intent tokens, step-up proofs, or instructions that can execute.",
        "A recommendedOperationId may name only an operation already present in the supplied control-plane registry.",
      ].join(" "),
      userPrompt: context.json,
      schema: ANALYSIS_SCHEMA,
      model: resolved.model,
      effort: TIER_CALL[tier].effort,
      maxTokens: TIER_CALL[tier].maxTokens,
    });
    return {
      status: "completed",
      tier,
      provider: resolved.provider,
      model: response.model || resolved.model,
      result: parseIntelligenceOutput(response.parsed, { tier }),
      failureReason: null,
      wallMs: response.wallMs ?? Date.now() - startedAt,
      usage: response.usage || null,
      providerCalled: true,
    };
  } catch (error) {
    return {
      status: error?.code === "intelligence_output_executable" ? "refused" : "failed",
      tier,
      provider: resolved.provider,
      model: resolved.model,
      result: null,
      failureReason: error?.code || "intelligence_provider_failed",
      wallMs: Date.now() - startedAt,
      usage: null,
      providerCalled: true,
    };
  }
}
