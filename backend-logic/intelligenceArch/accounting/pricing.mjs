// Intelligence Core — valuation.
//
// Three different truths, deliberately kept apart:
//
//   usage truth      what the provider reported. Immutable.
//   pricing truth    what a rate was, in a versioned catalogue.
//   valuation truth  what a call was worth under one pricing revision.
//
// A call is valued by INSERTING a valuation, never by updating the call. That
// is what lets a call priced `unknown_model` today be priced correctly next
// month without rewriting what it actually used — and the database enforces it,
// because intelligence_calls has no UPDATE grant.
//
// The load-bearing rule: unknown cost is never zero. A `possibly_processed`
// timeout may already have been billed; writing 0 there is how a real charge
// disappears from a spend report.

import { ADDITIVE_DIMENSIONS } from "../contract/usage.mjs";
import { BILLING_STATE, mustNotValueAsZero } from "../contract/result.mjs";

export const PRICING_STATUS = Object.freeze({
  PRICED: "priced",
  UNKNOWN_MODEL: "unknown_model",
  USAGE_INCOMPLETE: "usage_incomplete",
  UNBILLED: "unbilled",
  INDETERMINATE: "indeterminate",
  UNPRICED_PENDING: "unpriced_pending",
});

const USAGE_FIELD_BY_DIMENSION = Object.freeze({
  input: "input",
  cachedInput: "cachedInput",
  cacheWrite5m: "cacheWrite5m",
  cacheWrite1h: "cacheWrite1h",
  output: "output",
});

/**
 * Value one attempt.
 *
 * @returns {{ pricingStatus, currency, rateSnapshot, amount, pricingRevisionId }}
 */
export function valueAttempt({ attempt, revision = null, rates = [] }) {
  const base = { pricingRevisionId: revision?.id ?? null, currency: revision?.currency ?? null,
                 rateSnapshot: {}, amount: null };

  // Provably nothing was generated. This is the ONLY state that may be zero,
  // and it is zero because we know, not because we lack information.
  if (attempt.billingState === BILLING_STATE.KNOWN_UNBILLED) {
    return { ...base, pricingStatus: PRICING_STATUS.UNBILLED, amount: 0, currency: revision?.currency ?? null };
  }
  // Submitted and never answered, or answered without usage. Real money may
  // have moved and the amount is unknowable from here.
  if (mustNotValueAsZero(attempt.billingState)) {
    return { ...base, pricingStatus: PRICING_STATUS.INDETERMINATE };
  }
  if (!revision) {
    return { ...base, pricingStatus: PRICING_STATUS.UNPRICED_PENDING };
  }
  if (!rates.length) {
    return { ...base, pricingStatus: PRICING_STATUS.UNKNOWN_MODEL };
  }
  if (attempt.usage?.completeness !== "complete") {
    return { ...base, pricingStatus: PRICING_STATUS.USAGE_INCOMPLETE };
  }

  // The tier selects the rate card; a tier-specific rate wins over the generic.
  const tier = attempt.usage.serviceTier ?? null;
  const pick = (dimension) =>
    rates.find((r) => r.dimension === dimension && r.service_tier === tier)
    ?? rates.find((r) => r.dimension === dimension && r.service_tier === null)
    ?? null;

  let amount = 0;
  const snapshot = {};
  for (const dimension of ADDITIVE_DIMENSIONS) {
    const field = USAGE_FIELD_BY_DIMENSION[dimension];
    const tokens = attempt.usage[field];
    if (tokens === null || tokens === undefined) continue;
    const rate = pick(dimension);
    if (!rate) {
      // A billed dimension with no rate makes the total a lower bound, not a
      // total. Saying "incomplete" beats quietly under-reporting.
      return { ...base, pricingStatus: PRICING_STATUS.USAGE_INCOMPLETE };
    }
    const unit = Number(rate.unit_rate);
    snapshot[dimension] = { tokens, unitRate: unit, serviceTier: rate.service_tier ?? null };
    amount += tokens * unit;
  }
  // NOTE: reasoning tokens are NOT folded in. They are a documented subset of
  // output tokens; adding them would bill the same tokens twice.

  return {
    pricingRevisionId: revision.id,
    pricingStatus: PRICING_STATUS.PRICED,
    currency: revision.currency,
    rateSnapshot: snapshot,
    // A priced attempt whose arithmetic lands on exactly zero would violate the
    // "only unbilled may be zero" CHECK, so it is reported as incomplete rather
    // than smuggled past the constraint.
    amount: amount > 0 ? Number(amount.toFixed(10)) : null,
    ...(amount > 0 ? {} : { pricingStatus: PRICING_STATUS.USAGE_INCOMPLETE }),
  };
}
