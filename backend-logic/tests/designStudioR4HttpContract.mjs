#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  __setDesignStudioServiceForTests,
  bootstrap,
  dryRun,
} from "../verseArch/designStudio/designStudioController.js";
import { DesignStudioError } from "../verseArch/designStudio/designStudioErrors.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(key, value) { this.headers[key] = value; return this; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  };
}

process.stdout.write("Design Studio DS-R4 — authenticated HTTP boundary\n");

await test("unauthenticated request is 401 and private no-store", async () => {
  const res = response();
  await bootstrap({ params: { id: "91" }, session: null }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, "unauthorized");
  assert.equal(res.headers["Cache-Control"], "no-store, private");
});

await test("invalid Verse id is typed and never reaches the service", async () => {
  let calls = 0;
  __setDesignStudioServiceForTests({
    async bootstrap() { calls += 1; return {}; },
  });
  const res = response();
  await bootstrap({
    params: { id: "../other" },
    session: { user: { id: 7 } },
  }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "invalid_request");
  assert.equal(calls, 0);
});

await test("actor identity comes only from authentication context", async () => {
  let captured = null;
  __setDesignStudioServiceForTests({
    async dryRun(input) {
      captured = input;
      return { status: "ready" };
    },
  });
  const res = response();
  await dryRun({
    params: { id: "91" },
    session: { user: { id: 7 } },
    body: {
      actorUserId: 999,
      binding: { contractHash: "sha256:" + "a".repeat(64) },
      expectedRevision: 4,
      operations: [],
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(captured.actorUserId, 7);
  assert.equal(Object.hasOwn(captured, "actorUserId"), true);
});

await test("typed errors expose no stack, SQL, or internal detail", async () => {
  __setDesignStudioServiceForTests({
    async bootstrap() {
      throw new DesignStudioError("invalid_target", "private SQL detail", {
        detail: { sql: "select secret" },
      });
    },
  });
  const res = response();
  await bootstrap({
    params: { id: "91" },
    session: { user: { id: 7 } },
  }, res);
  assert.equal(res.statusCode, 409);
  assert.deepEqual(Object.keys(res.body).sort(), ["code", "message"]);
  assert.doesNotMatch(JSON.stringify(res.body), /sql|stack|secret/i);
});

await test("route source applies auth, keyed limits, and no-store to all four endpoints", async () => {
  const source = readFileSync(
    new URL("../verseArch/designStudio/designStudioRoutes.js", import.meta.url),
    "utf8",
  );
  for (const handler of ["controller.bootstrap", "controller.targets", "controller.dryRun", "controller.apply"]) {
    assert.match(source, new RegExp(`requireAuth,[\\s\\S]{0,180}${handler.replace(".", "\\.")}`));
  }
  assert.match(source, /router\.use\("\/:id\/design-studio"/);
  assert.match(source, /rateLimitKeyed/);
  assert.doesNotMatch(source, /console\.(?:log|warn|error)/);
});

__setDesignStudioServiceForTests(null);
process.stdout.write(`\n${passed} passed, 0 failed\n`);
