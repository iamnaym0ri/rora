// Intelligence Core — normalized usage.
//
// The old seam kept three fields: input, output, cache-read. That is not merely
// incomplete, it makes a correct cost IMPOSSIBLE, for two measured reasons:
//
//   · `cache_creation_input_tokens` — cache WRITES — was discarded entirely,
//     and cache writes bill at a premium over ordinary input.
//   · `service_tier` was discarded, and the tier SELECTS THE RATE CARD.
//
// So arithmetic over what the seam returned could not be right, whatever prices
// you supplied. Two further traps this model encodes:
//
//   · Anthropic splits cache writes by TTL (`ephemeral_5m` / `ephemeral_1h`)
//     and the two bill at DIFFERENT rates. One cache-write dimension would be
//     wrong, so there are two.
//   · Reasoning tokens are a SUBSET of output tokens, not an addition to them
//     ("Always <= output_tokens" in the SDK's own type docs). Adding them to
//     output would double-count. `REASONING` is therefore recorded for
//     visibility and excluded from the additive cost fold unless a provider
//     prices it separately.

// DIMENSIONS ARE DISJOINT. `input` means ORDINARY, UNCACHED input — it does not
// include cache reads or cache writes. Every dimension can therefore be
// multiplied by its rate and summed, with no term counted twice.
//
// This is Anthropic's native shape: input_tokens, cache_read_input_tokens and
// cache_creation_input_tokens are separate counters. It is NOT OpenAI's, where
// input_tokens_details.cached_tokens is a SUBSET of input_tokens — so the
// OpenAI adapter subtracts before reporting. Normalising at the adapter, rather
// than special-casing at valuation, is what lets the pricing code stay
// provider-neutral and lets `input` mean one thing in the ledger.
export const USAGE_DIMENSION = Object.freeze({
  INPUT: "input",
  CACHED_INPUT: "cachedInput",
  CACHE_WRITE_5M: "cacheWrite5m",
  CACHE_WRITE_1H: "cacheWrite1h",
  OUTPUT: "output",
  REASONING: "reasoning",
});

// Dimensions that ADD to cost. `reasoning` is deliberately absent: it is
// already inside `output`, and billing it twice would overstate every
// reasoning-model call in the ledger.
export const ADDITIVE_DIMENSIONS = Object.freeze([
  USAGE_DIMENSION.INPUT,
  USAGE_DIMENSION.CACHED_INPUT,
  USAGE_DIMENSION.CACHE_WRITE_5M,
  USAGE_DIMENSION.CACHE_WRITE_1H,
  USAGE_DIMENSION.OUTPUT,
]);

export const USAGE_COMPLETENESS = Object.freeze({
  COMPLETE: "complete",       // every dimension the model bills was reported
  PARTIAL: "partial",         // a response arrived but some dimension was absent
  UNAVAILABLE: "unavailable", // no usage at all
});

export function emptyUsage(completeness = USAGE_COMPLETENESS.UNAVAILABLE) {
  return Object.freeze({
    input: null, cachedInput: null, cacheWrite5m: null, cacheWrite1h: null,
    output: null, reasoning: null, serviceTier: null, completeness,
  });
}

export function normalizeUsage(fields = {}) {
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const usage = {
    input: num(fields.input),
    cachedInput: num(fields.cachedInput),
    cacheWrite5m: num(fields.cacheWrite5m),
    cacheWrite1h: num(fields.cacheWrite1h),
    output: num(fields.output),
    reasoning: num(fields.reasoning),
    serviceTier: typeof fields.serviceTier === "string" ? fields.serviceTier : null,
    completeness: USAGE_COMPLETENESS.UNAVAILABLE,
  };
  // Input and output are the two every provider reports. If either is missing
  // the record cannot be priced with confidence, and saying "partial" is how a
  // gap stays visible instead of becoming a confidently wrong number.
  if (usage.input === null && usage.output === null) {
    usage.completeness = USAGE_COMPLETENESS.UNAVAILABLE;
  } else if (usage.input === null || usage.output === null) {
    usage.completeness = USAGE_COMPLETENESS.PARTIAL;
  } else {
    usage.completeness = USAGE_COMPLETENESS.COMPLETE;
  }
  return Object.freeze(usage);
}
