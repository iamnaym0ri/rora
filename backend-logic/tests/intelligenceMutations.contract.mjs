#!/usr/bin/env node
// The root-gated mutation ladder.
//
// Until these existed, the privilege gate DECLARED manage_intelligence_routing
// as root and nothing enforced it, because no route existed to enforce it on —
// which is why the rollout had to activate revisions by direct SQL. This suite
// proves the controls are real: correctly tiered, execution-intent gated,
// durably logged, reachable from the portal, and refusing what they should.
//
// No network, no provider spend. Database-touching effects use a double.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const gateSrc = readFileSync("moderationArch/privilege/privilegePolicyGate.js", "utf8");
const guardSrc = readFileSync("moderationArch/privilege/privilegeSafetyGuard.js", "utf8");
const routerSrc = readFileSync("moderationArch/privilege/privilegeRouter.js", "utf8");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");

/** One route handler's source, bounded by the NEXT handler rather than by a
 *  byte count — a fixed slice ran into the following route and reported that
 *  the rollback required execution intent, which it does not. */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n").map((l) => { const i = l.indexOf("//"); return i === -1 ? l : l.slice(0, i); }).join("\n");
}

function routeBlock(path) {
  const start = routerSrc.indexOf(`router.post("${path}"`);
  if (start === -1) return null;
  const next = routerSrc.slice(start + 10).search(/\nrouter\.(?:post|get|patch|delete)\(/);
  return next === -1 ? routerSrc.slice(start) : routerSrc.slice(start, start + 10 + next);
}

// ─────────────────────────────────────────────────── tiering ───────────────

test("arming is root; halting is mod", () => {
  for (const action of ["manage_intelligence_routing", "manage_intelligence_pricing",
                        "revalue_intelligence_calls", "manage_intelligence_providers",
                        "manage_intelligence_model_policy"]) {
    assert.match(gateSrc, new RegExp(`${action}:\\s*"root"`), `${action} must be root`);
  }
  // The safe direction stays cheap: an emergency stop nobody can reach is not
  // an emergency stop.
  assert.match(gateSrc, /halt_intelligence_routing:\s*"mod"/);
  assert.match(gateSrc, /view_intelligence_economics:\s*"admin"/);
});

test("the three arming actions require EXECUTION INTENT; halting does not", () => {
  for (const action of ["manage_intelligence_routing", "manage_intelligence_pricing",
                        "revalue_intelligence_calls"]) {
    assert.ok(guardSrc.includes(`"${action}"`), `${action} must be in EXECUTION_INTENT_REQUIRED`);
  }
  // Comments stripped: the set's own comment explains that halting is
  // deliberately absent, and a check that cannot tell the explanation from the
  // entry would forbid documenting the decision.
  const set = stripComments(
    guardSrc.slice(guardSrc.indexOf("EXECUTION_INTENT_REQUIRED"), guardSrc.indexOf("CRITICAL_PRIVILEGED_ACTIONS")));
  assert.equal(set.includes("halt_intelligence_routing"), false,
    "requiring execution intent to HALT would make the emergency stop expensive");
});

// ─────────────────────────────────────────── the ladder, in order ──────────

const ROUTES = [
  ["/intelligence/routing/:seq/activate", "ACTIVATE ROUTING", true],
  ["/intelligence/pricing/:seq/activate", "ACTIVATE PRICING", true],
  ["/intelligence/revalue", "REVALUE CALLS", true],
  ["/intelligence/routing/rollback", "HALT ROUTING", false],
];

for (const [path, ack, needsIntent] of ROUTES) {
  test(`${path} runs the full ladder in order`, () => {
    const block = routeBlock(path);
    assert.ok(block, `route ${path} is missing`);

    const iAssert = block.indexOf("assertCan(");
    const iApproval = block.indexOf("requireStrongApproval(");
    const iRun = block.indexOf("opsRunLedger.startRun(");
    const iAudit = block.indexOf("recordAuditEvent(");

    assert.ok(iAssert > -1 && iApproval > iAssert, "authorization must precede approval");
    assert.ok(iRun > iApproval, "the durable run must open after approval");
    assert.ok(iAudit > iRun, "audit follows the run");
    assert.match(block, new RegExp(`typedAck:\\s*"${ack}"`), "typed acknowledgement");
    assert.match(block, /reasonRequired:\s*true/, "a reason is mandatory");
    assert.match(block, /opsRunLedger\.failRun\(/, "a failed effect must fail its run");

    const hasIntent = block.includes("requireExecutionIntentOrStepUp(");
    assert.equal(hasIntent, needsIntent,
      needsIntent ? "arming must require execution intent" : "halting must not");
    if (needsIntent) {
      assert.ok(block.indexOf("requireExecutionIntentOrStepUp(") < iRun,
        "intent must be proven BEFORE the durable run opens");
    }
  });
}

test("the durable run opens BEFORE the effect, on every mutation", () => {
  for (const [path] of ROUTES) {
    const block = routeBlock(path);
    const iRun = block.indexOf("opsRunLedger.startRun(");
    const iEffect = block.search(/intelligenceMutations\.(activate|rollback|revalue)/);
    assert.ok(iRun > -1 && iEffect > iRun,
      `${path}: an effect that precedes its run is an effect with no record if it throws`);
  }
});

test("audit target_type is one the LIVE CHECK admits", () => {
  // privilege_audit_log constrains target_type to six values. Inventing
  // "intelligence_routing" would be refused at write time — AFTER the effect
  // had already landed.
  const allowed = ["privileged_account", "user", "content", "policy", "platform", "session"];
  for (const [path] of ROUTES) {
    const block = routeBlock(path);
    const m = block.match(/targetType:\s*PRIV_AUDIT_TARGETS\.([A-Z_]+)/);
    assert.ok(m, `${path} must name an audit target type`);
    assert.ok(allowed.includes(m[1].toLowerCase()), `${m[1]} is not in the live CHECK`);
  }
});

// ─────────────────────────────────────────────── reachability ──────────────

test("every intelligence route is reachable from the portal", () => {
  for (const p of ["/control-plane/intelligence/economics", "/control-plane/intelligence/reliability",
                   "/control-plane/intelligence/routing", "/control-plane/intelligence/health",
                   "/control-plane/intelligence/accounting-gaps",
                   "/intelligence/routing/2/preview", "/intelligence/routing/2/activate",
                   "/intelligence/routing/rollback", "/intelligence/pricing/1/activate",
                   "/intelligence/revalue"]) {
    assert.equal(isPrivPortalApiPath(p), true, `${p} is not allowlisted — a handler alone is not reachable`);
  }
});

test("the allowlist refuses what was never enumerated", () => {
  for (const p of ["/intelligence/routing/2/delete", "/intelligence/pricing/1/destroy",
                   "/control-plane/intelligence/secrets", "/intelligence/routing/abc/activate"]) {
    assert.equal(isPrivPortalApiPath(p), false, `${p} must not be reachable`);
  }
});

// ─────────────────────────────────────────────── effect semantics ──────────

const { activateRoutingRevision, rollbackRoutingRevision, revalueUnpricedCalls,
        IntelligenceMutationError } = await import("../intelligenceArch/policy/policyMutations.mjs");

function fakeDb(tables) {
  return { from(name) {
    let rows = [...(tables[name] || [])];
    const api = {
      select() { return api; }, order() { return api; }, limit() { return api; },
      eq(c, v) { rows = rows.filter((r) => r[c] === v); return api; },
      in(c, v) { rows = rows.filter((r) => v.includes(r[c])); return api; },
      update(patch) { tables.__updates = [...(tables.__updates || []), { table: name, patch }]; return api; },
      insert(r) { tables.__inserts = [...(tables.__inserts || []), { table: name, rows: r }]; return api; },
      async maybeSingle() { return { data: rows[0] || null, error: null }; },
      then(res, rej) { return Promise.resolve({ data: rows, error: null }).then(res, rej); },
    };
    return api;
  } };
}

test("activation REFUSES a revision that does not validate", async () => {
  const db = fakeDb({
    intelligence_routing_revisions: [{ id: "r", revision_seq: 9, status: "draft", note: "n" }],
    intelligence_routing_rules: [{ revision_id: "r", workload: "translation", call_role: null,
      provider_id: "openai", model_policy_key: "no_such_tier", enabled: true }],
  });
  await assert.rejects(
    activateRoutingRevision({ seq: 9, privilegedAccountId: "acct", db, env: { OPENAI_API_KEY: "k" } }),
    (e) => e instanceof IntelligenceMutationError && e.code === "intelligence_revision_invalid",
    "a revision that cannot serve every rule must never become what production reads");
});

test("rollback refuses when nothing is active, rather than pretending", async () => {
  const db = fakeDb({ intelligence_routing_revisions: [] });
  await assert.rejects(rollbackRoutingRevision({ privilegedAccountId: "a", db }),
    (e) => e.code === "intelligence_no_active_revision");
});

test("activation names the PRIVILEGED account, not a user", async () => {
  const tables = {
    intelligence_routing_revisions: [{ id: "r", revision_seq: 3, status: "draft", note: "n" }],
    intelligence_routing_rules: [{ revision_id: "r", workload: "translation", call_role: null,
      provider_id: "anthropic", model_policy_key: "deep", enabled: true }],
  };
  const db = fakeDb(tables);
  await activateRoutingRevision({ seq: 3, privilegedAccountId: "priv-uuid", db,
    env: { ANTHROPIC_API_KEY: "k" } });
  const activation = (tables.__updates || []).find((u) => u.patch.status === "active");
  assert.ok(activation, "an activation must be written");
  assert.equal(activation.patch.activated_by_privileged_account_id, "priv-uuid",
    "the actor is a privileged_accounts row; the live root account has no linked user at all");
});

test("revaluation appends and never updates the call ledger", async () => {
  const src = readFileSync("intelligenceArch/policy/policyMutations.mjs", "utf8");
  const fn = src.slice(src.indexOf("export async function revalueUnpricedCalls"));
  assert.equal(/from\(CALLS\)[\s\S]{0,120}\.update\(/.test(fn), false,
    "a price change must never rewrite what a call reported");
  assert.match(fn, /from\(VALUATIONS\)\s*\.insert\(/);
});

for (const run of queue) await run();
console.log(`\nintelligenceMutations.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
