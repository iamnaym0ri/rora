// RORA CONTROL PLANE — Phase 2, Core N. THE INTELLIGENCE ROUTING CONTRACT.
//
// §19: provider-independent, model-name-free, configuration-driven, and
// incapable of executing anything.
//
// ─── THE RULE THAT DECIDES WHETHER TO CALL A MODEL AT ALL ───────────────────
//
// §19.1, in the order it must be applied:
//
//     deterministic answer   →  compute it
//     an event exists        →  use the event
//     state needs sampling   →  poll
//     otherwise              →  intelligence
//
// `shouldEscalate` below encodes this as a gate rather than a guideline, and it
// REFUSES for the six cases the brief names by hand — `SELECT 1`, docker health
// state, CPU threshold, disk free, heartbeat age, HTTP status. Those are not
// hard questions; they are questions with answers, and paying a model to
// restate one is both slower and less reliable than the arithmetic.
//
// ─── WHY LOGICAL TIERS AND NOT MODEL NAMES ──────────────────────────────────
//
// Rora already learned this once. `verseArch/translation/core/modelProvider.mjs`
// carries a comment about a model rejecting `output_config.effort` with a 400 —
// a capability difference that only became visible in production. Code that
// names a model inherits every such quirk; code that names a TIER inherits
// none, and an operator retunes by environment rather than by deploy.
//
// Three tiers, and the escalation between them is driven by the SEVERITY of
// what is being interpreted, not by how interesting it looks.
//
// ─── AND THE HARD LIMIT ─────────────────────────────────────────────────────
//
// §19.3: "Do not let arbitrary model prose directly execute operations."
//
// `parseIntelligenceOutput` returns a validated structure in which the only
// action-shaped field is `recommendedOperationId`, and that field is validated
// against the operation registry and then wrapped in a RECOMMENDATION — an
// object with no execution path. There is no field in the returned shape that
// the engine reads, and `assertNoExecutableDirective` refuses output carrying
// anything that looks like one (an intent token, a step-up proof, a raw SQL
// string). A model may say what it thinks should happen. It has no way to say
// "do it".

import { hasOperation } from "./operationRegistry.js";

/** Logical tiers. Never a model name, anywhere in the control plane. */
import { resolveRoute } from "../intelligenceArch/index.mjs";

export const INTELLIGENCE_TIER = Object.freeze({
  /** Cheap, fast, high-volume. Summaries and routine classification. */
  FAST: "fast",
  /** Deliberate. Correlation across systems, hypothesis forming. */
  REASONING: "reasoning",
  /** The most capable configured tier. Outage, security or data-integrity uncertainty. */
  CRITICAL: "critical",
});

/**
 * Environment names, one per tier.
 *
 * Absent by default. An unconfigured tier is `unavailable` with a reason, never
 * a silent fall back to a different tier: if an operator configured only the
 * fast tier, a critical incident must report that critical interpretation is
 * unavailable rather than quietly analysing an outage on the cheap model.
 */
export const TIER_ENV_VAR = Object.freeze({
  [INTELLIGENCE_TIER.FAST]: "RORA_INTELLIGENCE_MODEL_FAST",
  [INTELLIGENCE_TIER.REASONING]: "RORA_INTELLIGENCE_MODEL_REASONING",
  [INTELLIGENCE_TIER.CRITICAL]: "RORA_INTELLIGENCE_MODEL_CRITICAL",
});

// PROVIDER SELECTION LEFT THIS MODULE.
//
// It used to live here as PROVIDER_ENV_VAR + DEFAULT_PROVIDER = "anthropic",
// and that was the second routing authority the Intelligence Core work found:
// a module titled "the intelligence routing contract" naming a vendor, beside a
// separate translation seam naming a different one, with no way to reconcile
// them. There is now exactly one authority, and it is intelligenceArch.
//
// What stays here is the Observer's DOMAIN contract — the tiers, the analysis
// schema, the parser, the escalation gates, the non-execution guarantee. Those
// are judgements about infrastructure severity and safety, and they belong next
// to the code that makes them. Which vendor answers is not one of them.

/** Questions that must never reach a model. §19.1 names each of these. */
export const DETERMINISTIC_QUESTIONS = Object.freeze(new Set([
  "database_reachable",
  "container_health_state",
  "cpu_threshold_exceeded",
  "disk_free_bytes",
  "heartbeat_age_seconds",
  "http_status_code",
  "probe_outcome",
  "row_count",
]));

