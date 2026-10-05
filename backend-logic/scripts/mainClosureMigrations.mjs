// Rehearse, preflight, apply and verify ONLY the two Main closure migrations.
// Rehearsal uses a disposable configuration-only clone; live apply requires its
// exact baseline catalog and exact SQL hashes. Never changes environment values.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { clone } from "../tests/helpers/currentSchemaProofDatabase.mjs";
import { createClient } from "@supabase/supabase-js";

const [mode, ...args] = process.argv.slice(2);
const options = Object.fromEntries(args.map(a => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
assert.ok(["rehearse", "preflight", "apply", "verify"].includes(mode), "mode required");
assert.ok(options.output?.startsWith("/"), "absolute --output required");
const files = ["TRACK_B_2026-10-05_recipe_publication", "TRACK_B_2026-10-05_reviewed_post_decisions"];
const sql = (name, rollback = false) => readFileSync(new URL(`./sql/${name}${rollback ? ".rollback" : ""}.sql`, import.meta.url), "utf8");
const sha = value => createHash("sha256").update(value).digest("hex");
const manifest = files.map(name => ({ name, sha256: sha(sql(name)), rollbackSha256: sha(sql(name, true)) }));
const names = ["mutate_showcase_work_v1", "showcase_wall_summary_v1", "post_review_version_v1",
  "get_post_moderation_review_v1", "decide_reviewed_post_v1", "set_post_content_classification_v1",
  "rora_post_publication_edit_hold_v1", "guard_enforced_classification_v1"];
const receipt = { at: new Date().toISOString(), mode, manifest, steps: [] };
let db;
async function step(name, run) {
  const start = Date.now();
  try { const result = await run(); receipt.steps.push({ name, pass: true, ms: Date.now() - start, ...result }); }
  catch (error) { receipt.steps.push({ name, pass: false, code: error.code || "assertion_failed" }); throw error; }
  process.stdout.write(`${JSON.stringify({ step: name, pass: true })}\n`);
}
function transactionBody(name) {
  const source = sql(name);
  assert.equal((source.match(/^BEGIN;$/gm) || []).length, 1);
  assert.equal((source.match(/^COMMIT;$/gm) || []).length, 1);
  return source.replace(/^BEGIN;$/m, "").replace(/^COMMIT;$/m, "");
}
async function applyBundle({ failBeforeCommit = false, expected } = {}) {
  await db.query("BEGIN");
  try {
    for (const name of files) await db.query(transactionBody(name));
    if (expected) assert.deepEqual(await catalog(), expected);
    await assertGrants();
    if (failBeforeCommit) await db.query("SELECT 1 / 0");
    await db.query("COMMIT");
  } catch (error) { await db.query("ROLLBACK"); throw error; }
}
async function catalog() {
  const functions = (await db.query(`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,
    p.prosecdef security_definer,p.proconfig config,p.proacl::text acl,pg_get_userbyid(p.proowner) owner
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1::text[]) ORDER BY 1`, [names])).rows;
  const triggers = (await db.query(`SELECT tgrelid::regclass::text relation,tgname,pg_get_triggerdef(oid) definition
    FROM pg_trigger WHERE tgrelid=ANY(ARRAY['public.rora_posts'::regclass,'public.moderation_subject_state'::regclass,
    'public.privilege_audit_log'::regclass]) AND NOT tgisinternal ORDER BY 1,2`)).rows;
  return { functions, triggers };
}
async function assertGrants() {
  const rows = (await db.query(`SELECT p.oid::regprocedure::text signature,
    has_function_privilege('anon',p.oid,'EXECUTE') anon,
    has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
    has_function_privilege('service_role',p.oid,'EXECUTE') service_role
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
    AND p.proname=ANY($1::text[]) ORDER BY 1`, [["get_post_moderation_review_v1", "decide_reviewed_post_v1"]])).rows;
  assert.equal(rows.length, 2);
  for (const r of rows) { assert.equal(r.anon, false); assert.equal(r.authenticated, false); assert.equal(r.service_role, true); }
  return { rows };
}
async function integratedGateDecision() {
  // Synthetic rows, transaction rolled back even on failure. No live mode can
  // enter this test. It covers interactions beyond each helper's own proof.
  assert.equal(mode, "rehearse");
  await db.query("BEGIN");
  try {
    const actor = randomUUID(), session = randomUUID(), user = 8800000, post = 8800001;
    await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES($1,'main-deploy-proof','Main deploy proof','main-deploy@example.invalid','synthetic','1990-01-01')", [user]);
    await db.query("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier) VALUES($1,'main-deploy-root','synthetic','synthetic','root')", [actor]);
    await db.query("INSERT INTO privileged_sessions(id,account_id,session_token_hash,tier_at_creation,expires_at) VALUES($1,$2,'synthetic','root',now()+interval '1 hour')", [session, actor]);
    await db.query("INSERT INTO rora_posts(id,user_id,post_type,text_content,visibility,scope,metadata,media) VALUES($1,$2,'post','synthetic review','public','shell','{}','[]')", [post, user]);
    await db.query("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state) VALUES('post',$1,'main',$2,'soft_hidden','pending_review')", [String(post), user]);
    const get = async () => (await db.query("SELECT get_post_moderation_review_v1($1) value", [post])).rows[0].value;
    const old = await get();
    await db.query("SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4)", [post, old.reviewVersion, actor, session]);
    const reviewed = await get();
    const gate = { hold: true, holdReason: "text_review", reasonCodes: ["synthetic_review"], checks: { sourceRevision: "new-recipe-metadata" } };
    await db.query("UPDATE rora_posts SET metadata=jsonb_build_object('showcase',jsonb_build_object('title','new unreviewed title'),'moderationGate',$2::jsonb) WHERE id=$1", [post, JSON.stringify(gate)]);
    const held = await get();
    assert.equal(held.modState.visibility_state, "soft_hidden");
    assert.equal(held.modState.decision_state, "pending_review");
    assert.equal(held.modState.actioned_by, null);
    assert.notEqual(held.reviewVersion, reviewed.reviewVersion);
    await db.query("SAVEPOINT stale_approval");
    await assert.rejects(db.query("SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4)", [post, reviewed.reviewVersion, actor, session]), /review_conflict/);
    await db.query("ROLLBACK TO SAVEPOINT stale_approval");
    await db.query("SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4)", [post, held.reviewVersion, actor, session]);
    assert.equal((await get()).modState.visibility_state, "visible");
    const audit = (await db.query("SELECT count(*)::int n FROM privilege_audit_log WHERE target_id=$1 AND action_type='content_cleared'", [`post:${post}`])).rows[0];
    assert.equal(audit.n, 2);
    return { checks: ["current_approval", "metadata_edit_reholds", "stale_approval_refused", "reviewed_edit_approval", "atomic_audits"] };
  } finally { await db.query("ROLLBACK"); }
}
try {
  if (mode === "rehearse") {
    assert.ok(options.state?.startsWith("/"), "private --state required");
    const state = JSON.parse(readFileSync(options.state, "utf8"));
    const database = "main_closure_deploy";
    await clone({ state: options.state, template: "current", database });
    db = new pg.Client({ host: state.host, user: "postgres", database }); await db.connect();
    receipt.baseline = await catalog();
    await step("apply_both_twice", async () => {
      for (const name of files) {
        await db.query(sql(name)); const first = await catalog();
        await db.query(sql(name)); assert.deepEqual(await catalog(), first);
      }
      receipt.applied = await catalog(); return { functions: receipt.applied.functions.length };
    });
    await step("service_role_only_new_rpcs", assertGrants);
    await step("combined_metadata_and_decision_behavior", integratedGateDecision);
    await step("rollback_exact_baseline_and_reapply", async () => {
      for (const name of [...files].reverse()) await db.query(sql(name, true));
      assert.deepEqual(await catalog(), receipt.baseline);
      await assert.rejects(applyBundle({ failBeforeCommit: true }), /division by zero/);
      assert.deepEqual(await catalog(), receipt.baseline);
      await applyBundle({ expected: receipt.applied });
      assert.deepEqual(await catalog(), receipt.applied);
      return { atomicFailureRestoresBaseline: true, productionBundlePathVerified: true };
    });
  } else {
    assert.ok(options.rehearsal?.startsWith("/"), "--rehearsal required");
    const rehearsal = JSON.parse(readFileSync(options.rehearsal, "utf8"));
    assert.equal(rehearsal.mode, "rehearse"); assert.ok(rehearsal.complete);
    assert.deepEqual(manifest, rehearsal.manifest, "SQL must match rehearsed bytes");
    db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: `main_closure_${mode}` }); await db.connect();
    await db.query("BEGIN READ ONLY");
    receipt.before = await catalog();
    const expected = mode === "verify" ? rehearsal.applied : rehearsal.baseline;
    await step("live_catalog_matches_rehearsal", async () => { assert.deepEqual(receipt.before, expected); return {}; });
    await db.query("ROLLBACK");
    if (mode === "apply") {
      assert.ok(options.backup?.startsWith("rora-recovery-"), "verified recovery point name required");
      assert.ok(options.backupPath?.startsWith("/"), "private encrypted --backupPath required");
      const encryptedBackup = readFileSync(options.backupPath);
      assert.ok(encryptedBackup.length > 0);
      receipt.backup = { name: options.backup, bytes: encryptedBackup.length, sha256: sha(encryptedBackup) };
      await step("apply_both_atomically", async () => { await applyBundle({ expected: rehearsal.applied }); return {}; });
    }
    if (mode !== "preflight") {
      receipt.after = await catalog(); assert.deepEqual(receipt.after, rehearsal.applied);
      await step("service_role_only_new_rpcs", assertGrants);
      await step("backend_runtime_identity_reads_new_rpc", async () => {
        const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
        let result;
        for (let i = 0; i < 10; i++) {
          result = await supabase.rpc("get_post_moderation_review_v1", { p_post_id: -1 });
          if (!result.error) break;
          await new Promise(r => setTimeout(r, 1000));
        }
        assert.equal(result.error, null); assert.equal(result.data, null);
        return { identity: "backend_service_role", emptyResultExpected: true };
      });
    }
  }
  receipt.complete = true;
} catch (error) {
  receipt.complete = false; receipt.errorCode = error.code || "check_failed";
  process.stderr.write(`${JSON.stringify({ mode, complete: false, code: receipt.errorCode, message: String(error.message).slice(0, 500) })}\n`);
  process.exitCode = 1;
} finally {
  await db?.query("ROLLBACK").catch(() => {}); await db?.end();
  writeFileSync(options.output, `${JSON.stringify(receipt, null, 2)}\n`);
}
