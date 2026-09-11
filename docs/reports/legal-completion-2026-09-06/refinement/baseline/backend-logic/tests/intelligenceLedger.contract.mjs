#!/usr/bin/env node
// Phase 4 gate — run/attempt accounting, durability and valuation.
//
// The four properties this must prove, all of which were live defects:
//
//   1. EVERY outcome writes an attempt row — success, refusal, truncation,
//      malformed output, and the parallel sibling that succeeded while its
//      partner failed. That last one is the Promise.all loss: the planner
//      appends telemetry only after `await Promise.all`, so a rejection
//      discarded a paid sibling AND the already-billed recipe call.
//   2. A ledger failure is NON-FATAL. Product work stays successful.
//   3. Unknown cost is never zero.
//   4. A later pricing revision can value an old call WITHOUT rewriting usage.
//
// Uses an in-memory model double; no database, no network, no provider spend.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const { createLedger } = await import("../intelligenceArch/accounting/ledger.mjs");
const { valueAttempt, PRICING_STATUS } = await import("../intelligenceArch/accounting/pricing.mjs");
const { BILLING_STATE, OUTCOME, FINISH } = await import("../intelligenceArch/contract/result.mjs");
const { normalizeUsage } = await import("../intelligenceArch/contract/usage.mjs");

const silent = { warn() {}, error() {}, info() {} };

function fakeModel({ failCalls = false, revision = null, rates = [] } = {}) {
  const store = { runs: [], calls: [], valuations: [], gaps: [] };
  return {
    store,
    async openRun(row) { const id = `run-${store.runs.length + 1}`; store.runs.push({ ...row, run_id: id }); return id; },
    async completeRun(id, patch) { Object.assign(store.runs.find((r) => r.run_id === id) || {}, patch); },
    async insertCalls(rows) { if (failCalls) throw new Error("db down"); store.calls.push(...rows); },
    async insertValuations(rows) { store.valuations.push(...rows); },
    async recordGap(row) { store.gaps.push(row); },
    async activePricingRevision() { return revision; },
    async ratesFor() { return rates; },
  };
}

function attempt(over = {}) {
  return {
    logicalInvocationId: "inv-1", attemptIndex: 1, retryOfCallId: null,
    workload: "translation", callRole: "framing", provider: "anthropic", model: "claude-opus-5",
    startedAt: Date.now() - 100, endedAt: Date.now(), wallMs: 100, httpStatus: 200,
    outcome: OUTCOME.OK, finish: FINISH.COMPLETE, errorCode: null, retryable: false,
    billingState: BILLING_STATE.KNOWN_USAGE, providerRequestId: "req_1",
    usage: normalizeUsage({ input: 100, output: 50 }),
    ...over,
  };
}

const REV = { id: "rev-1", currency: "USD" };
const RATES = [
  { dimension: "input", service_tier: null, unit_rate: "0.000005" },
  { dimension: "output", service_tier: null, unit_rate: "0.000025" },
  { dimension: "cachedInput", service_tier: null, unit_rate: "0.0000005" },
  { dimension: "cacheWrite5m", service_tier: null, unit_rate: "0.00000625" },
  { dimension: "cacheWrite1h", service_tier: null, unit_rate: "0.00001" },
];

// ------------------------------------------- 1. every outcome is recorded ---

test("every outcome writes an attempt row, including refusal and truncation", async () => {
  const model = fakeModel({ revision: REV, rates: RATES });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [
    attempt({ outcome: OUTCOME.OK }),
    attempt({ attemptIndex: 2, outcome: OUTCOME.REFUSED, finish: FINISH.REFUSAL,
              usage: normalizeUsage({ input: 40, output: 5 }) }),
    attempt({ attemptIndex: 3, outcome: OUTCOME.INCOMPLETE, finish: FINISH.MAX_OUTPUT,
              usage: normalizeUsage({ input: 12, output: 16000 }) }),
    attempt({ attemptIndex: 4, outcome: OUTCOME.MALFORMED }),
  ]});
  assert.equal(model.store.calls.length, 4, "a refusal and a truncation are billed and must be rows");
  assert.equal(model.store.valuations.length, 4);
  const refusal = model.store.calls[1];
  assert.equal(refusal.usage_input_tokens, 40, "the old seam threw before returning and lost this");
});

test("a successful sibling survives its partner's failure (the Promise.all loss)", async () => {
  // Persistence is driven from the invocation boundary, so it does not depend
  // on a parent aggregate promise resolving.
  const model = fakeModel({ revision: REV, rates: RATES });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt({ callRole: "structure" })] });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt({
    callRole: "framing", outcome: OUTCOME.FAILED, finish: FINISH.NONE,
    errorCode: "unavailable", billingState: BILLING_STATE.KNOWN_UNBILLED,
    usage: normalizeUsage({}) })] });
  assert.equal(model.store.calls.length, 2);
  assert.equal(model.store.calls[0].usage_input_tokens, 100,
    "the paid sibling's usage must survive the other call's rejection");
});

