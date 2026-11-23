#!/usr/bin/env node
// Phase 3 gate — retry and timeout ownership.
//
// Certifies the one deliberate behaviour change in this programme so far:
// retry moves from the SDK to the Core, and the Core refuses to repeat an
// attempt it cannot prove was unbilled.
//
// The defect being closed: `new Anthropic({ apiKey })` inherited maxRetries: 2
// and retried connection timeouts. A request that reached the provider, was
// generated, and was billed — but whose response Rora never read — was silently
// sent again. Twice. Nothing recorded any of it.
//
// No network (fetch is replaced), no database, no provider spend.

import assert from "node:assert/strict";

process.env.ANTHROPIC_API_KEY = "sk-ant-test-key-not-real";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const adapter = (await import("../intelligenceArch/adapters/anthropicAdapter.mjs")).default;
const { executeInvocation } = await import("../intelligenceArch/execute.mjs");
const { normalizeInvocation } = await import("../intelligenceArch/contract/invocation.mjs");
const { textPart } = await import("../intelligenceArch/contract/content.mjs");
const { WORKLOAD, CALL_ROLE } = await import("../intelligenceArch/contract/workloads.mjs");
const { INTELLIGENCE_ERROR } = await import("../intelligenceArch/contract/errors.mjs");
const { BILLING_STATE, OUTCOME } = await import("../intelligenceArch/contract/result.mjs");
const { resolveDeadlineMs, shouldRetry, describeExecutionPolicy, MAX_CORE_RETRIES } =
  await import("../intelligenceArch/policy/executionPolicy.mjs");
const { createAttemptFetch, ATTEMPT_FAILURE } =
  await import("../intelligenceArch/policy/attemptFetch.mjs");

const SCHEMA = { type: "object", properties: { ok: { type: "boolean" } },
                 required: ["ok"], additionalProperties: false };

function invocation() {
  return normalizeInvocation({
    workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
    instructions: "S", content: [textPart("U")], schema: SCHEMA,
    reasoning: "high", maxOutputTokens: 16000,
  });
}

function okResponse() {
  return new Response(JSON.stringify({
    id: "msg_ok", model: "claude-opus-5", stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
    usage: { input_tokens: 5, output_tokens: 2 },
  }), { status: 200, headers: { "content-type": "application/json", "request-id": "req_A" } });
}

function errorResponse(status, type) {
  return new Response(JSON.stringify({ error: { type } }),
    { status, headers: { "content-type": "application/json" } });
}

const realFetch = globalThis.fetch;
function withFetch(handler) { globalThis.fetch = handler; }

// ------------------------------------------- 1. SDK retries provably zero ---

test("the SDK issues exactly ONE HTTP request per Core attempt on a 5xx", async () => {
  // Under the old default this single logical call produced THREE requests.
  let calls = 0;
  withFetch(async () => { calls += 1; return errorResponse(500, "api_error"); });
  let attempts = null;
  try {
    await executeInvocation({
      adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
    });
  } catch (e) { attempts = e.attempts; }
  // 1 initial + MAX_CORE_RETRIES Core retries, each exactly one HTTP request.
  assert.equal(calls, 1 + MAX_CORE_RETRIES,
    `expected ${1 + MAX_CORE_RETRIES} HTTP requests (one per Core attempt), got ${calls}`);
  assert.equal(attempts.length, 1 + MAX_CORE_RETRIES,
    "every physical attempt must be recorded, not just the last");
});

test("adapter declares zero SDK-managed retries", () => {
  assert.equal(adapter.describeRetryPolicy().sdkManagedRetries, 0);
  assert.equal(describeExecutionPolicy().sdkManagedRetries, 0);
});

// ------------------------------------- 2. every physical attempt observable --

