#!/usr/bin/env node
// §11 required pricing proofs, against the ACTIVE catalogue's exact rates.
//
// Rates below are the ones seeded from the operator's authoritative pricing
// handoff. They are asserted arithmetically rather than trusted: a valuation
// engine that is only checked against its own output proves nothing.
//
// No network, no database, no provider spend.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const { valueAttempt, PRICING_STATUS } = await import("../intelligenceArch/accounting/pricing.mjs");
const { BILLING_STATE } = await import("../intelligenceArch/contract/result.mjs");
const { normalizeUsage } = await import("../intelligenceArch/contract/usage.mjs");
const { normalizeOpenAIUsage } = await import("../intelligenceArch/adapters/openaiAdapter.mjs");

const REV = { id: "rev-1", currency: "USD" };
const R = (dims) => Object.entries(dims).map(([dimension, unit_rate]) =>
  ({ dimension, service_tier: null, unit_rate }));

const OPUS = R({ input:"0.0000050000", cachedInput:"0.0000005000", cacheWrite5m:"0.0000062500",
                 cacheWrite1h:"0.0000100000", output:"0.0000250000" });
const SONNET = R({ input:"0.0000020000", cachedInput:"0.0000002000", cacheWrite5m:"0.0000025000",
                   cacheWrite1h:"0.0000040000", output:"0.0000100000" });
const HAIKU = R({ input:"0.0000010000", cachedInput:"0.0000001000", cacheWrite5m:"0.0000012500",
                  cacheWrite1h:"0.0000020000", output:"0.0000050000" });
const NANO = R({ input:"0.0000002000", cachedInput:"0.0000000200", output:"0.0000012500" });
const MINI = R({ input:"0.0000007500", cachedInput:"0.0000000750", output:"0.0000045000" });
const GPT55 = R({ input:"0.0000050000", cachedInput:"0.0000005000", output:"0.0000300000" });

