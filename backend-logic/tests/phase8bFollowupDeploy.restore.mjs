/**
 * Phase 8B follow-up: the DEPLOY rehearsal of the four new migrations
 * together, in deploy order, on one fresh clone of the current-schema proof
 * environment (production's schema; tests/helpers/currentSchemaProofDatabase.mjs).
 * Each migration has its own behavioural proof; this one proves the set:
 *
 *   1. the clone at production's state (the same four round 3 migrations the
 *      individual proofs apply, plus the push protocol migration);
 *   2. apply in deploy order, each twice:
 *        TRACK_B_2026-10-03_push_binding_confirmation.sql
 *        TRACK_B_2026-10-03_enforced_classification_writer.sql
 *        TRACK_B_2026-10-03_publication_gate_edits.sql
 *        TRACK_B_2026-10-03_message_commit_order.sql
 *      and the catalog after it: the column, the two rora_posts triggers side
 *      by side, the functions, their grants, and that re-applying is a no-op;
 *   3. both rora_posts triggers on one write: an author's metadata edit that
 *      carries a hold and tries to drop an enforced classification keeps the
 *      classification and holds the post;
 *   4. roll back in reverse order: the catalog returns to step 1's exactly
 *      (every function md5, trigger and column), then re-apply.
 *
 *   sg docker -c "node tests/phase8bFollowupDeploy.restore.mjs --state=/abs/state.json [--out=/abs/receipt.json] [--keep]"
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { clone } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DATABASE = "p8f_deploy_rehearsal";
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-followup-server-2026-10-03-evidence/deploy-rehearsal.json", import.meta.url));
const sqlText = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const PRODUCTION_STATE = [
  "TRACK_B_2026-10-02_push_protocol_v2.sql",
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  "TRACK_B_2026-10-03_media_byte_authority_closure.sql",
  "TRACK_B_2026-10-03_ban_hides_content.sql",
];
const DEPLOY = [
  ["TRACK_B_2026-10-03_push_binding_confirmation.sql", "TRACK_B_2026-10-03_push_binding_confirmation.rollback.sql"],
  ["TRACK_B_2026-10-03_enforced_classification_writer.sql", "TRACK_B_2026-10-03_enforced_classification_writer.rollback.sql"],
  ["TRACK_B_2026-10-03_publication_gate_edits.sql", "TRACK_B_2026-10-03_publication_gate_edits.rollback.sql"],
  ["TRACK_B_2026-10-03_message_commit_order.sql", "TRACK_B_2026-10-03_message_commit_order.rollback.sql"],
];

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psql = (sql) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sql);
const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current,
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })),
  deploy: DEPLOY.map(([file, rollback]) => ({ file, sha256: sha256(sqlText(file)), rollback, rollbackSha256: sha256(sqlText(rollback)) })),
  steps: [],
};
let db;
async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
    console.log(JSON.stringify({ step: name, pass: true, ms: Date.now() - started }));
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 600) });
    throw error;
  }
}
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

/** Everything the three migrations touch, as a comparable fingerprint. */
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

