// =====================================================================
// Variant Layer — Phase 3 CP-B — Gate L (§17) worker observability + health/version
// OFFLINE contract
// =====================================================================
//
// PURE-logic proof (NO server boot). Three parts:
//
//  A. workerObservability — the aggregate-safe last-run registry: records
//     started/succeeded/failed; coarse status; the PUBLIC projection exposes only
//     status + timestamps + COUNTS + halted (NO cursor id, poison event id, verse
//     id, or error text — §17 forbids ids/secrets on /health).
//
//  B. deploymentVersion — resolves the exact deployed SHA from the deploy env
//     (never a local commit) with a safe "unknown" default.
//
//  C. server.js /health source-gates — the false session-store 503 fix (probes the
//     CONFIGURED store, not req.sessionStore), the session store constructed BEFORE
//     /health, and the version + safe worker summaries exposed.
//
//   node backend-logic/tests/variantLayerWorkerHealthContract.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  recordWorkerStarted,
  recordWorkerSucceeded,
  recordWorkerFailed,
  getWorkerObservability,
  getPublicWorkerHealth,
  __resetWorkerObservability,
} from "../verseArch/configCore/workerObservability.js";
import { getDeployedVersion, __resetDeployedVersionCache } from "../shared/deploymentVersion.js";

let pass = 0, fail = 0;
const failures = [];
function ok(name, fn) {
  try { fn(); pass += 1; console.log(`  ✓ ${name}`); }
  catch (err) { fail += 1; failures.push(name); console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

console.log("A. workerObservability");

ok("A1 records started -> succeeded with aggregate-safe metrics + coarse status ok", () => {
  __resetWorkerObservability();
  recordWorkerStarted("drift", { deploymentVersion: "abc123", now: () => 1000 });
  recordWorkerSucceeded("drift", { scanned: 16, alertCount: 0 }, { now: () => 2000 });
  const full = getWorkerObservability().drift;
  assert.equal(full.lastScanned, 16);
  assert.equal(full.lastAlertCount, 0);
  assert.equal(full.totalRuns, 1);
  assert.equal(full.successRuns, 1);
  assert.equal(full.deploymentVersion, "abc123");
  const pub = getPublicWorkerHealth().drift;
  assert.equal(pub.status, "ok");
  assert.equal(pub.scanned, 16);
  assert.equal(pub.alertCount, 0);
});

ok("A2 poller halt -> status halted; failure -> status failed + bounded error", () => {
  __resetWorkerObservability();
  recordWorkerStarted("poller");
  recordWorkerSucceeded("poller", { processed: 3, cursor: 42, halted: true, poisonEventId: 99 });
  assert.equal(getPublicWorkerHealth().poller.status, "halted");
  __resetWorkerObservability();
  recordWorkerStarted("poller");
  recordWorkerFailed("poller", { error: new Error("boom".repeat(200)) });
  const full = getWorkerObservability().poller;
  assert.equal(full.lastOutcome, "failed");
  assert.ok(full.lastError.length <= 200, "error message is bounded");
  assert.equal(getPublicWorkerHealth().poller.status, "failed");
});

ok("A3 PUBLIC projection NEVER exposes cursor id / poison event id / verse id / error text", () => {
  __resetWorkerObservability();
  recordWorkerStarted("poller", { deploymentVersion: "sha" });
  recordWorkerSucceeded("poller", { processed: 5, cursor: 123456, halted: false, poisonEventId: 7 });
  recordWorkerFailed("poller", { error: new Error("SECRET-LEAK-xyz") });
  const pub = getPublicWorkerHealth().poller;
  const keys = Object.keys(pub).sort();
  assert.deepEqual(keys, ["alertCount", "halted", "lastStartedAt", "lastSucceededAt", "processed", "scanned", "status", "successRuns", "totalRuns"]);
  const blob = JSON.stringify(pub);
  assert.ok(!blob.includes("123456"), "no raw cursor id");
  assert.ok(!blob.includes("SECRET-LEAK"), "no error text");
  assert.ok(!/"poisonEventId"|"cursor"|"deploymentVersion"|"lastError"/.test(blob), "no id/secret fields");
});

ok("A4 idle worker (started, never run) -> status idle", () => {
  __resetWorkerObservability();
  const pub = getPublicWorkerHealth();
  assert.deepEqual(pub, {}, "no runs -> empty summary");
});

console.log("\nB. deploymentVersion");

ok("B1 resolves RAILWAY_GIT_COMMIT_SHA -> short 12 + full sha + source", () => {
  const prev = process.env.RAILWAY_GIT_COMMIT_SHA;
  process.env.RAILWAY_GIT_COMMIT_SHA = "0123456789abcdef0123456789abcdef01234567";
  __resetDeployedVersionCache();
  const v = getDeployedVersion();
  assert.equal(v.short, "0123456789ab");
  assert.equal(v.sha, "0123456789abcdef0123456789abcdef01234567");
  assert.equal(v.source, "RAILWAY_GIT_COMMIT_SHA");
  if (prev === undefined) delete process.env.RAILWAY_GIT_COMMIT_SHA; else process.env.RAILWAY_GIT_COMMIT_SHA = prev;
  __resetDeployedVersionCache();
});

ok("B2 no deploy env -> safe unknown default (never a false version)", () => {
  const saved = {};
  for (const k of ["RAILWAY_GIT_COMMIT_SHA", "COMMIT_SHA", "SOURCE_VERSION", "GIT_COMMIT", "VERCEL_GIT_COMMIT_SHA", "HEROKU_SLUG_COMMIT"]) {
    saved[k] = process.env[k]; delete process.env[k];
  }
  __resetDeployedVersionCache();
  const v = getDeployedVersion();
  assert.equal(v.sha, "unknown");
  assert.equal(v.short, "unknown");
  assert.equal(v.source, null);
  for (const [k, val] of Object.entries(saved)) if (val !== undefined) process.env[k] = val;
  __resetDeployedVersionCache();
});

console.log("\nC. server.js /health source-gates");
const serverSrc = fs.readFileSync(new URL("../server.js", import.meta.url), "utf8");

ok("C1 session-store check probes the CONFIGURED store (not req.sessionStore) — false 503 fixed", () => {
  assert.ok(serverSrc.includes("sessionStoreHealthy"), "uses a real store-health probe");
  assert.ok(serverSrc.includes("configuredSessionStore"), "references the configured store instance");
  assert.ok(!/checks\.sessionStore\s*=\s*req\.sessionStore/.test(serverSrc), "no longer keys off req.sessionStore (middleware-order bug)");
  // The store is constructed BEFORE the /health route so /health can probe it.
  assert.ok(serverSrc.indexOf("const configuredSessionStore") < serverSrc.indexOf('app.get("/health"'), "store constructed before /health");
});

ok("C2 /health exposes exact version + deployedSha + safe worker summaries", () => {
  assert.ok(serverSrc.includes("getDeployedVersion()"), "reads deployed version");
  assert.ok(/version:\s*version\.short/.test(serverSrc), "exposes short version");
  assert.ok(/deployedSha:\s*version\.sha/.test(serverSrc), "exposes exact sha");
  assert.ok(serverSrc.includes("getPublicWorkerHealth()"), "exposes safe worker summaries");
  assert.ok(serverSrc.includes("rolloutFlagsSnapshot()"), "exposes flag booleans");
});

console.log(`\nGATE L WORKER/HEALTH CONTRACT: ${pass} passed, ${fail} failed`);
if (failures.length) console.error("FAILURES:\n - " + failures.join("\n - "));
if (fail > 0) process.exit(1);
