// =====================================================================
// Variant Layer — F-01 real reload-adapter + controller INTEGRATION contract
// =====================================================================
//
// Proves the CORRECTED end-to-end D-030 contract (Gate K §16) through the REAL
// factored reload adapter (makeConfigReloadRefetch) wired into the REAL pure
// controller (createConfigInvalidationController). No React, no Supabase, no
// network — the ONLY fakes are the two injected transports of the host:
//   - reload({reason,verseId})   — mimics verseNav.refetchVerse(): resolves to
//       the entry payload (truthy) on success, or null (NO throw) on a failed
//       /verses/enter/:id, exactly the shape that produced F-01;
//   - fetchCapability(verseId)   — the OWNER capability endpoint (authoritative
//       config revision), which can already report N+1 while the entry reload
//       fails.
//
// This is the coverage the isolated controller suite could not provide: F-01 was
// in the reload-adapter contract, not the state machine. The audit's failure
// scenario (capability reports N+1, entry reload fails -> false success ->
// retained advances -> duplicate suppressed) is preserved here as a regression
// fixture that FAILS against the pre-fix adapter and PASSES against the fix.
//
//   node rora-frontend/src/verses/configInvalidation/__tests__/configReloadInvalidation.contract.mjs

import assert from "node:assert/strict";
import { createConfigInvalidationController } from "../configInvalidationController.js";
import { makeConfigReloadRefetch } from "../configReloadAdapter.js";

let pass = 0, fail = 0;
const failures = [];
async function ok(name, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}
const tick = () => new Promise((r) => setTimeout(r, 0));
function deferred() { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; }

// A fake transport (records subscribe/unsubscribe; lets the test drive events + status).
function makeTransport() {
  const t = { subscribeCalls: [], unsubscribeCalls: 0, onMessage: null, onStatus: null };
  t.subscribe = (channel, onMessage, onStatus) => {
    t.subscribeCalls.push(channel); t.onMessage = onMessage; t.onStatus = onStatus;
    return () => { t.unsubscribeCalls += 1; };
  };
  t.emit = (payload) => t.onMessage && t.onMessage(payload);
  t.status = (s) => t.onStatus && t.onStatus(s);
  return t;
}

// A "server" the test steers: the authoritative config revision the OWNER
// capability endpoint reports, and whether the next authoritative entry reload
// succeeds. reload() mimics refetchVerse(): truthy payload on success, null on
// failure (NEVER throws), unless `reloadThrows` is set (the F-01 B case).
function makeServer({ revision = 5 } = {}) {
  const s = { revision, reloadOk: true, reloadThrows: false, reloadCalls: [], capabilityCalls: 0 };
  s.reload = async ({ reason, verseId }) => {
    s.reloadCalls.push({ reason, verseId });
    if (s.reloadThrows) throw new Error("network down");
    return s.reloadOk ? { verse: { id: verseId }, appliedRevision: s.revision } : null; // null == failed entry fetch
  };
  s.fetchCapability = async () => { s.capabilityCalls += 1; return { enabled: true, channel: "vl-cfg-inv-token", configRevision: s.revision, protocolVersion: 1 }; };
  return s;
}

function wire(server, transport) {
  return createConfigInvalidationController({
    fetchCapability: server.fetchCapability,
    subscribe: transport.subscribe,
    refetch: makeConfigReloadRefetch({ reload: server.reload, fetchCapability: server.fetchCapability, verseId: 208 }),
  });
}

console.log("F-01 real reload-adapter + controller integration (§16 / D-030)");

// ── A. Failed reload does NOT advance retained revision; same N+1 retries ──────
await ok("A: failed authoritative reload (null, no throw) keeps retained N; capability N+1 is NOT accepted; same signal retries; success advances", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();                         // capability revision 5 -> retained 5
  assert.equal(c.getRetainedRevision(), 5, "retained starts at N=5");

  // The mutation advanced the server to 6 AND the capability endpoint already
  // reports 6, but the authoritative entry reload FAILS (returns null).
  s.revision = 6; s.reloadOk = false;
  t.emit({ v: 1, configRevision: 6 });     // higher-revision signal
  await tick();
  assert.equal(s.reloadCalls.length, 1, "reload attempted");
  assert.equal(c.getRetainedRevision(), 5, "FAILED reload must NOT advance retained revision (F-01)");

  // The SAME N+1 (=6) signal arrives again after recovery -> reload retries.
  s.reloadOk = true;                       // entry fetch now succeeds
  t.emit({ v: 1, configRevision: 6 });
  await tick();
  assert.equal(s.reloadCalls.length, 2, "same-revision signal retried because retained never advanced");
  assert.equal(c.getRetainedRevision(), 6, "retained advances ONLY after the reload actually applied");
});

// ── B. A thrown reload error is also not-ok; later same-revision retry succeeds ─
await ok("B: thrown reload error does not advance retained; later same-revision retry succeeds", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();
  s.revision = 7; s.reloadThrows = true;
  t.emit({ v: 1, configRevision: 7 });
  await tick();
  assert.equal(c.getRetainedRevision(), 5, "thrown reload leaves retained at N");
  s.reloadThrows = false;
  t.emit({ v: 1, configRevision: 7 });
  await tick();
  assert.equal(c.getRetainedRevision(), 7, "retry after recovery advances");
});