test("each recorded attempt carries its own identity, timing and billing state", async () => {
  let n = 0;
  withFetch(async () => { n += 1; return n < 3 ? errorResponse(503, "overloaded_error") : okResponse(); });
  const { result, attempts } = await executeInvocation({
    adapter, invocation: invocation(), model: "claude-opus-5",
    workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
    logicalInvocationId: "inv-1",
  });
  assert.equal(result.outcome, OUTCOME.OK);
  assert.equal(attempts.length, 3, "two failures and a success are three billable-ish attempts");
  attempts.forEach((a, i) => {
    assert.equal(a.attemptIndex, i + 1);
    assert.equal(a.logicalInvocationId, "inv-1");
    assert.equal(typeof a.wallMs, "number", "an attempt with no latency cannot be diagnosed");
    assert.ok(a.billingState, "every attempt must be classified for billing");
  });
  assert.equal(attempts[0].billingState, BILLING_STATE.KNOWN_UNBILLED, "a 503 generated nothing");
  assert.equal(attempts[2].billingState, BILLING_STATE.KNOWN_USAGE);
  assert.equal(attempts[2].usage.input, 5);
});

test("a failed logical invocation still carries its attempts on the error", async () => {
  withFetch(async () => errorResponse(500, "api_error"));
  try {
    await executeInvocation({ adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING });
    assert.fail("should have thrown");
  } catch (e) {
    assert.ok(Array.isArray(e.attempts) && e.attempts.length === 3,
      "losing the attempts of a failed run is exactly the defect the ledger ends");
  }
});

// ------------------------------------------- 3. timeout is NEVER retried ----

test("a deadline timeout is classified POSSIBLY_PROCESSED and never repeated", async () => {
  let calls = 0;
  withFetch(async (input, init) => {
    calls += 1;
    // Never settles; the Core's deadline must abort it.
    return await new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
    });
  });
  let error = null;
  try {
    // 2.2.19z triage: on the live workload. aesthetic_naming is contained (legalInputBoundary) and is refused
    // before any request, so it can no longer reach a deadline (pinned in the next test).
    await executeInvocation({
      adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
      deadlineMs: 1_000,
    });
  } catch (e) { error = e; }
  assert.equal(error.code, INTELLIGENCE_ERROR.TIMEOUT);
  assert.equal(calls, 1,
    "a possibly-billed timeout must NOT be retried — the SDK used to retry it twice");
  assert.equal(error.attempts.length, 1);
  assert.equal(error.attempts[0].billingState, BILLING_STATE.POSSIBLY_PROCESSED,
    "a timeout after submission may already have been billed and must never value to zero");
});

test("a contained workload (aesthetic naming) is refused before any request", async () => {
  let calls = 0;
  withFetch(async () => { calls += 1; return okResponse(); });
  let error = null;
  try {
    await executeInvocation({ adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.AESTHETIC_NAMING, callRole: CALL_ROLE.NAME, deadlineMs: 1_000 });
  } catch (e) { error = e; }
  assert.equal(error?.code, "ai_input_review_required");
  assert.equal(calls, 0, "nothing was sent");
});

test("the retry rule refuses anything not provably unbilled", () => {
  const unbilled = { code: INTELLIGENCE_ERROR.UNAVAILABLE, billingState: BILLING_STATE.KNOWN_UNBILLED };
  const maybe = { code: INTELLIGENCE_ERROR.UNAVAILABLE, billingState: BILLING_STATE.POSSIBLY_PROCESSED };
  const timeout = { code: INTELLIGENCE_ERROR.TIMEOUT, billingState: BILLING_STATE.POSSIBLY_PROCESSED };
  assert.equal(shouldRetry({ error: unbilled, attemptIndex: 1 }), true);
  assert.equal(shouldRetry({ error: maybe, attemptIndex: 1 }), false);
  assert.equal(shouldRetry({ error: timeout, attemptIndex: 1 }), false);
  assert.equal(shouldRetry({ error: unbilled, attemptIndex: MAX_CORE_RETRIES + 1 }), false);
  // A refusal is billed and deterministic; repeating it buys a second charge
  // for the same answer.
  assert.equal(shouldRetry({ error: { code: INTELLIGENCE_ERROR.REFUSED,
    billingState: BILLING_STATE.KNOWN_USAGE }, attemptIndex: 1 }), false);
});

// --------------------------------- 4. connect vs deadline is distinguished --

