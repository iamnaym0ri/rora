#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDesignStudioClient } from "../designStudioClientCore.js";

const calls = [];
const transport = {
  async get(path, options) {
    calls.push({ method: "get", path, options });
    return { data: { ok: true } };
  },
  async post(path, body, options) {
    calls.push({ method: "post", path, body, options });
    return { data: { ok: true } };
  },
};
const client = createDesignStudioClient(transport);
const signal = new AbortController().signal;
const binding = { contractHash: "sha256:" + "a".repeat(64) };
const operations = [{ operation: "delete" }];

process.stdout.write("Design Studio DS-R4 — authenticated Axios client\n");

assert.deepEqual(await client.bootstrap(91, { signal }), { ok: true });
assert.equal(calls.at(-1).path, "/verses/91/design-studio/bootstrap");
assert.equal(calls.at(-1).options.signal, signal);
process.stdout.write("  ✓ bootstrap is Verse-scoped and abortable\n");

await client.listTargets(91, { surfaceKey: "canvas", cursor: "opaque", limit: 12, signal });
assert.deepEqual(calls.at(-1).options.params, {
  surfaceKey: "canvas",
  limit: 12,
  cursor: "opaque",
});
process.stdout.write("  ✓ target reads are lazy, bounded, and cursor-shaped\n");

await client.dryRun(91, { binding, expectedRevision: 4, operations, signal });
assert.deepEqual(calls.at(-1).body, { binding, expectedRevision: 4, operations });
process.stdout.write("  ✓ dry-run sends operations and server revision, never resolved CSS\n");

await client.apply(91, {
  binding,
  expectedRevision: 4,
  operations,
  idempotencyKey: "9f130d0c-f7ea-4d95-8a7b-86f16dfc0bbb",
  signal,
});
assert.equal(calls.at(-1).path, "/verses/91/design-studio/apply");
assert.equal(calls.at(-1).body.idempotencyKey, "9f130d0c-f7ea-4d95-8a7b-86f16dfc0bbb");
process.stdout.write("  ✓ Apply carries the stable idempotency key\n");

await assert.rejects(() => client.bootstrap("../foreign"));
const source = readFileSync(new URL("../designStudioClientCore.js", import.meta.url), "utf8");
assert.doesNotMatch(source, /localStorage|sessionStorage|supabase|setInterval/);
process.stdout.write("  ✓ invalid Verse ids fail locally and the client owns no storage or polling\n");

const runtimeSource = readFileSync(
  new URL("../runtime/DesignStudioRuntime.jsx", import.meta.url),
  "utf8",
);
assert.match(runtimeSource, /new AbortController\(\)/);
assert.match(runtimeSource, /generationRef\.current === request\.generation/);
assert.match(runtimeSource, /request\.controller\.abort\(\)/);
assert.match(runtimeSource, /targetRequests\.current\.get\(surfaceKey\) === request/);
process.stdout.write("  ✓ runtime suppresses stale target responses and aborts scoped requests\n");

process.stdout.write("\n6 passed, 0 failed\n");
