// PLATFORM-SWEEP release 2.2 D-066 calls that a READ ONLY transaction refuses (row locks or UPDATE/DELETE statements),
// from release 2 tools/d066-rw.mjs: ONE transaction, ALWAYS ROLLED BACK, the call made as the named runtime role.
// A precheck runs as the session user (postgres) before the call and the same query again after it (RESET ROLE), so
// "writes nothing" is shown inside the transaction, not only by the rollback. Prints names, counts and the call's answer.
//   node d066-rw22.mjs <case>     case: 23-claim | 24-tick
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release22/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const CASES = {
  "23-claim": {
    role: "rora_media_worker",
    state: "SELECT (SELECT count(*)::int FROM public.media_prescreen_jobs) AS jobs",
    call: "SELECT count(*)::int AS rows FROM public.claim_media_prescreen_v1('release22-verify', 1, NULL::text[])",
    pass: (r) => r[0].rows === 0,
  },
  // Release 2's precedent (migration 20): this session's postgres cannot SET ROLE rora_media_worker (membership without
  // SET), so the worker's EXECUTE is proven in the catalog (verify-mig22 23) and the call itself runs as service_role.
  "23-claim-svc": {
    role: "service_role",
    state: "SELECT (SELECT count(*)::int FROM public.media_prescreen_jobs) AS jobs",
    call: "SELECT count(*)::int AS rows FROM public.claim_media_prescreen_v1('release22-verify', 1, NULL::text[])",
    pass: (r) => r[0].rows === 0,
  },
  "24-tick": {
    role: "service_role",
    state: `SELECT (SELECT row_to_json(c)::text FROM public.media_recheck_control c) AS control,
                   (SELECT count(*)::int FROM public.media_recheck_items) AS items, (SELECT count(*)::int FROM public.media_recheck_mode_log) AS mode_log,
                   (SELECT count(*)::int FROM public.media_object_withholds) AS withholds, (SELECT count(*)::int FROM public.media_object_withhold_events) AS events`,
    call: "SELECT public.media_recheck_tick_v1(ARRAY['release22-verify'], 'release22-verify') AS v",
    pass: (r) => JSON.stringify(r[0].v) === JSON.stringify({ mode: "off" }),
  },
};
const name = process.argv[2]; const k = CASES[name]; if (!k) throw new Error("unknown case");
const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const c = new pg.Client({ connectionString: env.DATABASE_URL, application_name: "rora-release22-verify-rw" });
await c.connect();
const out = { at: new Date().toISOString(), case: name, role: k.role, rolledBack: false };
try {
  await c.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  await c.query("SET LOCAL lock_timeout = '5s'"); await c.query("SET LOCAL statement_timeout = '30s'");
  out.session = (await c.query("SELECT current_user u")).rows[0].u;
  out.before = (await c.query(k.state)).rows[0];
  await c.query(`SET LOCAL ROLE ${k.role}`);
  out.as = (await c.query("SELECT current_user u")).rows[0].u;
  try { out.result = (await c.query(k.call)).rows; } catch (e) { out.error = { code: e.code, message: String(e.message).slice(0, 200) }; }
  await c.query("RESET ROLE");
  out.after = (await c.query(k.state)).rows[0];
  out.unchanged = JSON.stringify(out.before) === JSON.stringify(out.after);
  out.pass = !out.error && out.as === k.role && k.pass(out.result) && out.unchanged;
} finally { await c.query("ROLLBACK"); out.rolledBack = true; await c.end(); }
fs.mkdirSync("/home/iamnaym0ri/rora-ps-release22/apply", { recursive: true });
fs.writeFileSync(`/home/iamnaym0ri/rora-ps-release22/apply/d066-${name}.json`, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out));
process.exitCode = out.pass ? 0 : 1;