test("a connection that was never established is provably unbilled", async () => {
  const { fetchImpl, attempts } = createAttemptFetch({ deadlineMs: 5_000 });
  const boom = Object.assign(new TypeError("fetch failed"),
    { cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }) });
  await fetchImpl("https://example.test", { }).catch(() => {});
  // The stub above resolves via globalThis.fetch, so drive the failure directly.
  const probe = createAttemptFetch({ deadlineMs: 5_000, fetchImpl: async () => { throw boom; } });
  await probe.fetchImpl("https://example.test", {}).catch(() => {});
  assert.equal(probe.attempts[0].failure, ATTEMPT_FAILURE.CONNECT,
    "a refused connection and an unread response are opposite billing facts");
});

test("a fired deadline is recorded as DEADLINE, not a generic network fault", async () => {
  const probe = createAttemptFetch({
    deadlineMs: 1_000,
    fetchImpl: async (input, init) => new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
    }),
  });
  await probe.fetchImpl("https://example.test", {}).catch(() => {});
  assert.equal(probe.attempts[0].failure, ATTEMPT_FAILURE.DEADLINE);
});

// ------------------------------------------------- 5. latency is bounded ----

test("deadlines are per-route, and naming fits inside its caller's 12s budget", () => {
  const naming = resolveDeadlineMs({ workload: WORKLOAD.AESTHETIC_NAMING, callRole: CALL_ROLE.NAME });
  assert.ok(naming < 12_000,
    `naming deadline ${naming}ms must be under the builder's 12s abort, so Rora fails first`);
  const framing = resolveDeadlineMs({ workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING });
  assert.ok(framing <= 180_000 && framing > naming);
  // The inherited SDK default was 600_000 per attempt, three attempts deep.
  for (const ms of Object.values(describeExecutionPolicy().deadlinesMs)) {
    assert.ok(ms <= 180_000, `a route deadline of ${ms}ms reintroduces the unbounded call`);
  }
});

test("a caller may shorten a deadline but never extend it past the route budget", () => {
  const route = resolveDeadlineMs({ workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING });
  assert.equal(resolveDeadlineMs({ workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
    requestedMs: 5_000 }), 5_000);
  assert.equal(resolveDeadlineMs({ workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
    requestedMs: 9_000_000 }), route, "a per-request override must not restore the 10-minute call");
});

test("a TRUNCATED call is recorded as billed, not indeterminate", async () => {
  // Found in production: an Observer reasoning call hit max_tokens with 6,497
  // in / 3,000 out — fully reported, definitely billed — and was stored as
  // `indeterminate`, which valued it NULL and dropped real spend.
  withFetch(async () => new Response(JSON.stringify({
    id: "msg_t", model: "claude-opus-5", stop_reason: "max_tokens",
    content: [{ type: "text", text: "{" }],
    usage: { input_tokens: 6497, output_tokens: 3000 },
  }), { status: 200, headers: { "content-type": "application/json" } }));
  try {
    await executeInvocation({ adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING });
    assert.fail("should have thrown");
  } catch (e) {
    const a = e.attempts.at(-1);
    assert.equal(a.billingState, BILLING_STATE.KNOWN_USAGE,
      "a truncation is billed: the provider generated every one of those tokens");
    assert.equal(a.usage.input, 6497);
    assert.equal(a.usage.output, 3000);
  }
});

test("a REFUSAL is likewise recorded as billed", async () => {
  withFetch(async () => new Response(JSON.stringify({
    id: "msg_r", model: "claude-opus-5", stop_reason: "refusal",
    stop_details: { category: "policy" }, content: [],
    usage: { input_tokens: 40, output_tokens: 5 },
  }), { status: 200, headers: { "content-type": "application/json" } }));
  try {
    await executeInvocation({ adapter, invocation: invocation(), model: "claude-opus-5",
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING });
    assert.fail("should have thrown");
  } catch (e) {
    assert.equal(e.attempts.at(-1).billingState, BILLING_STATE.KNOWN_USAGE);
  }
});

for (const run of queue) await run();
globalThis.fetch = realFetch;
console.log(`\nintelligenceExecution.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
