// Phase 8B follow-up: apply the four rehearsed migrations to production, in deploy order.
// Brief (parking2 §6): rehearsed migrations, deployed outside the phone window, by the lead.
// Refuses unless production's catalog fingerprint equals the rehearsal clone's starting point
// (tests/phase8bFollowupDeploy.restore.mjs, deploy-rehearsal.json), and checks the result
// against the rehearsal's applied fingerprint. Prints catalog facts, md5s, counts and timings
// only (no tokens, rows of people's data, installation ids or session keys).
//   node --env-file=<backend .env> applyFollowupMigrations.mjs --repo=<worktree> --ref=<commit> --evidence=<dir> [--dry-run]
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/package.json");
const pg = require("pg");
const { createClient } = require("@supabase/supabase-js");

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)]; }));
const DEPLOY = [
  "backend-logic/scripts/sql/TRACK_B_2026-10-03_push_binding_confirmation.sql",
  "backend-logic/scripts/sql/TRACK_B_2026-10-03_enforced_classification_writer.sql",
  "backend-logic/scripts/sql/TRACK_B_2026-10-03_publication_gate_edits.sql",
  "backend-logic/scripts/sql/TRACK_B_2026-10-03_message_commit_order.sql",
];
const REHEARSAL = "docs/reports/phase8b-followup-server-2026-10-03-evidence/deploy-rehearsal.json";
const out = (o) => console.log(JSON.stringify(o));
const receipt = { at: new Date().toISOString(), ref: opts.ref, steps: [] };
const step = (name, data = {}) => { receipt.steps.push({ name, at: new Date().toISOString(), ...data }); out({ step: name, ...data }); };
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const read = (file) => {
  const committed = execFileSync("git", ["-C", opts.repo, "show", `${opts.ref}:${file}`], { encoding: "utf8" });
  if (committed !== fs.readFileSync(`${opts.repo}/${file}`, "utf8")) throw new Error(`${file} differs from ${opts.ref}`);
  return committed;
};
const files = DEPLOY.map((file) => ({ file, sql: read(file) }));
const rehearsal = JSON.parse(read(REHEARSAL));
const rehearsed = Object.fromEntries(rehearsal.deploy.map((d) => [d.file, d.sha256]));
for (const { file, sql } of files) {
  const name = file.split("/").pop();
  if (rehearsed[name] !== sha256(sql)) throw new Error(`${name} is not the file the deploy rehearsal applied`);
}
const baseline = rehearsal.steps.find((s) => s.name === "fresh_clone_at_production_state").catalog;
const applied = rehearsal.steps.find((s) => s.name === "apply_in_deploy_order_twice").catalog;
step("files", { files: files.map(({ file, sql }) => ({ file: file.split("/").pop(), sha256: sha256(sql) })), rehearsalAt: rehearsal.at });

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_p8f_followup_migrations" });
await db.connect();
// The rehearsal's own fingerprint query (tests/phase8bFollowupDeploy.restore.mjs, catalog()).
async function catalog() {
  const fns = (await db.query(`SELECT p.oid::regprocedure::text sig, md5(pg_get_functiondef(p.oid)) m
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = ANY($1::text[]) ORDER BY 1`,
  [["push_settle_unconfirmed_bindings_v1", "guard_enforced_classification_v1", "set_post_content_classification_v1",
    "rora_publication_gate_auto_releasable_v1", "rora_post_publication_edit_hold_v1", "mutate_reader_work_v1",
    "rora_post_publication_hold_v1", "message_commit_order_v1"]])).rows;
  const triggers = (await db.query(`SELECT tgrelid::regclass::text || '.' || tgname tgname, pg_get_triggerdef(oid) def FROM pg_trigger
     WHERE tgrelid = ANY(ARRAY['public.rora_posts'::regclass, 'public.main_messages'::regclass, 'public.dm_messages'::regclass]) AND NOT tgisinternal ORDER BY 1`)).rows;
  const columns = (await db.query(`SELECT column_name, column_default FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'push_installations' ORDER BY ordinal_position`)).rows;
  const indexes = (await db.query(`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'push_installations' ORDER BY 1`)).rows.map((r) => r.indexname);
  return { functions: Object.fromEntries(fns.map((f) => [f.sig, f.m])), triggers: triggers.map((t) => `${t.tgname}: ${t.def}`), columns, indexes };
}
const diff = (a, b) => {
  const found = [];
  for (const k of new Set([...Object.keys(a.functions), ...Object.keys(b.functions)])) if (a.functions[k] !== b.functions[k]) found.push(`function ${k}`);
  const ta = new Set(a.triggers), tb = new Set(b.triggers);
  for (const t of ta) if (!tb.has(t)) found.push(`trigger only in production: ${t.split(":")[0]}`);
  for (const t of tb) if (!ta.has(t)) found.push(`trigger only in rehearsal: ${t.split(":")[0]}`);
  if (JSON.stringify(a.columns) !== JSON.stringify(b.columns)) found.push("push_installations columns");
  if (JSON.stringify(a.indexes) !== JSON.stringify(b.indexes)) found.push("push_installations indexes");
  return found;
};

try {
  const pre = await db.query(`select current_user, pg_is_in_recovery() replica,
    (select count(*)::int from pg_stat_activity where state <> 'idle' and xact_start < now() - interval '1 minute' and backend_type = 'client backend') long_xacts`);
  const before = await catalog();
  const mismatch = diff(before, baseline);
  step("preflight", { ...pre.rows[0], equalsRehearsalBaseline: mismatch.length === 0, mismatch });
  if (pre.rows[0].replica || mismatch.length) throw new Error("preflight refused: production is not the rehearsal's starting point");
  fs.writeFileSync(`${opts.evidence}/followup-migrations-production-before.json`, JSON.stringify({ at: new Date().toISOString(), catalog: before }, null, 1) + "\n");
  if (opts["dry-run"]) { step("dry_run_stop"); await db.end(); process.exit(0); }

  for (const { file, sql } of files) {
    const started = Date.now();
    await db.query(sql);
    step("applied", { file: file.split("/").pop(), ms: Date.now() - started });
  }
  const after = await catalog();
  const residual = diff(after, applied);
  step("catalog_after", { equalsRehearsalApplied: residual.length === 0, residual });
  fs.writeFileSync(`${opts.evidence}/followup-migrations-production-after.json`, JSON.stringify({ at: new Date().toISOString(), catalog: after }, null, 1) + "\n");

  const counts = (await db.query(`select count(*)::int rows, count(*) filter (where user_id is not null)::int attached,
      count(*) filter (where binding_confirmed_at is null and user_id is not null)::int unconfirmed from push_installations`)).rows[0];
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  let col = await supabase.from("push_installations").select("binding_confirmed_at").limit(1);
  for (let i = 0; col.error && i < 10; i += 1) { await new Promise((r) => setTimeout(r, 1000)); col = await supabase.from("push_installations").select("binding_confirmed_at").limit(1); }
  const settle = await supabase.rpc("push_settle_unconfirmed_bindings_v1", { p_min_age_seconds: 120, p_limit: 200 });
  step("runtime_identity", { counts, columnReadable: !col.error, readError: col.error?.code ?? null, settle: settle.data ?? null, settleError: settle.error?.code ?? null });
} catch (error) {
  step("error", { message: String(error?.message || error).slice(0, 300), code: error?.code || null });
  process.exitCode = 1;
} finally {
  fs.writeFileSync(`${opts.evidence}/followup-migrations-production-receipt.json`, JSON.stringify(receipt, null, 1) + "\n");
  await db.end().catch(() => {});
}
