// Intelligence Core — capability vocabulary and preflight.
//
// This replaces three pieces of hardcoded inference that each cost a live
// incident in this repository:
//
//   1. `modelSupportsEffort` was `!/haiku/i.test(model)`. A substring test
//      standing in for a capability fact. It is right today by luck of naming.
//   2. Aesthetic naming's need for VISION was implicit — nothing declared it,
//      so nothing could refuse a route that could not see.
//   3. Structured-output SCHEMA SUBSETS were undeclared. Anthropic rejects
//      `minimum`, `maximum` and `maxItems`; that fact lived in a comment after
//      it had already caused every intelligence call ever made to fail, and in
//      a second comment after it broke aesthetic naming's `tags` bounds.
//
// `assertSchemaSupported` exists so the third one is caught before spend rather
// than after a phase. It is crude — a walk over the schema looking for banned
// keywords — and crude is what works here: the repo's own isolation suite makes
// the same argument for grepping core files for recipe identifiers.

export const CAPABILITY = Object.freeze({
  STRUCTURED_OUTPUT: "structuredOutput",
  STRICT_SCHEMA: "strictSchema",
  VISION: "vision",
  STORAGE_CONTROL: "storageControl",
});

export function unknownCapabilities() {
  // An UNREGISTERED model is not refused. Observer tier models come from
  // environment variables whose values this repository has never seen, and
  // refusing them would turn "we have no data" into an outage. It is recorded
  // as unknown so health can say so, and so the registry gap is visible rather
  // than silently assumed-good.
  return Object.freeze({
    known: false,
    structuredOutput: true, strictSchema: true, vision: false,
    reasoningEfforts: null,        // null = unknown, so nothing is stripped or refused
    maxOutputTokens: null,
    usageDimensions: null,
    serviceTiers: null,
    storageControl: false,
    unsupportedSchemaKeywords: Object.freeze([]),
  });
}

export function capabilitiesFor(modelEntry) {
  if (!modelEntry) return unknownCapabilities();
  return modelEntry.capabilities;
}

/**
 * Does this model support the requested reasoning intent?
 *
 * `null` reasoningEfforts means UNKNOWN, and unknown is permissive: the old
 * seam sent effort to every non-Haiku model and that is the behaviour Phase 2
 * must preserve exactly. A registered model with an explicit empty list is a
 * PROVEN refusal (Haiku), and there the intent is dropped exactly as before.
 */
export function supportsReasoning(capabilities, reasoning) {
  if (!capabilities || capabilities.reasoningEfforts === null) return true;
  return capabilities.reasoningEfforts.includes(reasoning);
}

/** Capability preflight. Returns null when satisfied, or a reason string. */
export function preflight(capabilities, { requiredCapabilities = [], maxOutputTokens = null } = {}) {
  const caps = capabilities || unknownCapabilities();
  for (const required of requiredCapabilities) {
    // Only a KNOWN-false capability refuses. An unknown model is not asserted
    // to lack vision; it is asserted to be unmeasured.
    if (caps.known && caps[required] === false) {
      return `the routed model does not support ${required}`;
    }
  }
  if (caps.known && Number.isInteger(caps.maxOutputTokens)
      && Number.isInteger(maxOutputTokens) && maxOutputTokens > caps.maxOutputTokens) {
    return `requested ${maxOutputTokens} output tokens, model ceiling is ${caps.maxOutputTokens}`;
  }
  return null;
}

/**
 * Walk a JSON Schema for keywords a provider is known to reject.
 *
 * The two incidents this prevents are both recorded in the repository:
 * `controlPlaneArch/intelligence.js` documents 400s on `minimum`/`maximum`/
 * `maxItems`, and `aestheticNaming` documents the same for `maxItems` on tags.
 */
export function assertSchemaSupported(capabilities, schema) {
  const banned = capabilities?.unsupportedSchemaKeywords;
  if (!Array.isArray(banned) || banned.length === 0) return null;
  const found = new Set();
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    for (const [key, value] of Object.entries(node)) {
      if (banned.includes(key)) found.add(key);
      walk(value);
    }
  };
  walk(schema);
  return found.size ? [...found] : null;
}