function price(rates, usage, billingState = BILLING_STATE.KNOWN_USAGE) {
  return valueAttempt({ attempt: { billingState, usage: normalizeUsage(usage) }, revision: REV, rates });
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} !== ${b}`);

// ---------------------------------------------------- Anthropic, all dims ---

test("Opus 5 ordinary input and output", () => {
  const v = price(OPUS, { input: 1_000_000, output: 1_000_000 });
  assert.equal(v.pricingStatus, PRICING_STATUS.PRICED);
  near(v.amount, 5.00 + 25.00);
});

test("Opus 5 cached read, 5m write and 1h write are each priced distinctly", () => {
  near(price(OPUS, { input: 0, cachedInput: 1_000_000, output: 0 }).amount, 0.50);
  near(price(OPUS, { input: 0, cacheWrite5m: 1_000_000, output: 0 }).amount, 6.25);
  near(price(OPUS, { input: 0, cacheWrite1h: 1_000_000, output: 0 }).amount, 10.00);
  // The two TTL tiers must NOT share a rate — that was the reason for two columns.
  assert.notEqual(price(OPUS, { input:0, cacheWrite5m:1_000_000, output:0 }).amount,
                  price(OPUS, { input:0, cacheWrite1h:1_000_000, output:0 }).amount);
});

test("Sonnet 5 all five dimensions", () => {
  const v = price(SONNET, { input: 1_000_000, cachedInput: 1_000_000, cacheWrite5m: 1_000_000,
                            cacheWrite1h: 1_000_000, output: 1_000_000 });
  near(v.amount, 2.00 + 0.20 + 2.50 + 4.00 + 10.00);
});

test("Haiku 4.5 all five dimensions", () => {
  const v = price(HAIKU, { input: 1_000_000, cachedInput: 1_000_000, cacheWrite5m: 1_000_000,
                           cacheWrite1h: 1_000_000, output: 1_000_000 });
  near(v.amount, 1.00 + 0.10 + 1.25 + 2.00 + 5.00);
});

test("the published cache multipliers hold: 5m=1.25x, 1h=2.0x, read=0.1x of input", () => {
  for (const rates of [OPUS, SONNET, HAIKU]) {
    const inp = Number(rates.find(r=>r.dimension==="input").unit_rate);
    near(Number(rates.find(r=>r.dimension==="cacheWrite5m").unit_rate), inp * 1.25);
    near(Number(rates.find(r=>r.dimension==="cacheWrite1h").unit_rate), inp * 2.00);
    near(Number(rates.find(r=>r.dimension==="cachedInput").unit_rate), inp * 0.10);
  }
});

// ------------------------------------------------------- OpenAI, all three --

test("GPT-5.4 Nano / Mini / 5.5 input, cached and output", () => {
  near(price(NANO,  { input:1_000_000, cachedInput:1_000_000, output:1_000_000 }).amount, 0.20 + 0.02 + 1.25);
  near(price(MINI,  { input:1_000_000, cachedInput:1_000_000, output:1_000_000 }).amount, 0.75 + 0.075 + 4.50);
  near(price(GPT55, { input:1_000_000, cachedInput:1_000_000, output:1_000_000 }).amount, 5.00 + 0.50 + 30.00);
});

test("OpenAI cached input is NOT double-counted", () => {
  // The provider reports cached as a SUBSET of input. The adapter subtracts it,
  // so input + cachedInput reconciles to the provider's own total exactly once.
  const u = normalizeOpenAIUsage({ input_tokens: 1_000_000, output_tokens: 0,
    input_tokens_details: { cached_tokens: 400_000 } });
  assert.equal(u.input, 600_000);
  assert.equal(u.cachedInput, 400_000);
  const v = price(GPT55, u);
  // 600k ordinary at $5/M + 400k cached at $0.50/M — NOT 1M at full rate plus cached again.
  near(v.amount, 3.00 + 0.20);
  const naive = 1_000_000 * 0.000005 + 400_000 * 0.0000005;
  assert.ok(v.amount < naive, "double-counting would have charged more");
});

test("OpenAI reasoning tokens are NOT added on top of output", () => {
  const withR = price(GPT55, { input: 1000, output: 500, reasoning: 400 });
  const without = price(GPT55, { input: 1000, output: 500 });
  near(withR.amount, without.amount);
});

test("OpenAI cache-write N/A is not coerced to zero cost — and not blocked either", () => {
  // The catalogue has no OpenAI cache-write row, and OpenAI reports 0 rather
  // than omitting it. Zero tokens cost zero; the call must still price.
  const v = price(NANO, { input: 1000, cachedInput: 0, cacheWrite5m: 0, output: 500 });
  assert.equal(v.pricingStatus, PRICING_STATUS.PRICED);
  // But a REAL cache-write with no rate must not be silently ignored.
  const unpriceable = price(NANO, { input: 1000, cacheWrite5m: 42, output: 500 });
  assert.equal(unpriceable.pricingStatus, PRICING_STATUS.USAGE_INCOMPLETE);
  assert.equal(unpriceable.amount, null);
});

// --------------------------------------------------- honest-failure states --

test("an unknown service tier stays unpriced rather than falling back to standard", () => {
  // The catalogue holds standard/default rates only. A priority or batch call
  // must not be valued at the standard rate.
  const v = price(OPUS, { input: 1000, output: 500, serviceTier: "priority" });
  assert.equal(v.pricingStatus, PRICING_STATUS.USAGE_INCOMPLETE);
  assert.equal(v.amount, null);
});

test("an unknown model stays unpriced, never free", () => {
  const v = price([], { input: 1000, output: 500 });
  assert.equal(v.pricingStatus, PRICING_STATUS.UNKNOWN_MODEL);
  assert.equal(v.amount, null);
});

test("indeterminate billing stays unpriced; known_unbilled may be exactly zero", () => {
  const ind = price(OPUS, { input: 1000, output: 500 }, BILLING_STATE.POSSIBLY_PROCESSED);
  assert.equal(ind.pricingStatus, PRICING_STATUS.INDETERMINATE);
  assert.equal(ind.amount, null);
  const unb = price(OPUS, {}, BILLING_STATE.KNOWN_UNBILLED);
  assert.equal(unb.pricingStatus, PRICING_STATUS.UNBILLED);
  assert.equal(unb.amount, 0);
});

test("a real production shape values correctly end to end", () => {
  // The Observer fast call recorded live: haiku, 2180 in / 398 out.
  const v = price(HAIKU, { input: 2180, cachedInput: 0, cacheWrite5m: 0, cacheWrite1h: 0, output: 398 });
  near(v.amount, 2180 * 0.000001 + 398 * 0.000005);
  assert.equal(v.currency, "USD");
  assert.equal(v.rateSnapshot.input.unitRate, 0.000001);
});

for (const run of queue) await run();
console.log(`\nintelligencePricing.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
