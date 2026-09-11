#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";

import {
  createDesignStudioApplyConvergence,
  isAuthoritativeDesignStudioApply,
} from "../../rora-frontend/src/main/utils/designStudioApplyConvergence.mjs";

let passed = 0;
const tests = [];
function test(name, run) {
  tests.push([name, run]);
}

test("only accepted and replayed server outcomes are authoritative", () => {
  assert.equal(isAuthoritativeDesignStudioApply({ status: "accepted" }), true);
  assert.equal(isAuthoritativeDesignStudioApply({ status: "replayed" }), true);
  assert.equal(isAuthoritativeDesignStudioApply({ replayed: true }), true);
  for (const result of [
    null,
    {},
    { status: "ready" },
    { status: "blocked" },
    { status: "conflict" },
    { status: "offline" },
    { status: "error" },
    { status: "rejected" },
  ]) {
    assert.equal(isAuthoritativeDesignStudioApply(result), false, JSON.stringify(result));
  }
});

test("an accepted Apply closes and refreshes exactly once", () => {
  const calls = [];
  const convergence = createDesignStudioApplyConvergence({
    close: () => calls.push("close"),
    refresh: () => calls.push("refresh"),
  });
  assert.equal(convergence.handle({ status: "accepted", configRevision: 5 }), true);
  assert.equal(convergence.handle({ status: "accepted", configRevision: 5 }), false);
  assert.equal(convergence.handle({ status: "replayed", configRevision: 5 }), false);
  assert.deepEqual(calls, ["close", "refresh"]);
  assert.equal(convergence.consumed(), true);
});

test("an idempotent replay uses the same one-shot path", () => {
  let closed = 0;
  let refreshed = 0;
  const convergence = createDesignStudioApplyConvergence({
    close: () => { closed += 1; },
    refresh: () => { refreshed += 1; },
  });
  assert.equal(convergence.handle({ status: "replayed", replayed: true }), true);
  assert.equal(convergence.handle({ status: "replayed", replayed: true }), false);
  assert.equal(closed, 1);
  assert.equal(refreshed, 1);
});

test("dry-run, rejection, conflict and network-shaped failures never refresh", () => {
  const calls = [];
  const convergence = createDesignStudioApplyConvergence({
    close: () => calls.push("close"),
    refresh: () => calls.push("refresh"),
  });
  for (const result of [
    { status: "ready", dryRun: true },
    { status: "blocked" },
    { status: "conflict" },
    { status: "offline" },
    { status: "dependency_unavailable" },
  ]) {
    assert.equal(convergence.handle(result), false, result.status);
  }
  assert.deepEqual(calls, []);
  assert.equal(convergence.consumed(), false);
});

test("refresh does not rewrite the current route or deep link", () => {
  const route = {
    pathname: "/verses/41",
    search: "?section=archive&work=100",
    hash: "#discussion",
  };
  const before = structuredClone(route);
  const convergence = createDesignStudioApplyConvergence({
    close: () => {},
    refresh: () => {
      // The production callback calls Location.reload(). It has no route
      // argument and therefore cannot replace any coordinate.
      route.reloads = (route.reloads || 0) + 1;
    },
  });
  convergence.handle({ status: "accepted" });
  assert.deepEqual(
    { pathname: route.pathname, search: route.search, hash: route.hash },
    before,
  );
  assert.equal(route.reloads, 1);
});

test("the helper refuses an incomplete host boundary", () => {
  assert.throws(() => createDesignStudioApplyConvergence({ close: null, refresh() {} }), TypeError);
  assert.throws(() => createDesignStudioApplyConvergence({ close() {}, refresh: null }), TypeError);
});

test("the production host wires one recipe-agnostic reload boundary", () => {
  const host = fs.readFileSync(new URL(
    "../../rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx",
    import.meta.url,
  ), "utf8");
  const runtime = fs.readFileSync(new URL(
    "../../rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx",
    import.meta.url,
  ), "utf8");
  assert.match(host, /createDesignStudioApplyConvergence/);
  assert.match(host, /window\.location\.reload\(\)/);
  assert.match(host, /onAppliedSuccess=\{applyConvergence\.handle\}/);
  assert.doesNotMatch(host, /channel_hub|reader/);
  assert.match(runtime, /onAppliedSuccess\?\.\(result\)/);
});

process.stdout.write("Design Studio Apply convergence contract\n");
for (const [name, run] of tests) {
  try {
    await run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
    process.exitCode = 1;
  }
}
process.stdout.write(`${passed}/${tests.length} passed\n`);