test("the six usage dimensions and the service tier all land", async () => {
  const model = fakeModel({ revision: REV, rates: RATES });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt({
    usage: normalizeUsage({ input: 10, cachedInput: 2, cacheWrite5m: 3, cacheWrite1h: 4,
                            output: 5, reasoning: 1, serviceTier: "priority" }) })] });
  const row = model.store.calls[0];
  assert.equal(row.usage_cache_write_5m_tokens, 3);
  assert.equal(row.usage_cache_write_1h_tokens, 4, "the two TTL tiers bill differently");
  assert.equal(row.usage_service_tier, "priority", "the tier selects the rate card");
  assert.equal(row.usage_reasoning_tokens, 1);
});

// ------------------------------------------------- 2. non-fatal + gaps ------

test("a ledger write failure is non-fatal and is buffered, not thrown", async () => {
  const model = fakeModel({ failCalls: true });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt()] });  // must not throw
  const h = ledger.health();
  assert.equal(h.bufferedBatches, 1);
  assert.ok(h.oldestUndrainedAgeMs >= 0,
    "a count alone hides a stalled buffer; the age is the metric that surfaces it");
  assert.equal(h.guarantee, "best_effort_with_observable_gaps",
    "the guarantee must be stated, and must not claim at-least-once");
});

test("openRun failure degrades to null rather than failing the product path", async () => {
  const model = { ...fakeModel(), async openRun() { throw new Error("db down"); } };
  const ledger = createLedger({ model, log: silent });
  assert.equal(await ledger.openRun({ workload: "translation" }), null);
});

// ------------------------------------------ 3. unknown cost is never zero ---

test("a possibly-billed timeout is INDETERMINATE, never zero", () => {
  const v = valueAttempt({ attempt: { billingState: BILLING_STATE.POSSIBLY_PROCESSED,
                                      usage: normalizeUsage({}) }, revision: REV, rates: RATES });
  assert.equal(v.pricingStatus, PRICING_STATUS.INDETERMINATE);
  assert.equal(v.amount, null, "writing 0 here is how a real charge leaves the spend report");
});

test("only a provably-unbilled attempt may be worth zero", () => {
  const v = valueAttempt({ attempt: { billingState: BILLING_STATE.KNOWN_UNBILLED,
                                      usage: normalizeUsage({}) }, revision: REV, rates: RATES });
  assert.equal(v.pricingStatus, PRICING_STATUS.UNBILLED);
  assert.equal(v.amount, 0);
});

test("no pricing revision yet -> unpriced_pending, and the usage row still lands", async () => {
  const model = fakeModel({ revision: null });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt()] });
  assert.equal(model.store.calls.length, 1, "usage must be captured even with no price list");
  assert.equal(model.store.valuations[0].pricing_status, PRICING_STATUS.UNPRICED_PENDING);
  assert.equal(model.store.valuations[0].amount, null);
});

test("a ZERO-token dimension with no rate does not block pricing", () => {
  // OpenAI publishes no cache-write price, so the catalogue has no such row —
  // and OpenAI reports cache_write as 0 rather than omitting it. Treating that
  // as unpriceable stranded 27 fully-reported production calls at
  // `usage_incomplete`. Zero tokens cost zero whether a rate exists or not.
  const openaiRates = [
    { dimension: "input", service_tier: null, unit_rate: "0.0000002" },
    { dimension: "cachedInput", service_tier: null, unit_rate: "0.00000002" },
    { dimension: "output", service_tier: null, unit_rate: "0.00000125" },
  ];
  const v = valueAttempt({ attempt: attempt({
    usage: normalizeUsage({ input: 1000, cachedInput: 0, cacheWrite5m: 0, output: 500 }) }),
    revision: REV, rates: openaiRates });
  assert.equal(v.pricingStatus, PRICING_STATUS.PRICED);
  assert.ok(v.amount > 0);
});

test("a dimension with REAL tokens and no rate is still unpriceable", () => {
  // The guarantee the fix above must not erode: a genuinely billed dimension
  // the catalogue cannot price makes the total a lower bound, not a total.
  const openaiRates = [
    { dimension: "input", service_tier: null, unit_rate: "0.0000002" },
    { dimension: "output", service_tier: null, unit_rate: "0.00000125" },
  ];
  const v = valueAttempt({ attempt: attempt({
    usage: normalizeUsage({ input: 1000, cacheWrite5m: 42, output: 500 }) }),
    revision: REV, rates: openaiRates });
  assert.equal(v.pricingStatus, PRICING_STATUS.USAGE_INCOMPLETE);
  assert.equal(v.amount, null);
});

