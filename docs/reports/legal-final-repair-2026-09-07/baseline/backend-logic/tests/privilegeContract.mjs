/**
 * Privilege contract tests — canonical proofs for the action-bound
 * authorization / preflight / readiness foundation added this batch.
 *
 * This harness is intentionally the same shape as `tests/confidence.mjs`:
 * plain node, no framework, imperative asserts. Run with
 * `node tests/privilegeContract.mjs`.
 *
 * Scope:
 *   - execution intent scope canonicalization + hashing
 *   - privilegeSafetyGuard target-tier / self-target / self-session guards
 *   - privilegeSafetyGuard execution-intent eligibility whitelist
 *   - readiness protection-mode rollup
 *
 * DB-touching paths (issueIntent, consumeIntent, startRun) are NOT covered
 * here — they require a Supabase stub strategy. This file proves the pure
 * contract surface; Codex will layer integration tests on top.
 */

import {
  canonicalizeScope,
  hashScope,
  hashPreviewFingerprint,
} from "../moderationArch/privilege/executionIntentService.js";
import {
  canDo,
  getAvailableActions,
} from "../moderationArch/privilege/privilegePolicyGate.js";
import {
  assertTargetTierAsymmetry,
  assertNoSelfTarget,
  assertNoSelfSessionRevoke,
  requiresExecutionIntent,
  EXECUTION_INTENT_REQUIRED,
  PrivilegeSafetyError,
} from "../moderationArch/privilege/privilegeSafetyGuard.js";
import { summarizeProtectionState } from "../roraArch/services/adminOpsService.js";
import { PRIVILEGE_TIERS } from "../moderationArch/shared/contracts.js";

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

function expectThrow(fn, code) {
  try {
    fn();
  } catch (err) {
    if (!code) return err;
    assert(err.code === code, `Expected code=${code}, got ${err.code}: ${err.message}`);
    return err;
  }
  throw new Error(`Expected throw with code=${code}, got none`);
}

// ─── Scope canonicalization + hashing ───────────────────────────────

check("canonicalizeScope sorts object keys recursively", () => {
  const a = canonicalizeScope({ b: 1, a: { y: 2, x: 1 } });
  const b = canonicalizeScope({ a: { x: 1, y: 2 }, b: 1 });
  assert(JSON.stringify(a) === JSON.stringify(b), "canonical form must not depend on key order");
});

check("canonicalizeScope preserves array order", () => {
  const out = canonicalizeScope({ xs: [3, 1, 2] });
  assert(JSON.stringify(out) === JSON.stringify({ xs: [3, 1, 2] }), "arrays must not be sorted");
});

check("canonicalizeScope rejects non-finite numbers", () => {
  const err = expectThrow(() => canonicalizeScope({ n: Number.NaN }), "intent_scope_invalid");
  assert(err.status === 400, "NaN scope must be 400 intent_scope_invalid");
});

check("hashScope is deterministic across key orderings", () => {
  const h1 = hashScope({ limit: 500, days: 30 });
  const h2 = hashScope({ days: 30, limit: 500 });
  assert(h1 === h2, "hashScope must be order-independent");
});

check("hashScope differs on value change", () => {
  const h1 = hashScope({ limit: 500 });
  const h2 = hashScope({ limit: 501 });
  assert(h1 !== h2, "hashScope must distinguish values");
});

check("hashPreviewFingerprint returns null for null/undefined", () => {
  assert(hashPreviewFingerprint(null) === null, "null → null");
  assert(hashPreviewFingerprint(undefined) === null, "undefined → null");
});

// ─── Target-tier asymmetry ──────────────────────────────────────────

check("root may target any tier", () => {
  assertTargetTierAsymmetry({
    actor: { tier: PRIVILEGE_TIERS.ROOT },
    target: { tier: PRIVILEGE_TIERS.ADMIN },
    action: "revoke_sessions",
  });
  assertTargetTierAsymmetry({
    actor: { tier: PRIVILEGE_TIERS.ROOT },
    target: { tier: PRIVILEGE_TIERS.MOD },
    action: "revoke_sessions",
  });
});