export class IntelligenceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "IntelligenceError";
    this.code = code;
    this.status = 400;
  }
}

/**
 * Resolve a logical tier onto a configured provider and model.
 *
 * Returns an availability-shaped answer rather than throwing, so a caller can
 * degrade to "no interpretation available" instead of failing the whole
 * observation cycle because nobody set an environment variable.
 */
export function resolveIntelligenceTier(tier, { env = process.env } = {}) {
  if (!Object.values(INTELLIGENCE_TIER).includes(tier)) {
    throw new IntelligenceError("intelligence_tier_unknown", `Unknown intelligence tier: ${tier}`);
  }
  // The tier is CONFIGURED when an operator has declared it should run at all.
  // That is still an Observer-domain decision — an unconfigured critical tier
  // must report that critical interpretation is unavailable rather than quietly
  // analysing an outage on the cheap model — so the gate stays here.
  //
  // The provider and the exact model are NOT decided here. They are resolved by
  // intelligenceArch from the routing policy, per call role, at invocation
  // time. The route is reported so callers can log what was chosen, and it is
  // read through the Core rather than from a vendor name in this file.
  const model = (env?.[TIER_ENV_VAR[tier]] || "").trim();
  const route = describeRouteForTier(tier, env);
  if (!model) {
    return Object.freeze({
      tier,
      provider: route.provider,
      model: null,
      configured: false,
      reason: `${TIER_ENV_VAR[tier]} is not set on this deployment.`,
    });
  }
  // `model` is retained for reporting continuity only. The model actually used
  // is whatever the routing policy resolves, and every ledger row records it.
  return Object.freeze({ tier, provider: route.provider, model, configured: true, reason: null });
}

/**
 * The provider currently routed to this tier, asked of the one authority.
 *
 * A statically imported call, not a lazy one wrapped in a swallow: a silent
 * fallback to "unknown provider" would reintroduce exactly the kind of quiet
 * degradation this programme has been removing. There is no import cycle —
 * routingPolicy depends on the contract and registries, never on this module.
 */
function describeRouteForTier(tier, env) {
  return resolveRoute({ workload: "observability", callRole: tier, env });
}

export function intelligenceConfiguration({ env = process.env } = {}) {
  return Object.values(INTELLIGENCE_TIER).map((tier) => resolveIntelligenceTier(tier, { env }));
}

/** Severity bands that drive escalation. Deliberately coarse. */
export const ANALYSIS_SEVERITY = Object.freeze({
  ORDINARY: "ordinary",
  NOTEWORTHY: "noteworthy",
  ANOMALOUS: "anomalous",
  CRITICAL: "critical",
});

/**
 * §19.1 and §19.2 as one gate.
 *
 * Answers TWO questions: should intelligence be involved at all, and if so at
 * which tier. The first refusal is the important one — an ordinary state gets
 * no model, and a deterministic question gets no model no matter how severe the
 * situation is. "Is Postgres up?" during an outage is still `SELECT 1`.
 */
export function shouldEscalate({ severity, question = null, deterministicAnswerAvailable = false }) {
  if (question && DETERMINISTIC_QUESTIONS.has(question)) {
    return { escalate: false, tier: null, reason: "question_is_deterministic" };
  }
  if (deterministicAnswerAvailable) {
    return { escalate: false, tier: null, reason: "deterministic_answer_available" };
  }
  switch (severity) {
    case ANALYSIS_SEVERITY.ORDINARY:
      return { escalate: false, tier: null, reason: "ordinary_state_needs_no_interpretation" };
    case ANALYSIS_SEVERITY.NOTEWORTHY:
      return { escalate: true, tier: INTELLIGENCE_TIER.FAST, reason: "routine_interpretation" };
    case ANALYSIS_SEVERITY.ANOMALOUS:
      return { escalate: true, tier: INTELLIGENCE_TIER.REASONING, reason: "meaningful_anomaly" };
    case ANALYSIS_SEVERITY.CRITICAL:
      return { escalate: true, tier: INTELLIGENCE_TIER.CRITICAL, reason: "outage_security_or_integrity_uncertainty" };
    default:
      // Unknown severity escalates NOWHERE. Deny over accidental spend.
      return { escalate: false, tier: null, reason: "unknown_severity" };
  }
}

