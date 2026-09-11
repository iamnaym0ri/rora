// =====================================================================
// Variant Layer — Client config-invalidation controller contract (Gate K §16)
// =====================================================================
//
// PURE proof (no React, no Supabase, no network) of the CLIENT half of Gate K
// (D-030), exercising createConfigInvalidationController with injected fakes:
//
//   - capability disabled / protocol-mismatch / fetch-error -> NO subscribe;
//   - HIGHER revision -> refetch; equal/lower duplicates -> ignored;
//   - malformed / wrong-protocol / revision-less events -> ignored;
//   - reconnect (repeat SUBSCRIBED) -> refetch;
//   - retained revision updated ONLY after a SUCCESSFUL refetch (failed refetch
//     is retried on the next signal);
//   - concurrent signals coalesce to a single trailing refetch;
//   - stop() unsubscribes and ignores further events (verse-switch/unmount);
//   - the broadcast payload is NEVER applied as config (refetch receives only a
//     reason, never the payload).
//
//   node rora-frontend/src/verses/configInvalidation/__tests__/configInvalidation.contract.mjs

import assert from "node:assert/strict";
import {
  createConfigInvalidationController,
  INVALIDATION_CLIENT_PROTOCOL_VERSION,
} from "../configInvalidationController.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
const tick = () => new Promise((r) => setTimeout(r, 0));
function deferred() { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; }

// A fake transport: records subscribe/unsubscribe + lets the test emit messages
// and status transitions through the captured handlers.
function makeTransport() {
  const t = { subscribeCalls: [], unsubscribeCalls: 0, onMessage: null, onStatus: null, lastChannel: null };
  t.subscribe = (channel, onMessage, onStatus) => {
    t.subscribeCalls.push(channel);
    t.lastChannel = channel; t.onMessage = onMessage; t.onStatus = onStatus;
    return () => { t.unsubscribeCalls += 1; };
  };
  t.emit = (payload) => t.onMessage && t.onMessage(payload);
  t.status = (s) => t.onStatus && t.onStatus(s);
  return t;
}
// A fake refetch that records reasons and returns a scripted result each call.
function makeRefetch(script) {
  const calls = [];
  const fn = async (arg) => { calls.push(arg); const r = typeof script === "function" ? script(calls.length, arg) : script; return r; };
  fn.calls = calls;
  return fn;
}
const cap = (over = {}) => ({ enabled: true, channel: "vl-cfg-inv-token", configRevision: 5, protocolVersion: INVALIDATION_CLIENT_PROTOCOL_VERSION, ...over });

console.log("Client config-invalidation controller (§16 / D-030)");

await ok("start(): subscribes to the capability channel; retains the capability revision; no refetch yet", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 5 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  const r = await c.start();
  assert.equal(r.ok, true);
  assert.deepEqual(t.subscribeCalls, ["vl-cfg-inv-token"]);
  assert.equal(c.getRetainedRevision(), 5);
  assert.equal(refetch.calls.length, 0, "no refetch until a SUBSCRIBED/message signal");
});

await ok("capability disabled -> does NOT subscribe", async () => {
  const t = makeTransport();
  const c = createConfigInvalidationController({ fetchCapability: async () => ({ enabled: false, reason: "disabled" }), subscribe: t.subscribe, refetch: makeRefetch({ ok: true }) });
  const r = await c.start();
  assert.equal(r.ok, false);
  assert.equal(r.reason, "disabled");
  assert.equal(t.subscribeCalls.length, 0);
  assert.equal(c.isActive(), false);
});

await ok("capability protocol mismatch -> does NOT subscribe", async () => {
  const t = makeTransport();
  const c = createConfigInvalidationController({ fetchCapability: async () => cap({ protocolVersion: 99 }), subscribe: t.subscribe, refetch: makeRefetch({ ok: true }) });
  const r = await c.start();
  assert.equal(r.ok, false);
  assert.equal(r.reason, "protocol_mismatch");
  assert.equal(t.subscribeCalls.length, 0);
});

await ok("capability fetch error -> does NOT subscribe; not active", async () => {
  const t = makeTransport();
  const c = createConfigInvalidationController({ fetchCapability: async () => { throw new Error("401"); }, subscribe: t.subscribe, refetch: makeRefetch({ ok: true }) });
  const r = await c.start();
  assert.equal(r.ok, false);
  assert.equal(r.reason, "capability_error");
  assert.equal(t.subscribeCalls.length, 0);
  assert.equal(c.isActive(), false);
});

await ok("HIGHER revision broadcast -> refetch; retained advances only after success", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 7 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  await c.start();
  t.emit({ v: 1, configRevision: 7, freshnessToken: "abc" });
  await tick();
  assert.equal(refetch.calls.length, 1);
  assert.equal(refetch.calls[0].reason, "higher_revision");
  assert.equal(c.getRetainedRevision(), 7, "retained advanced to the refetched revision");
});

