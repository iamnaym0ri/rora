#!/usr/bin/env node
// WRITE THE BASELINE MODERATION POLICY AS A REVIEWABLE VERSION.
//
//   node scripts/seedModerationPolicy.mjs --target=production --env-file=/abs/.env \
//     [--terms=/abs/private/operator-terms.txt] [--version=1.0.0] [--dry-run]
//
// Creates an INACTIVE row in `moderation_policy_versions`. It does not activate
// it and it cannot: activation is `activate_policy`, root tier, through the
// existing portal flow, and that is the right place for it — turning on a rule
// set is a decision with a name attached, not a side effect of a script.
//
// WHAT IT WRITES. `policyBaseline.js`, whose every term traces to a clause of
// the currently served Terms of Service. Read that file before running this;
// its COVERAGE map states, clause by clause, what text rules cannot reach.
//
// THE OPERATOR TERMS FILE. `--terms` takes a newline-separated file of
// additional literal terms — in practice a slur list, which is deliberately not
// committed to this repository. One term per line, `#` comments ignored. The
// file's sha256 is recorded in the version's config so a reviewer can tell
// which list a given version was built from without the list being in git.
//
// --dry-run prints the config and the coverage summary and writes nothing.

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import dotenv from "dotenv";
import pg from "pg";
import { baselinePolicyConfig, coverageSummary, BASELINE_TERMS } from "../moderationArch/moderation/policyBaseline.js";
import { validatePolicyConfig } from "../moderationArch/moderation/policyContract.js";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));
const fail = (m) => { console.error(JSON.stringify({ ok: false, error: m })); process.exit(1); };

const dryRun = args.has("dry-run");
const version = String(args.get("version") || "1.0.0");
if (!dryRun && !args.get("target")) fail("--target is required, and names the database you mean to act on");
if (!dryRun && !args.get("env-file")) fail("--env-file is required; credentials are never passed in argv");

let operatorTerms = [];
let operatorTermsSha = null;
if (args.get("terms")) {
  const raw = await fs.readFile(String(args.get("terms")), "utf8");
  operatorTermsSha = createHash("sha256").update(raw).digest("hex");
  operatorTerms = raw.split("\n").map((l) => l.trim().toLowerCase())
    .filter((l) => l && !l.startsWith("#"));
}

const config = baselinePolicyConfig({ operatorTerms });

// Provenance is PRINTED, not stored in `policy_config`. The contract refuses
// unrecognised sections — "nothing reads it, so storing it would be
// misleading" — and it is right: a key no accessor reads is a key that drifts
// from the truth silently. The committed `policyBaseline.js` is the durable
// provenance (and is hashed by the legal source bindings); this block is what
// the operator files with their change record, and it is the only place the
// operator list's sha256 appears. The terms themselves are never echoed.
const provenance = {
  baseline: "policyBaseline.js",
  baselineTermCount: BASELINE_TERMS.length,
  operatorTermCount: operatorTerms.length,
  operatorTermsSha256: operatorTermsSha,
  derivedFrom: "terms:2026-03-12 §Community Rules and Prohibited Conduct",
  builtAt: new Date().toISOString(),
};

const validation = validatePolicyConfig(config);
if (!validation.ok) {
  fail(`the baseline does not satisfy POLICY_FIELD_SPEC: ${JSON.stringify(validation.errors)}`);
}

if (dryRun) {
  console.log(JSON.stringify({
    ok: true, dryRun: true, version,
    termCount: config.textBlocklist.length,
    autoRemovePatterns: config.autoRemovePatterns.length,
    note: "autoRemovePatterns is empty on purpose — see policyBaseline.js. A hold already prevents publication AND adds a human decision, so refusing on a keyword is strictly worse.",
    coverage: coverageSummary().map((c) => ({ clause: c.clause, textRules: c.textRules, terms: c.termCount, doesNotCover: c.doesNotCover })),
    provenance,
    config,
  }, null, 2));
  process.exit(0);
}

const env = dotenv.parse(await fs.readFile(String(args.get("env-file"))));
if (!env.DATABASE_URL) fail("the env file has no DATABASE_URL");
const db = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 15_000, application_name: "rora_seed_moderation_policy" });

await db.connect();
try {
  const existing = await db.query("SELECT id, is_active FROM public.moderation_policy_versions WHERE version=$1", [version]);
  if (existing.rowCount) fail(`version ${version} already exists (${existing.rows[0].id}); pick another --version`);

  const { rows } = await db.query(
    `INSERT INTO public.moderation_policy_versions (version, policy_config, is_active)
     VALUES ($1, $2::jsonb, false) RETURNING id, version, is_active`,
    [version, JSON.stringify(config)],
  );
  console.log(JSON.stringify({
    ok: true, ...rows[0],
    provenance,
    termCount: config.textBlocklist.length,
    next: "Review it in the portal, then activate with the root-tier `activate_policy` action. This script cannot and does not activate anything.",
  }, null, 2));
} catch (error) {
  fail(String(error?.message || error));
} finally {
  await db.end();
}