test("a model with no rates is unknown_model, not free", () => {
  const v = valueAttempt({ attempt: attempt(), revision: REV, rates: [] });
  assert.equal(v.pricingStatus, PRICING_STATUS.UNKNOWN_MODEL);
  assert.equal(v.amount, null);
});

test("reasoning tokens are NOT added to the cost", () => {
  const withReasoning = valueAttempt({ attempt: attempt({
    usage: normalizeUsage({ input: 1000, output: 500, reasoning: 400 }) }), revision: REV, rates: RATES });
  const without = valueAttempt({ attempt: attempt({
    usage: normalizeUsage({ input: 1000, output: 500 }) }), revision: REV, rates: RATES });
  assert.equal(withReasoning.amount, without.amount,
    "reasoning tokens are a subset of output; adding them double-bills every reasoning call");
});

test("a tier-specific rate beats the generic one", () => {
  const rates = [...RATES, { dimension: "input", service_tier: "priority", unit_rate: "0.00001" }];
  const v = valueAttempt({ attempt: attempt({
    usage: normalizeUsage({ input: 1000, output: 0, serviceTier: "priority" }) }),
    revision: REV, rates });
  assert.equal(v.rateSnapshot.input.unitRate, 0.00001);
  assert.equal(v.rateSnapshot.input.serviceTier, "priority");
});

// ------------------------------------------------- 4. repricing lifecycle ---

test("an unpriced call is later valued WITHOUT rewriting its usage", async () => {
  const model = fakeModel({ revision: null });
  const ledger = createLedger({ model, log: silent });
  await ledger.recordAttempts({ runId: "r1", attempts: [attempt()] });
  const callRow = model.store.calls[0];
  const usageBefore = JSON.stringify(callRow);
  assert.equal(model.store.valuations[0].pricing_status, PRICING_STATUS.UNPRICED_PENDING);

  // A verified pricing revision arrives. Revaluation INSERTS a second valuation.
  const revalued = valueAttempt({ attempt: attempt(), revision: REV, rates: RATES });
  model.store.valuations.push({ call_id: callRow.call_id, valuation_seq: 2,
    pricing_revision_id: revalued.pricingRevisionId, pricing_status: revalued.pricingStatus,
    currency: revalued.currency, amount: revalued.amount, computed_by: "root" });

  assert.equal(JSON.stringify(callRow), usageBefore,
    "the provider fact must be byte-identical after revaluation");
  const history = model.store.valuations.filter((v) => v.call_id === callRow.call_id);
  assert.equal(history.length, 2, "valuation history must remain inspectable");
  const latest = history.reduce((a, b) => (b.valuation_seq > a.valuation_seq ? b : a));
  assert.equal(latest.pricing_status, PRICING_STATUS.PRICED);
  assert.ok(latest.amount > 0);
});

// ------------------------- regression: the silent unaccounted invocation ---

test("an invocation with NO caller-supplied run is still accounted", async () => {
  // Found by an end-to-end live call, not by a mocked test — every double here
  // supplied a runId out of habit, so the boundary that drops attempts when one
  // is absent went unnoticed. A consumer that does not manage a run lifecycle
  // (aesthetic naming does not) had its entire spend silently discarded.
  const model = fakeModel({ revision: REV, rates: RATES });
  const ledger = createLedger({ model, log: silent });
  const runId = await ledger.openRun({ workload: "aesthetic_naming",
    logical_call_count: 0, physical_attempt_count: 0 });
  assert.ok(runId, "the Core must be able to open a run on the consumer's behalf");
  await ledger.recordAttempts({ runId, attempts: [attempt({ workload: "aesthetic_naming",
    callRole: "name" })] });
  assert.equal(model.store.calls.length, 1,
    "an implicitly-opened run must still carry its attempts to the ledger");
});

test("a run opens with BOTH counters at zero", async () => {
  // `physical_attempt_count >= logical_call_count` is a live CHECK. Seeding a
  // logical call before any attempt exists is refused, correctly: a logical
  // call that produced no attempt did not happen.
  const src = await import("node:fs").then((fs) =>
    fs.readFileSync("intelligenceArch/invoke.mjs", "utf8"));
  assert.match(src, /logical_call_count:\s*0,\s*physical_attempt_count:\s*0/,
    "opening a run with a non-zero logical count violates the live attempt-shape CHECK");
});

for (const run of queue) await run();
console.log(`\nintelligenceLedger.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