/**
 * The JSON Schema an intelligence call must return.
 *
 * PROVIDER-NEUTRAL as of the Intelligence Core migration. All ten properties are
 * `required`, and the six that carry optional MEANING express it as a null type
 * union instead of by absence.
 *
 * Why: OpenAI strict Structured Outputs requires every property to be listed in
 * `required`, so a schema with four of ten was not portable. Making them
 * required-and-nullable is the documented way to keep optional semantics.
 *
 * Why this is SAFE rather than a weakening: `parseIntelligenceOutput` below
 * already null-coalesces every one of the six — classification defaults to
 * "unclassified", the two arrays to [], the three strings to null, and
 * escalationRequested to false. Explicit null therefore behaves identically to
 * absent, and the parser needed no change. The two fields that legitimately
 * refuse null, `summary` and `severity`, were already required.
 *
 * LIVE PROVEN on both providers, 2026-09-04, one real call each. That proof was
 * not optional: this repository has three recorded incidents where an assumed
 * structured-output subset was wrong in production, and one of them made EVERY
 * intelligence call this architecture ever issued fail while the contract tests
 * stayed green.
 */
const NULLABLE_ANALYSIS_FIELDS = Object.freeze([
  "correlatedSystems", "evidenceRefs", "hypothesis",
  "recommendedInspection", "recommendedOperationId", "escalationRequested",
]);

export const ANALYSIS_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["summary", "classification", "severity", "confidence",
             "correlatedSystems", "evidenceRefs", "hypothesis",
             "recommendedInspection", "recommendedOperationId", "escalationRequested"],
  properties: {
    summary: { type: "string" },
    classification: { type: "string" },
    severity: { type: "string", enum: Object.values(ANALYSIS_SEVERITY) },
    confidence: { type: "number" },
    correlatedSystems: { type: ["array", "null"], items: { type: "string" } },
    evidenceRefs: { type: ["array", "null"], items: { type: "string" } },
    hypothesis: { type: ["string", "null"] },
    recommendedInspection: { type: ["string", "null"] },
    recommendedOperationId: { type: ["string", "null"] },
    escalationRequested: { type: ["boolean", "null"] },
  },
});

export { NULLABLE_ANALYSIS_FIELDS };

// ─── CLOSURE PHASE: WHY THE BOUNDS LEFT THIS SCHEMA ─────────────────────────
//
// Phase 3 wrote `minimum`, `maximum`, `maxLength` and `maxItems` into the
// schema above. The Anthropic structured-output endpoint refuses all four:
//
//     400 For 'number' type, properties maximum, minimum are not supported
//     400 For 'array' type, property 'maxItems' is not supported
//
// Which means EVERY intelligence call this architecture has ever made returned
// `model_provider_unavailable`. Phase 3's contract tests are pure and never
// called a provider, so nothing caught it — the closure phase's §18
// verification made one real call per tier and all three failed identically.
// That is the whole value of making a real call.
//
// Nothing is weakened by removing them, because they were never the
// enforcement. `parseIntelligenceOutput` below clamps confidence to [0, 1],
// slices every string to its limit and truncates every array — on the way IN,
// against whatever actually arrives. A bound the model is politely ASKED to
// respect was decoration; the parser's bound is the contract. The decoration
// happened to be fatal.
//
// The ENUM on `severity` is deliberately kept: an enum IS supported, and it is
// the one constraint whose violation the parser rejects outright rather than
// clamping.

/** Field names that would turn prose into an instruction. Refused outright. */
const FORBIDDEN_OUTPUT_FIELDS = Object.freeze([
  "intentToken", "intent_token", "stepUpToken", "step_up_token",
  "execute", "sql", "query", "command", "shell", "authorization", "credentials",
]);

/**
 * §19.3, enforced.
 *
 * Two checks, and the second is the subtle one. Refusing a field called
 * `intentToken` is easy. The real risk is a `recommendedOperationId` naming
 * something that is not a registered operation — because whatever consumes it
 * would then be holding a string the registry cannot resolve, and the tempting
 * repair is to make the consumer accept arbitrary strings.
 */
export function assertNoExecutableDirective(output) {
  for (const field of FORBIDDEN_OUTPUT_FIELDS) {
    if (output && Object.prototype.hasOwnProperty.call(output, field)) {
      throw new IntelligenceError("intelligence_output_executable",
        `Model output carried a forbidden field: ${field}`);
    }
  }
  if (output?.recommendedOperationId && !hasOperation(output.recommendedOperationId)) {
    throw new IntelligenceError("intelligence_operation_unknown",
      `Model named an operation that is not registered: ${output.recommendedOperationId}`);
  }
  return true;
}

