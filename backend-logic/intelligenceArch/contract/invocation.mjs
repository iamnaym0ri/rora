// Intelligence Core — the normalized invocation.
//
// Deliberately NOT the old signature. `generateStructured` grew eight
// positional concerns including `callKind` (a model-selection key wearing a
// role's name) and `userContent` (an escape hatch that leaked Anthropic wire
// objects into a naming service). This is the smallest shape the three current
// workloads actually need.
//
// `reasoning` is an INTENT, not a provider parameter. The old seam sent
// `effort` unless the model name matched /haiku/i, in which case it silently
// dropped it — so aesthetic naming has been asking for "low" effort and sending
// nothing at all. Under the registry an unsupported level is either mapped or
// REFUSED before spend. Silently discarding a caller's instruction is the one
// behaviour this contract will not reproduce.

import { isValidWorkloadRole } from "./workloads.mjs";
import { normalizeContent, requiredCapabilitiesFor } from "./content.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "./errors.mjs";

export const REASONING = Object.freeze({
  LOW: "low",
  // Release 2.2.19g: medium and xhigh are real levels on the current Claude models (Opus 5.5 defaults to
  // medium), and the per-step choice in Verse assembly uses them. A model that does not support a level has
  // it dropped by capability preflight, exactly as before.
  MEDIUM: "medium",
  HIGH: "high",
  XHIGH: "xhigh",
  MAX: "max",
});

/**
 * Instructions are a string, or (release 2.2.19g) an ordered list of `{ text, cache? }` parts so a provider that
 * caches prompts can cache a long frozen prefix: `cache` is "1h" or "5m". A provider without prompt caching reads
 * the parts as one string joined by blank lines, which is exactly the text the model is given either way.
 */
export function instructionsText(instructions) {
  if (typeof instructions === "string") return instructions;
  return Array.isArray(instructions) ? instructions.map((part) => String(part?.text ?? "")).join("\n\n") : "";
}

function validInstructions(instructions) {
  if (typeof instructions === "string") return instructions.trim().length > 0;
  return Array.isArray(instructions) && instructions.length > 0
    && instructions.every((part) => typeof part?.text === "string" && part.text.trim().length > 0
      && (part.cache === undefined || part.cache === null || part.cache === "1h" || part.cache === "5m"));
}

export function normalizeInvocation(input = {}) {
  const {
    workload, callRole, instructions, content, schema,
    reasoning = REASONING.HIGH, maxOutputTokens,
    run = null, timeoutMs = null, signal = null,
    privacy = null, routeOverride = null,
  } = input;

  if (!isValidWorkloadRole(workload, callRole)) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
      `Unknown intelligence route: ${String(workload)}.${String(callRole)}`,
    );
  }
  if (!validInstructions(instructions)) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, "An invocation requires instructions.",
    );
  }
  if (!schema || typeof schema !== "object") {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, "An invocation requires a schema.",
    );
  }
  const parts = normalizeContent(content);
  if (parts.length === 0) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, "An invocation requires content.",
    );
  }
  if (!Object.values(REASONING).includes(reasoning)) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, `Unknown reasoning intent: ${String(reasoning)}`,
    );
  }
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens <= 0) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, "An invocation requires a positive maxOutputTokens.",
    );
  }

  return Object.freeze({
    workload, callRole, instructions, content: parts, schema,
    reasoning, maxOutputTokens,
    requiredCapabilities: requiredCapabilitiesFor(parts),
    run: run ? Object.freeze({ ...run }) : null,
    timeoutMs, signal,
    // `store: false` is the default rather than an opt-in. The OpenAI Responses
    // API stores by default, and a default that leaks is a default that will
    // leak on the one call nobody reviewed.
    privacy: Object.freeze({ store: false, ...(privacy || {}) }),
    routeOverride: routeOverride ? Object.freeze({ ...routeOverride }) : null,
  });
}