check("root inherits representative mod and admin controls", () => {
  const rootActions = new Set(getAvailableActions(PRIVILEGE_TIERS.ROOT));
  const inheritedActions = [
    "review_queue",
    "clear_content",
    "handle_reports",
    "view_user_history",
    "manage_mods",
    "set_ip_allowlist",
    "revoke_sessions",
    "view_backer_fulfillment",
    "run_ops_reap_embed_jobs",
  ];

  for (const action of inheritedActions) {
    assert(rootActions.has(action), `root availableActions should include ${action}`);
    assert(canDo({ tier: PRIVILEGE_TIERS.ROOT }, action), `root canDo(${action}) should be true`);
  }
});

check("admin may not target admin", () => {
  expectThrow(
    () => assertTargetTierAsymmetry({
      actor: { tier: PRIVILEGE_TIERS.ADMIN },
      target: { tier: PRIVILEGE_TIERS.ADMIN },
      action: "revoke_sessions",
    }),
    "target_tier_too_high",
  );
});

check("admin may not target root", () => {
  expectThrow(
    () => assertTargetTierAsymmetry({
      actor: { tier: PRIVILEGE_TIERS.ADMIN },
      target: { tier: PRIVILEGE_TIERS.ROOT },
      action: "revoke_sessions",
    }),
    "target_tier_too_high",
  );
});

check("admin may target mod", () => {
  assertTargetTierAsymmetry({
    actor: { tier: PRIVILEGE_TIERS.ADMIN },
    target: { tier: PRIVILEGE_TIERS.MOD },
    action: "revoke_sessions",
  });
});

check("mod may not target admin", () => {
  expectThrow(
    () => assertTargetTierAsymmetry({
      actor: { tier: PRIVILEGE_TIERS.MOD },
      target: { tier: PRIVILEGE_TIERS.ADMIN },
      action: "revoke_sessions",
    }),
    "target_tier_too_high",
  );
});

check("missing actor tier denies with actor_tier_missing", () => {
  expectThrow(
    () => assertTargetTierAsymmetry({ actor: {}, target: { tier: "mod" }, action: "x" }),
    "actor_tier_missing",
  );
});

// ─── Self-target guards ─────────────────────────────────────────────

check("assertNoSelfTarget blocks identical uuid ids", () => {
  expectThrow(
    () => assertNoSelfTarget({
      actor: { id: "11111111-1111-4111-8111-111111111111" },
      targetAccountId: "11111111-1111-4111-8111-111111111111",
      action: "suspend",
    }),
    "self_target_forbidden",
  );
});

check("assertNoSelfTarget allows different accounts", () => {
  assertNoSelfTarget({
    actor: { id: "11111111-1111-4111-8111-111111111111" },
    targetAccountId: "22222222-2222-4222-8222-222222222222",
    action: "suspend",
  });
});

check("assertNoSelfTarget compares ids by stable string form", () => {
  expectThrow(
    () => assertNoSelfTarget({ actor: { id: 42 }, targetAccountId: "42", action: "suspend" }),
    "self_target_forbidden",
  );
});

check("assertNoSelfSessionRevoke blocks in-flight session", () => {
  expectThrow(
    () => assertNoSelfSessionRevoke({
      actor: { id: "11111111-1111-4111-8111-111111111111" },
      currentSessionId: "33333333-3333-4333-8333-333333333333",
      targetSessionId: "33333333-3333-4333-8333-333333333333",
    }),
    "self_session_revoke_forbidden",
  );
});

check("assertNoSelfSessionRevoke allows other sessions", () => {
  assertNoSelfSessionRevoke({
    actor: { id: "11111111-1111-4111-8111-111111111111" },
    currentSessionId: "33333333-3333-4333-8333-333333333333",
    targetSessionId: "44444444-4444-4444-8444-444444444444",
  });
});

// ─── Execution-intent eligibility whitelist ─────────────────────────