await ok("equal / lower revision -> IGNORED (at-least-once duplicate safety)", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 5 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap({ configRevision: 5 }), subscribe: t.subscribe, refetch });
  await c.start();
  t.emit({ v: 1, configRevision: 5 }); // equal
  t.emit({ v: 1, configRevision: 3 }); // lower
  await tick();
  assert.equal(refetch.calls.length, 0, "duplicate/stale broadcasts never trigger a refetch");
  assert.equal(c.getRetainedRevision(), 5);
});

await ok("malformed / wrong-protocol / revision-less events -> IGNORED", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 9 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  await c.start();
  t.emit(null);
  t.emit("not-an-object");
  t.emit({});                                    // no revision
  t.emit({ v: 1 });                              // no revision
  t.emit({ v: 2, configRevision: 99 });          // unknown protocol
  t.emit({ v: 1, configRevision: "nope" });      // non-numeric revision
  await tick();
  assert.equal(refetch.calls.length, 0, "no refetch from malformed/unknown events");
});

await ok("reconnect (repeat SUBSCRIBED) -> refetch; initial SUBSCRIBED distinguished", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 5 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  await c.start();
  t.status("SUBSCRIBED"); await tick();          // initial
  t.status("CHANNEL_ERROR");                     // drop
  t.status("SUBSCRIBED"); await tick();          // reconnect
  assert.equal(refetch.calls.length, 2);
  assert.equal(refetch.calls[0].reason, "initial_subscribe");
  assert.equal(refetch.calls[1].reason, "reconnect");
});

await ok("retained revision updates ONLY after a successful refetch; failure is retried", async () => {
  const t = makeTransport();
  // 1st refetch FAILS, 2nd succeeds.
  const refetch = makeRefetch((n) => (n === 1 ? { ok: false } : { ok: true, configRevision: 9 }));
  const c = createConfigInvalidationController({ fetchCapability: async () => cap({ configRevision: 5 }), subscribe: t.subscribe, refetch });
  await c.start();
  t.emit({ v: 1, configRevision: 9 });
  await tick();
  assert.equal(refetch.calls.length, 1);
  assert.equal(c.getRetainedRevision(), 5, "failed refetch did NOT advance the retained revision");
  // A later signal (still 9 > 5) retries because retained never advanced.
  t.emit({ v: 1, configRevision: 9 });
  await tick();
  assert.equal(refetch.calls.length, 2, "retried after the earlier failure");
  assert.equal(c.getRetainedRevision(), 9, "advanced after the successful retry");
});

await ok("concurrent signals coalesce to a single trailing refetch", async () => {
  const t = makeTransport();
  const d = deferred();
  let n = 0;
  const refetch = async (arg) => { n += 1; if (n === 1) { await d.promise; return { ok: true, configRevision: 8 }; } return { ok: true, configRevision: 9 }; };
  refetch.calls = [];
  const wrapped = async (arg) => { refetch.calls.push(arg); return refetch(arg); };
  const c = createConfigInvalidationController({ fetchCapability: async () => cap({ configRevision: 5 }), subscribe: t.subscribe, refetch: wrapped });
  await c.start();
  t.emit({ v: 1, configRevision: 8 });  // starts refetch #1 (blocked on d)
  await tick();
  t.emit({ v: 1, configRevision: 9 });  // arrives mid-refetch -> coalesced (no immediate 2nd call)
  t.emit({ v: 1, configRevision: 9 });  // another -> still coalesced
  await tick();
  assert.equal(refetch.calls.length, 1, "only one refetch in flight");
  d.resolve();
  await tick(); await tick();
  assert.equal(refetch.calls.length, 2, "exactly one trailing (coalesced) refetch, not three");
});

await ok("stop() unsubscribes and ignores further events (verse switch / unmount cleanup)", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 9 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  await c.start();
  c.stop();
  assert.equal(t.unsubscribeCalls, 1, "unsubscribe called on stop");
  assert.equal(c.isActive(), false);
  // Late events after stop are ignored.
  t.emit({ v: 1, configRevision: 99 });
  t.status("SUBSCRIBED");
  await tick();
  assert.equal(refetch.calls.length, 0, "no refetch after stop");
});

await ok("the broadcast payload is NEVER applied as config (refetch receives only a reason)", async () => {
  const t = makeTransport();
  const refetch = makeRefetch({ ok: true, configRevision: 7 });
  const c = createConfigInvalidationController({ fetchCapability: async () => cap(), subscribe: t.subscribe, refetch });
  await c.start();
  // A malicious/over-broad payload carrying "config" must not be forwarded.
  t.emit({ v: 1, configRevision: 7, config: { hijack: true }, name: "EVIL", slug: "evil" });
  await tick();
  assert.equal(refetch.calls.length, 1);
  const arg = refetch.calls[0];
  assert.deepEqual(Object.keys(arg).sort(), ["reason"], "refetch receives ONLY { reason } — never the payload");
  assert.equal(arg.config, undefined);
});

console.log(`\nGATE K CLIENT-INVALIDATION CONTROLLER CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
