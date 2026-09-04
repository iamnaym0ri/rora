import {
  ANALYSIS_SCHEMA,
  parseIntelligenceOutput,
  resolveIntelligenceTier,
} from "../controlPlaneArch/intelligence.js";
import {
  invoke, WORKLOAD, textPart, isWorkloadProviderConfigured,
} from "../intelligenceArch/index.mjs";

// Tier semantics stay HERE. What leaves is the vendor choice.
//
// The Observer owns how much deliberation an anomaly deserves — that is a
// domain judgement about infrastructure severity, and it belongs next to the
// escalation gates that make it. What it no longer owns is WHICH PROVIDER
// answers: the tier is handed to the Intelligence Core as a call role, and the
// routing policy resolves it. The old literal `provider !== "anthropic"`
// refusal is gone, because refusing a vendor was never the Observer's decision
// to make.
// The budget has to cover the THINKING AND the answer, because reasoning
// tokens are drawn from `maxOutputTokens` — they are a subset of output, not a
// separate allowance. The first numbers here raised effort low -> high -> max
// while the budget grew only 1.5k -> 3k -> 5k, and effort multiplies reasoning
// far faster than 3.3x. Measured in production:
//
//   fast      out   414/1500   reasoning     0   completed
//   reasoning out  2354/3000   reasoning 1415   completed
//   reasoning out  3000/3000   reasoning 2382   TRUNCATED
//   critical  out  5000/5000   reasoning 3050   TRUNCATED
//   critical  out  5000/5000   reasoning 4373   TRUNCATED   (87% of the budget)
//
// Both critical calls ever made were truncated, and they cost $0.198 — 49% of
// all Observer spend — for output the parser then discarded as `incomplete`.
// The model was not wrong for the tier; the tier could not afford to finish a
// sentence. A completed analysis writes roughly 900-1,700 tokens of answer, so
// each budget now leaves that much clear above the observed reasoning draw.
const TIER_CALL = Object.freeze({
  fast: { reasoning: "low", maxTokens: 1_500 },
  reasoning: { reasoning: "high", maxTokens: 6_000 },
  critical: { reasoning: "max", maxTokens: 12_000 },
});

export async function analyzeInfrastructure({ tier, context, providerCall = invoke, env = process.env }) {
  const resolved = resolveIntelligenceTier(tier, { env });
  if (!resolved.configured) {
    return { status: "unavailable", tier, provider: resolved.provider, model: null, result: null, failureReason: resolved.reason, wallMs: 0, usage: null, providerCalled: false };
  }
  // No tier substitution, still. An unconfigured route is unavailable rather
  // than quietly answered by a cheaper tier — that truth contract is unchanged.
  if (!isWorkloadProviderConfigured(WORKLOAD.OBSERVABILITY, { env })) {
    return { status: "unavailable", tier, provider: resolved.provider, model: null, result: null,
             failureReason: "intelligence_provider_unconfigured", wallMs: 0, usage: null, providerCalled: false };
  }
  const startedAt = Date.now();
  try {
    const response = await providerCall({
      workload: WORKLOAD.OBSERVABILITY,
      callRole: tier,
      instructions: [
        "You are Rora's read-only infrastructure analyst.",
        "Use only the supplied evidence. Distinguish measured fact, deterministic derivation, and hypothesis.",
        "Never emit commands, SQL, credentials, intent tokens, step-up proofs, or instructions that can execute.",
        "A recommendedOperationId may name only an operation already present in the supplied control-plane registry.",
      ].join(" "),
      content: [textPart(context.json)],
      schema: ANALYSIS_SCHEMA,
      reasoning: TIER_CALL[tier].reasoning,
      maxOutputTokens: TIER_CALL[tier].maxTokens,
    });
    return {
      status: "completed",
      tier,
      provider: response.provider || resolved.provider,
      model: response.model || resolved.model,
      result: parseIntelligenceOutput(response.parsed, { tier }),
      failureReason: null,
      wallMs: response.wallMs ?? Date.now() - startedAt,
      usage: response.usage || null,
      providerCalled: true,
    };
  } catch (error) {
    return {
      // A provider's own refusal is now distinguishable from Rora's
      // non-execution guard. Both are refusals; only one is about safety
      // policy, and collapsing them lost that every time it happened.
      status: (error?.code === "intelligence_output_executable" || error?.code === "refused")
        ? "refused" : "failed",
      tier,
      provider: resolved.provider,
      model: resolved.model,
      result: null,
      failureReason: error?.code || "intelligence_provider_failed",
      wallMs: Date.now() - startedAt,
      // Usage is no longer lost on failure: the Core ledgers every physical
      // attempt at the invocation boundary, so a billed call that then failed
      // to parse is recorded even though this shape reports null.
      usage: error?.result?.usage || null,
      providerCalled: true,
    };
  }
}