/**
 * Validate and normalize a model's structured output.
 *
 * `confidence` is clamped rather than rejected, because a model returning 1.2
 * is a model that is confident, not a model that has broken the contract —
 * whereas a missing `summary` means the call did not do its job and must not be
 * silently patched with an empty string.
 */
export function parseIntelligenceOutput(raw, { tier }) {
  if (!raw || typeof raw !== "object") {
    throw new IntelligenceError("intelligence_output_malformed", "Intelligence output must be an object.");
  }
  assertNoExecutableDirective(raw);

  if (typeof raw.summary !== "string" || !raw.summary.trim()) {
    throw new IntelligenceError("intelligence_output_incomplete", "Intelligence output requires a summary.");
  }
  if (!Object.values(ANALYSIS_SEVERITY).includes(raw.severity)) {
    throw new IntelligenceError("intelligence_output_incomplete", "Intelligence output requires a known severity.");
  }

  const confidence = Number.isFinite(Number(raw.confidence))
    ? Math.min(1, Math.max(0, Number(raw.confidence)))
    : 0;

  return Object.freeze({
    tier,
    summary: String(raw.summary).slice(0, 2000),
    classification: String(raw.classification || "unclassified").slice(0, 120),
    severity: raw.severity,
    confidence,
    correlatedSystems: Array.isArray(raw.correlatedSystems) ? raw.correlatedSystems.slice(0, 32).map(String) : [],
    evidenceRefs: Array.isArray(raw.evidenceRefs) ? raw.evidenceRefs.slice(0, 64).map(String) : [],
    hypothesis: raw.hypothesis ? String(raw.hypothesis).slice(0, 2000) : null,
    recommendedInspection: raw.recommendedInspection ? String(raw.recommendedInspection).slice(0, 500) : null,
    recommendedOperationId: raw.recommendedOperationId || null,
    escalationRequested: Boolean(raw.escalationRequested),
    // Stated in the object itself, so a consumer reading this structure cannot
    // be in any doubt about what it is holding.
    executable: false,
  });
}

/**
 * The provider seam Phase 3 calls.
 *
 * Phase 2 ships NO implementation on purpose — §40 forbids building the
 * collectors, and a router with no collectors has nothing to route. What it
 * ships is the SIGNATURE, so Phase 3 writes an adapter rather than a design.
 *
 * Provider dispatch is NOT described here. It belongs to intelligenceArch,
 * which owns the normalized invocation contract, the provider adapters and the
 * routing policy. This module describes what the Observer needs answered and
 * the guarantees its output must satisfy; it does not describe how a vendor is
 * reached, and no longer points at the translation seam as a template.
 */
export function describeIntelligenceContract({ env = process.env } = {}) {
  return {
    tiers: Object.values(INTELLIGENCE_TIER),
    configuration: intelligenceConfiguration({ env }),
    // Provider selection is not described here any more, because it is not
    // decided here. One authority owns it, and this names that authority rather
    // than an environment variable that no longer selects anything.
    routingAuthority: "intelligenceArch",
    routingContract: "GET /control-plane/intelligence/routing",
    // These still GATE whether a tier runs at all — an Observer-domain
    // judgement — but they no longer choose the model.
    tierEnablementEnvVars: { ...TIER_ENV_VAR },
    schema: ANALYSIS_SCHEMA,
    escalationRule: {
      [ANALYSIS_SEVERITY.ORDINARY]: "no intelligence",
      [ANALYSIS_SEVERITY.NOTEWORTHY]: INTELLIGENCE_TIER.FAST,
      [ANALYSIS_SEVERITY.ANOMALOUS]: INTELLIGENCE_TIER.REASONING,
      [ANALYSIS_SEVERITY.CRITICAL]: INTELLIGENCE_TIER.CRITICAL,
    },
    deterministicQuestions: [...DETERMINISTIC_QUESTIONS],
    forbiddenOutputFields: [...FORBIDDEN_OUTPUT_FIELDS],
    canExecuteOperations: false,
    suggestedAdapter: "verseArch/translation/core/modelProvider.mjs — generateStructured({ systemPrompt, userPrompt, schema, model })",
    // Was: "contract only — no intelligence call is made anywhere in this
    // phase". That stopped being true when the Phase 3 adapter shipped, and it
    // stayed on the Admin contract surface for two phases afterwards.
    routingAuthority: "intelligenceArch",
    status: "active — provider and model are resolved per workload/call role by intelligenceArch; this module owns the Observer domain contract only",
  };
}