// ── C. Subscription warm-up: mutation between capability fetch and first SUBSCRIBED
await ok("C: warm-up — mutation to N+1 before first SUBSCRIBED (no broadcast) is reconciled by the initial-subscribe refetch", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();                         // capability 5 -> retained 5, subscription created
  assert.equal(c.getRetainedRevision(), 5);
  // A mutation advances the server to 6 BEFORE the subscription is live. NO
  // broadcast is delivered (the window the warm-up refetch exists to close).
  s.revision = 6;
  t.status("SUBSCRIBED");                  // first SUBSCRIBED -> initial_subscribe reconciliation
  await tick();
  assert.equal(s.reloadCalls[0].reason, "initial_subscribe", "initial subscribe drives an authoritative reload");
  assert.equal(c.getRetainedRevision(), 6, "warm-up reconciliation converges to N+1 without a broadcast");
});

// ── D. Reconnect reconciles independently of any new broadcast ─────────────────
await ok("D: reconnect (repeat SUBSCRIBED) reconciles authoritative state without a new broadcast", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();
  t.status("SUBSCRIBED"); await tick();    // initial (revision still 5)
  s.revision = 9;                          // a change happened while we were connected/away
  t.status("CHANNEL_ERROR");               // drop
  t.status("SUBSCRIBED"); await tick();    // reconnect -> reconcile
  const reasons = s.reloadCalls.map((r) => r.reason);
  assert.deepEqual(reasons, ["initial_subscribe", "reconnect"]);
  assert.equal(c.getRetainedRevision(), 9, "reconnect reconciliation converged without a broadcast");
});

// ── E. Existing guarantees survive the refactor ────────────────────────────────
await ok("E1: equal/lower revisions are ignored ONLY after a genuine successful convergence", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();
  s.revision = 6;
  t.emit({ v: 1, configRevision: 6 }); await tick();  // converge to 6
  assert.equal(c.getRetainedRevision(), 6);
  t.emit({ v: 1, configRevision: 6 }); // equal -> ignored
  t.emit({ v: 1, configRevision: 4 }); // lower -> ignored
  await tick();
  assert.equal(s.reloadCalls.length, 1, "no extra reload for equal/lower after genuine convergence");
});

await ok("E2: the broadcast payload is NEVER applied as config (reload receives only {reason,verseId})", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();
  s.revision = 6;
  t.emit({ v: 1, configRevision: 6, config: { hijack: true }, name: "EVIL", slug: "evil" });
  await tick();
  assert.equal(s.reloadCalls.length, 1);
  assert.deepEqual(Object.keys(s.reloadCalls[0]).sort(), ["reason", "verseId"], "reload sees only reason+verseId — never the payload");
  assert.equal(s.reloadCalls[0].config, undefined);
});

await ok("E3: concurrent higher-revision signals coalesce to a single in-flight + one trailing reload", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const d = deferred();
  let n = 0;
  s.reload = async ({ reason, verseId }) => { s.reloadCalls.push({ reason, verseId }); n += 1; if (n === 1) await d.promise; return { verse: { id: verseId } }; };
  const c = wire(s, t);
  await c.start();
  s.revision = 8;
  t.emit({ v: 1, configRevision: 8 }); await tick();  // reload #1 (blocked)
  t.emit({ v: 1, configRevision: 9 });                // mid-flight -> coalesced
  t.emit({ v: 1, configRevision: 9 });                // still coalesced
  await tick();
  assert.equal(s.reloadCalls.length, 1, "only one reload in flight");
  s.revision = 9;
  d.resolve();
  await tick(); await tick();
  assert.equal(s.reloadCalls.length, 2, "exactly one trailing (coalesced) reload, not three");
  assert.equal(c.getRetainedRevision(), 9);
});

await ok("E4: stop() unsubscribes and ignores later events (verse switch / unmount)", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();
  c.stop();
  assert.equal(t.unsubscribeCalls, 1, "unsubscribe on stop");
  s.revision = 99;
  t.emit({ v: 1, configRevision: 99 });
  t.status("SUBSCRIBED");
  await tick();
  assert.equal(s.reloadCalls.length, 0, "no reload after stop");
});

// ── Regression fixture: the audit's exact F-01 false-success scenario is fixed ──
await ok("REGRESSION (audit F-01): capability reports N+1 while entry reload fails -> retained stays N and the duplicate is NOT suppressed", async () => {
  const t = makeTransport();
  const s = makeServer({ revision: 5 });
  const c = wire(s, t);
  await c.start();                          // retained 5, displays 5
  // Higher-revision notification; the capability endpoint has already advanced to
  // 6, but the authoritative entry reload fails (returns null, no throw) — the
  // precise condition the audit reproduced.
  s.revision = 6; s.reloadOk = false;
  t.emit({ v: 1, configRevision: 6 }); await tick();
  assert.equal(c.getRetainedRevision(), 5, "pre-fix advanced to 6 here; fixed adapter keeps 5");
  // Duplicate 6 must NOT be treated as a satisfied revision — it must retry.
  s.reloadOk = true;
  t.emit({ v: 1, configRevision: 6 }); await tick();
  assert.equal(s.reloadCalls.length, 2, "duplicate N+1 retried (pre-fix suppressed it as equal)");
  assert.equal(c.getRetainedRevision(), 6, "only the successful reload advances retained");
});

console.log(`\nF-01 RELOAD-ADAPTER INTEGRATION CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