try {
  let baseline;
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    for (const file of PRODUCTION_STATE) psql(sqlText(file));
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: "p8f_deploy_rehearsal" });
    await db.connect();
    baseline = await catalog();
    return { template: cloned.template, catalog: baseline };
  });

  let applied;
  await step("apply_in_deploy_order_twice", async () => {
    const timings = [];
    for (const [file] of DEPLOY) {
      const started = Date.now();
      psql(sqlText(file));
      const first = await catalog();
      psql(sqlText(file));
      assert.deepEqual(await catalog(), first, `${file}: re-applying is a no-op`);
      timings.push({ file, firstApplyAndCheckMs: Date.now() - started });
    }
    applied = await catalog();
    const names = applied.triggers.map((t) => t.split(":")[0]);
    assert.ok(names.includes("rora_posts.rora_posts_enforced_classification"), "the classification guard is installed");
    assert.ok(names.includes("rora_posts.rora_posts_publication_edit_hold"), "the edit hold is installed");
    assert.ok(names.includes("main_messages.thread_commit_order"), "Main messages are stamped in commit order");
    assert.ok(names.includes("dm_messages.a_thread_commit_order"), "Verse DMs are stamped in commit order");
    assert.ok(applied.columns.some((c) => c.column_name === "binding_confirmed_at" && c.column_default === "now()"));
    assert.ok(applied.indexes.includes("push_installations_unconfirmed_idx"));
    const grants = await one(`SELECT
      has_function_privilege('anon', 'public.push_settle_unconfirmed_bindings_v1(integer,integer)', 'EXECUTE') settle_anon,
      has_function_privilege('service_role', 'public.push_settle_unconfirmed_bindings_v1(integer,integer)', 'EXECUTE') settle_service,
      has_function_privilege('anon', 'public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)', 'EXECUTE') classify_anon,
      has_function_privilege('service_role', 'public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)', 'EXECUTE') classify_service`);
    assert.deepEqual(grants, { settle_anon: false, settle_service: true, classify_anon: false, classify_service: true });
    return { timings, catalog: applied, grants };
  });

  await step("both_post_triggers_on_one_write", async () => {
    await db.query("BEGIN");
    try {
      const user = await one(`INSERT INTO rora (id, username, name, email, password, birth_date)
        VALUES (99901, 'p8f-deploy-rehearsal', 'P8F deploy rehearsal', 'p8f-deploy@rehearsal.invalid', 'synthetic', '1990-01-01') RETURNING id`);
      const post = await one(`INSERT INTO rora_posts (id, user_id, post_type, visibility, scope, metadata, media)
        VALUES (99990001, $1, 'post', 'public', 'shell', jsonb_build_object('contentClassification', 'mature'), '[]'::jsonb)
        RETURNING metadata`, [user.id]);
      const insertStripped = !(post.metadata && Object.prototype.hasOwnProperty.call(post.metadata, "contentClassification"));
      // The moderation writer's path: mark the transaction, then write.
      await db.query("SELECT set_config('rora.enforced_classification_writer', 'moderation', true)");
      await db.query(`UPDATE rora_posts SET metadata = metadata || '{"contentClassification":"mature"}'::jsonb WHERE id = 99990001`);
      await db.query("SELECT set_config('rora.enforced_classification_writer', '', true)");
      await db.query(`INSERT INTO moderation_subject_state (subject_type, subject_id, origin_architecture, owner_user_id, visibility_state, decision_state, reason_codes, metadata)
        VALUES ('post', '99990001', 'main', $1, 'visible', 'clean', '[]'::jsonb, '{}'::jsonb)`, [user.id]);
      // An author's edit: a new metadata object without the classification, carrying a hold block.
      await db.query(`UPDATE rora_posts SET metadata = '{"caption":"edited","moderationGate":{"hold":true,"holdReason":"awaiting_human_review","reasonCodes":["text_hit"]}}'::jsonb WHERE id = 99990001`);
      const after = await one("SELECT metadata FROM rora_posts WHERE id = 99990001");
      const stateRow = await one("SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_type = 'post' AND subject_id = '99990001'");
      const observed = { insertStripped, classificationKept: after.metadata?.contentClassification ?? null, gateStored: Boolean(after.metadata?.moderationGate), state: stateRow };
      assert.equal(observed.insertStripped, true, "a non-moderation insert cannot carry an enforced classification");
      assert.equal(observed.classificationKept, "mature", "an author edit cannot drop it");
      assert.deepEqual(observed.state, { visibility_state: "soft_hidden", decision_state: "pending_review" }, "the edit is held");
      return observed;
    } finally {
      await db.query("ROLLBACK");
    }
  });

  await step("rollback_in_reverse_order_restores_production", async () => {
    for (const [, rollback] of [...DEPLOY].reverse()) psql(sqlText(rollback));
    const after = await catalog();
    assert.deepEqual(after, baseline, "the catalog is production's again");
    return { equalsBaseline: true };
  });

  await step("reapply_after_rollback", async () => {
    for (const [file] of DEPLOY) psql(sqlText(file));
    assert.deepEqual(await catalog(), applied);
    return { equalsFirstApply: true };
  });
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  receipt.error = String(error?.message || error).slice(0, 800);
  console.error(JSON.stringify({ result: "FAIL", error: receipt.error }));
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, receipt: OUT }));
  process.exit(process.exitCode || 0);
}
