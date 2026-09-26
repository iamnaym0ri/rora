#!/usr/bin/env node
// THE CLEAN-ROOM RUN — build the candidate from nothing, then run every proof.
//
//   node scripts/verifyPhase75Clean.mjs --point=/abs/point.dump --roles=/abs/roles.sql \
//     --grants=/abs/grants-fixture.sql --fixture=/abs/proof-environment-fixture.sql \
//     [--state=/abs/private/state.json] [--out=/abs/clean-run.json] [--keep]
//
// WHY THIS EXISTS. Phase 7.5 reported 9/9 for the deletion worker and then, on
// a candidate rebuilt from scratch, got 8/9 — the difference being state its own
// earlier runs had left behind. A proof that only passes on a machine that has
// already run it is not a proof, and a summary carrying two numbers does not say
// which one is the delivered state.
//
// So this tears the environment down, builds it back up in one pass, and runs
// everything against it in a fixed order. Whatever it prints IS the result.
// Nothing here is hand-repaired between steps; if a step needs a fixture, that
// fixture is a file, applied here, and readable.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BL = path.resolve(HERE, "..");
const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));
const need = (k) => { const v = args.get(k); if (!v) { console.error(`--${k} is required`); process.exit(1); } return String(v); };
const POINT = need("point");
const ROLES = need("roles");
const GRANTS = need("grants");
const FIXTURE = need("fixture");
const STATE = String(args.get("state") || path.join(path.dirname(POINT), "state.json"));

const docker = (a, o = {}) => execFileSync("docker", a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20, ...o });
const run = (cmd, argv, env = {}) => spawnSync(cmd, argv, {
  cwd: BL, encoding: "utf8", timeout: 1_800_000,
  env: { ...process.env, ...env },
});

// Every step's whole stdout+stderr goes to a file, always. Twice now a failure
// here has cost a ten-minute rebuild just to see the message, because the run
// kept only the fragment a regex matched — and one of those fragments turned out
// to be a recorded check detail rather than the error that actually stopped it.
const LOGS = String(args.get("logs") || path.join(path.dirname(STATE), "clean-run-logs"));
mkdirSync(LOGS, { recursive: true });
const slug = (s) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
const record = (name, r) => {
  const out = `${r.stdout || ""}${r.stderr || ""}`;
  writeFileSync(path.join(LOGS, `${slug(name)}.log`), `exit=${r.status}\n\n${out}`);
  return out;
};

const steps = [];
const note = (name, ok, detail) => { steps.push({ name, ok, detail }); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); };

// ── 1. Tear down whatever is there ─────────────────────────────────────────
let previous = null;
try { previous = JSON.parse(readFileSync(STATE, "utf8")).name; } catch { /* no prior state */ }
if (previous) {
  for (const line of docker(["ps", "-aq", "--filter", `name=${previous}`]).split("\n").filter(Boolean)) {
    try { docker(["rm", "-f", line]); } catch { /* gone */ }
  }
  try { docker(["network", "rm", previous]); } catch { /* gone */ }
}
console.log("\ntorn down; building from the recovery point\n");

// ── 2. Build ───────────────────────────────────────────────────────────────
let built = run(process.execPath, [path.join(HERE, "buildPhase75Candidate.mjs"),
  `--point=${POINT}`, `--roles=${ROLES}`, `--grants=${GRANTS}`, `--state=${STATE}`]);
if (built.status !== 0) { console.error(built.stderr?.slice(-1500)); process.exit(1); }
const state = JSON.parse(readFileSync(STATE, "utf8"));
note("candidate built from the recovery point", true, `${state.baseTables} base tables`);

const psql = (sql) => docker(["exec", "-i", state.name, "psql", "-X", "-U", "supabase_admin", "-d", state.database, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql });
const query = (sql) => docker(["exec", "-i", state.name, "psql", "-X", "-U", "supabase_admin", "-d", state.database, "-At", "-c", sql]).trim();

// ── 3. The legal catalog, the sealed phase, THEN the fixture ───────────────
//
// ORDER MATTERS, and getting it wrong is how this first ran 10/12. The fixture
// ends in `GRANT ... ON ALL TABLES/FUNCTIONS IN SCHEMA ...`, and `ON ALL` means
// "everything that exists right now" — it is not a standing rule. Applied
// before the sealed phase, every function that phase creates is left ungranted,
// and the lifecycle proof dies on `permission denied`. The fixture goes last.
try { psql(readFileSync(path.join(HERE, "sql", "2026-09-06_legal_catalog_seed.sql"), "utf8")); note("legal catalog seeded", true, `${query("select count(*) from legal_current_documents")} current pair`); }
catch (error) { note("legal catalog seeded", false, String(error.stderr || error.message).slice(-300)); }