check("execution-intent whitelist covers representative high-blast actions", () => {
  const expected = [
    "execute_username_confirmation_blast",
    "execute_username_reopen_blast",
    "generate_backer_code_batch",
    "promote_admin",
    "revoke_admin",
    "revoke_sessions",
    "set_ip_allowlist",
  ];
  for (const action of expected) {
    assert(EXECUTION_INTENT_REQUIRED.has(action), `whitelist should include ${action}`);
    assert(requiresExecutionIntent(action), `requiresExecutionIntent(${action}) must be true`);
  }
});

check("execution-intent whitelist rejects unrelated actions", () => {
  assert(!requiresExecutionIntent("review_queue"), "review_queue is not intent-bound");
  assert(!requiresExecutionIntent("clear_content"), "clear_content is not intent-bound");
});

// ─── Structured denial class ────────────────────────────────────────

check("PrivilegeSafetyError carries status and code", () => {
  try {
    assertNoSelfTarget({ actor: { id: 1 }, targetAccountId: 1, action: "x" });
  } catch (err) {
    assert(err instanceof PrivilegeSafetyError, "should be PrivilegeSafetyError");
    assert(err.status === 403, "status must be 403");
    assert(err.code === "self_target_forbidden", "code must be self_target_forbidden");
  }
});

// ─── Readiness protection-mode rollup ───────────────────────────────

check("protection mode FULL when every input healthy", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "full", `expected full, got ${out.mode}`);
  assert(out.throttling === "shared_redis");
  assert(out.stepUpStore === "shared_db");
  assert(out.sessionStore === "shared");
  assert(out.executionIntents === "shared_db");
  assert(out.opsLedger === "shared_db");
  assert(out.ipAllowlistParsing === "full");
  assert(out.degradedReasons.length === 0);
});

check("protection mode DEGRADED on redis memory fallback only", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "memory_fallback", ready: false, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "degraded", `expected degraded, got ${out.mode}`);
  assert(out.degradedReasons.includes("rate_limit_memory_fallback"));
});

check("protection mode DEGRADED when REDIS_URL is unconfigured", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "memory", ready: false, configured: false },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "degraded", `expected degraded, got ${out.mode}`);
  assert(out.throttling === "memory_only");
  assert(out.degradedReasons.includes("redis_unconfigured"));
});

check("protection mode UNSAFE when intents table is missing", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: false,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "unsafe", `expected unsafe, got ${out.mode}`);
  assert(out.executionIntents === "missing");
  assert(out.degradedReasons.includes("execution_intents_table_missing"));
});

check("protection mode UNSAFE when supabase unreachable", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: false, error: "timeout" },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "unsafe");
  assert(out.stepUpStore === "unknown");
  assert(out.degradedReasons.includes("supabase_unreachable"));
});

check("protection mode UNSAFE when step-up columns are missing", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: false,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "unsafe");
  assert(out.stepUpStore === "missing_columns");
  assert(out.degradedReasons.includes("step_up_columns_missing"));
});

check("protection mode DEGRADED when session store is not confirmed shared", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "memory", shared: false },
    ipAllowlistCapability: { ipv6: true },
  });
  assert(out.mode === "degraded");
  assert(out.sessionStore === "memory_or_unknown");
  assert(out.degradedReasons.includes("session_store_not_confirmed_shared"));
});

check("protection mode DEGRADED when IP allowlist parser is limited", () => {
  const out = summarizeProtectionState({
    redisHealth: { backend: "redis", ready: true, configured: true },
    supabaseHealth: { ready: true },
    intentsTable: true,
    runsTable: true,
    stepUpColumns: true,
    sessionStore: { backend: "postgres", shared: true },
    ipAllowlistCapability: { ipv6: false },
  });
  assert(out.mode === "degraded");
  assert(out.ipAllowlistParsing === "limited_ipv4");
  assert(out.degradedReasons.includes("ip_allowlist_ipv6_unsupported"));
});

// ─── Report ─────────────────────────────────────────────────────────

console.log("\n=== Privilege Contract Tests ===\n");
for (const result of results) {
  const icon = result.status === "PASS" ? "+" : "X";
  console.log(`  [${icon}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);

process.exit(failed > 0 ? 1 : 0);
