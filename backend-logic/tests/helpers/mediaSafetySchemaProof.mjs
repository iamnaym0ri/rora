// A small runner shared by the media-safety rehearsals: named checks, a pass
// count, a JSON receipt, and the cluster always removed at the end.
//
//   const proof = await openProof("admission");      // starts the cluster (or RORA_MEDIA_SAFETY_REUSE)
//   await proof.check("held insert has no push job", async () => { ...; return { evidence } });
//   await proof.finish();                             // prints the summary, writes the receipt, stops the cluster
//
// Receipts go to RORA_MEDIA_SAFETY_RECEIPTS (a directory) or --out=<file>;
// without either, only the summary is printed.

import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { mediaSafetySchemaFromEnv } from "./mediaSafetySchema.mjs";

export { assert };

const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.replace(/^--/, ""), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));

export async function openProof(name) {
  const started = Date.now();
  const receipt = { proof: name, at: new Date().toISOString(), image: "public.ecr.aws/supabase/postgres:17.6.1.165", checks: [], restore: null };
  const env = await mediaSafetySchemaFromEnv({ label: name.slice(0, 12).replace(/[^a-z0-9-]/g, "-") });
  receipt.restore = env.restore?.attached ? { attached: env.name } : { errors: env.restore.errors.length, catalog: env.restore.catalog, expected: env.restore.expected };
  let failed = 0;
  const proof = {
    env, receipt, argv,
    async check(label, fn) {
      const t = Date.now();
      try {
        const evidence = (await fn()) ?? null;
        receipt.checks.push({ label, pass: true, ms: Date.now() - t, evidence });
        console.log(`  PASS  ${label}`);
      } catch (error) {
        failed += 1;
        receipt.checks.push({ label, pass: false, ms: Date.now() - t, error: String(error?.stack || error).slice(0, 1500) });
        console.log(`  FAIL  ${label}\n        ${String(error?.message || error).split("\n").join("\n        ")}`);
      }
    },
    async finish() {
      receipt.passed = receipt.checks.filter((c) => c.pass).length;
      receipt.failed = failed;
      receipt.result = failed ? "FAIL" : "PASS";
      receipt.ms = Date.now() - started;
      const out = argv.out || (process.env.RORA_MEDIA_SAFETY_RECEIPTS ? join(process.env.RORA_MEDIA_SAFETY_RECEIPTS, `${name}.json`) : null);
      if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(receipt, null, 1) + "\n"); }
      console.log(JSON.stringify({ proof: name, result: receipt.result, passed: receipt.passed, failed, ms: receipt.ms, receipt: out }));
      if (!process.env.RORA_MEDIA_SAFETY_REUSE && !argv.keep) env.stop();
      process.exit(failed ? 1 : 0);
    },
  };
  return proof;
}

/** A connection that acts as `role` the way PostgREST does (login authenticator, SET ROLE). */
export async function asApiRole(env, database, role) {
  const c = await env.client(database, { user: "authenticator", application: `ms-${role}` });
  await c.query(`SET ROLE ${role}`);
  return c;
}

/** Run fn and return the error it throws (or fail if it does not). */
export async function rejects(fn, pattern) {
  try { await fn(); } catch (error) {
    if (pattern && !pattern.test(`${error.message} ${error.code || ""}`)) throw new Error(`unexpected error: ${error.message} (${error.code})`);
    return { message: error.message, code: error.code };
  }
  throw new Error(`expected an error matching ${pattern}`);
}