// The sealed phase, which `accountLifecycleWorker.pgproof.mjs` is written for.
{
  const r = run(process.execPath, [path.join(HERE, "protectedDataMigrations.mjs"), "apply", "--allow-any-target", "--phase=sealed"],
    { DATABASE_URL: state.connectionString });
  note("sealed phase applied", r.status === 0, r.status === 0 ? "save_user_v2 present" : String(r.stderr || "").slice(-200));
}

// Everything the recovery point does not carry: the ACLs it was restored
// without, and four configuration singletons whose absence each fails pointing
// somewhere else. All of it is one readable file.
try { psql(readFileSync(FIXTURE, "utf8")); note("proof-environment fixture applied", true, "ACLs and configuration singletons, after every migration"); }
catch (error) { note("proof-environment fixture applied", false, String(error.stderr || error.message).slice(-300)); }

// ── 4. Serve it ────────────────────────────────────────────────────────────
{
  const r = run(process.execPath, [path.join(HERE, "servePhase75Candidate.mjs"), `--state=${STATE}`]);
  note("PostgREST, storage-api and the edge proxy up", r.status === 0, r.status === 0 ? JSON.parse(readFileSync(STATE, "utf8")).supabaseUrl : String(r.stderr || "").slice(-200));
}
// `accountLifecycleWorker.pgproof.mjs` expects `databases.sealed`.
{
  const s = JSON.parse(readFileSync(STATE, "utf8"));
  s.databases = { sealed: s.database, current: s.database };
  writeFileSync(STATE, JSON.stringify(s, null, 2) + "\n", { mode: 0o600 });
}

// ── 5. Every proof, in order, against that one candidate ───────────────────
const CS = state.connectionString;
const proofs = [
  ["manifest census (6/6)", [path.join(BL, "tests/accountDeletionManifest.pgproof.mjs")], { RORA_PROOF_DATABASE_URL: CS }, /6\/6 live checks passed/],
  ["child-safety escalation", ["--test", path.join(BL, "tests/childSafetyEscalation.pgproof.mjs")], { RORA_PROOF_DATABASE_URL: CS }, /# fail 0|fail 0/],
  ["combined deletion candidate", ["--test", path.join(BL, "tests/combinedDeletionCandidate.pgproof.mjs")], { RORA_PROOF_DATABASE_URL: CS }, /fail 0/],
  ["publication gate (trigger)", ["--test", path.join(BL, "tests/publicationGate.pgproof.mjs")], {}, /fail 0/],
  ["seed_asset reports", ["--test", path.join(BL, "tests/seedAssetReports.pgproof.mjs")], {}, /fail 0/],
];
for (const [name, argv, env, ok] of proofs) {
  const r = run(process.execPath, argv, env);
  const out = record(name, r);
  note(name, r.status === 0 && ok.test(out), (out.match(/(\d+\/\d+ live checks passed|# pass \d+|pass \d+)/) || [])[0] || "");
}

// ── The two worker runs, and the order between them is load-bearing ────────
//
// Media invalidation is GLOBAL: `runMediaInvalidation` processes every pending
// removal and throws if one cannot complete, so `media_removal_checkpoint_v1`
// then fails for EVERY account. `deletionWorkerRun` deliberately ENDS with a
// held object still outstanding — that is its fail-closed case — so anything
// needing a clean media checkpoint has to run before it, not after.
{
  const name = "lifecycle worker (object bytes removed)";
  const r = run(process.execPath, [path.join(BL, "tests/accountLifecycleWorker.pgproof.mjs"), `--state=${STATE}`]);
  const out = record(name, r);
  const why = (out.match(/\d+\/\d+ [a-z ]*checks? passed/) || [])[0]
    || (out.match(/^\s*(?:error|Error):\s*(.+)$/m) || [])[1]
    || String(r.stderr || "").slice(0, 200);
  note(name, r.status === 0, why);
}

{
  const name = "deletion worker (JavaScript, end to end)";
  const r = run(process.execPath, [path.join(BL, "tests/deletionWorkerRun.pgproof.mjs"), `--state=${STATE}`]);
  const out = record(name, r);
  note(name, r.status === 0, (out.match(/\d+\/\d+ worker checks passed/) || [])[0] || String(r.stderr || "").slice(-200));
}

const failed = steps.filter((s) => !s.ok);
const summary = { ranAt: new Date().toISOString(), candidate: state.database, baseTables: state.baseTables, steps, failed: failed.length };
if (args.get("out")) writeFileSync(String(args.get("out")), JSON.stringify(summary, null, 2) + "\n");
console.log(`\n${steps.length - failed.length}/${steps.length} clean-room steps passed`);
console.log(`full output of every step: ${LOGS}`);

if (!args.has("keep")) {
  for (const line of docker(["ps", "-aq", "--filter", `name=${state.name}`]).split("\n").filter(Boolean)) {
    try { docker(["rm", "-f", line]); } catch { /* gone */ }
  }
  try { docker(["network", "rm", state.name]); } catch { /* gone */ }
  console.log("candidate torn down (pass --keep to leave it running)");
}
process.exit(failed.length ? 1 : 0);
