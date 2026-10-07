/**
 * Media safety DB rehearsal 7 — the RELEASE DRIVER (scripts/mediaSafetyRelease.mjs)
 * run end to end on production's schema, the way the operator will run it:
 *
 *   1. plan on a production-state clone: all fifteen pending, preconditions hold, nothing written;
 *   2. apply without the confirm token: refused, catalog unchanged;
 *   3. apply --confirm: fifteen applied in order, every verify check passes
 *      (catalog, grants, RLS, triggers, role, bucket, D-066 runtime reads);
 *   4. apply again: nothing to do, catalog unchanged;
 *   5. an out-of-order state is refused before anything runs;
 *   6. with a held message in the ledger, rollback refuses up front (records),
 *      and refuses a range that removes 04 without --allow-enforcement-removal;
 *      a partial rollback (--to 14, only 15) needs neither;
 *   7. full rollback with both flags: the catalog equals the baseline exactly;
 *   8. re-apply equals the first apply; the receipt file records the run;
 *   9. the API's account-deletion manifest runs on the migrated schema the way
 *      purge_account_database_v2 runs it (the ledger is detached, not deleted).
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyRelease.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openProof, assert } from "./helpers/mediaSafetySchemaProof.mjs";
import { catalogFingerprint } from "./helpers/mediaSafetySchema.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";
import { run, MIGRATIONS, CONFIRM_TOKEN } from "../scripts/mediaSafetyRelease.mjs";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

const proof = await openProof("release-driver");
const { env } = proof;
const DB = await env.clone("ms_release");
const c = await env.client(DB);
const connectionString = `postgres://postgres@${env.host}:5432/${DB}?sslmode=disable`;
const drive = (argv) => run(argv, { connectionString, postgrest: null });
const scratch = mkdtempSync(join(tmpdir(), "ms-release-"));

const TABLES = ["main_messages", "dm_messages", "verse_chat_messages", "moderation_media_jobs", "inbox_events", "channel_hub_message_attachments",
  "child_safety_cases", "main_message_notification_jobs", "client_operation_receipts", "media_admissions", "media_safety_release_outbox",
  "client_operation_tombstones", "media_screening_results", "child_safety_report_submissions", "media_upload_stages"];
const FUNCTIONS = ["message_commit_order_v1", "enqueue_main_message_notification_v1", "claim_main_message_notifications_v1",
  "get_channel_hub_attachment_access_target", "main_thread_unread_counts_v1", "mark_main_thread_read", "mark_dm_thread_read",
  "inbox_conversation_snapshot_v2", "mutate_inbox_presentation_v2", "decide_reviewed_post_v1", "record_client_operation_v1",
  "cancel_client_operation_v1", "client_operation_guard_v1", "dm_thread_unread_counts_v1", "claim_expired_media_uploads_v1"];
async function fingerprint() {
  const fp = await catalogFingerprint(c, { tables: TABLES, functions: FUNCTIONS, functionPrefixes: ["media_safety_", "media_screening_", "child_safety_"] });
  fp.bucket = (await c.query("SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'")).rows[0]?.allowed_mime_types ?? null;
  return fp;
}

let baseline; let applied;
await proof.check("plan: fifteen pending, preconditions hold, nothing written", async () => {
  await F.seedBucket(c);
  await F.seedPeople(c, [9301, 9302]);
  await F.seedMainThread(c, { threadId: 883001, userIds: [9301, 9302] });
  await F.insertOldApiMainMessage(c, { threadId: 883001, senderId: 9301, body: "legacy" });
  baseline = await fingerprint();
  const { exitCode, receipt } = await drive(["plan"]);
  assert.equal(exitCode, 0);
  assert.deepEqual(Object.values(receipt.before), MIGRATIONS.map(() => false));
  assert.deepEqual(await fingerprint(), baseline, "plan wrote nothing");
  return { pending: MIGRATIONS.length };
});

await proof.check("apply without the confirm token is refused and changes nothing", async () => {
  const { exitCode, receipt } = await drive(["apply"]);
  assert.equal(exitCode, 1);
  assert.match(receipt.error, /--confirm MEDIA_SAFETY_2026-10-06/);
  assert.deepEqual(await fingerprint(), baseline);
  return { error: receipt.error };
});

await proof.check("apply --confirm: fifteen in order, every verify check passes", async () => {
  const out = join(scratch, "apply.json");
  const { exitCode, receipt } = await drive(["apply", "--confirm", CONFIRM_TOKEN, "--receipt", out]);
  const failed = (receipt.checks || []).filter((k) => !k.ok);
  assert.equal(exitCode, 0, `${receipt.error || ""} ${JSON.stringify(failed)}`);
  assert.deepEqual(receipt.steps.map((s) => s.name), MIGRATIONS);
  assert.ok(receipt.steps.every((s) => s.ok));
  assert.ok(receipt.checks.length > 80, `checks=${receipt.checks.length}`);
  assert.ok(receipt.checks.some((k) => /runtime read as service_role \(SQL\): SELECT media_admissions/.test(k.label) && k.ok));
  const file = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(file.exitCode, 0);
  assert.equal(file.artifacts["04_admission_holds"].sha256, F.sha(F.sqlFile("04_admission_holds")));
  applied = await fingerprint();
  assert.ok(applied.bucket.includes("video/quicktime"));
  return { steps: receipt.steps.length, checks: receipt.checks.length, ms: receipt.steps.reduce((n, s) => n + s.ms, 0) };
});

await proof.check("apply again: nothing to do, catalog unchanged, verify still passes", async () => {
  const { exitCode, receipt } = await drive(["apply", "--confirm", CONFIRM_TOKEN]);
  assert.equal(exitCode, 0, receipt.error);
  assert.equal(receipt.steps.length, 0);
  assert.deepEqual(await fingerprint(), applied);
  const verify = await drive(["verify"]);
  assert.equal(verify.exitCode, 0);
  return { checks: verify.receipt.checks.length };
});

let heldId;
await proof.check("rollback guards: records and enforcement removal are refused up front; --to 14 needs neither", async () => {
  const img = await F.seedObject(c, { ownerId: 9301, key: "ms-release/held.jpg" });
  const held = await F.insertOldApiMainMessage(c, { threadId: 883001, senderId: 9301, attachments: [{ url: img.url, type: "image" }] });
  heldId = held.id;
  const before = await fingerprint();

  const noConfirm = await drive(["rollback"]);
  assert.equal(noConfirm.exitCode, 1);
  const enforcement = await drive(["rollback", "--confirm", CONFIRM_TOKEN, "--discard-records"]);
  assert.match(enforcement.receipt.error, /removes 04's database-enforced admission/);
  const records = await drive(["rollback", "--confirm", CONFIRM_TOKEN, "--allow-enforcement-removal"]);
  assert.match(records.receipt.error, /would discard records \(media_admissions=1/);
  assert.equal(records.receipt.steps.length, 0, "refused before any rollback ran");
  assert.deepEqual(await fingerprint(), before, "the refusals changed nothing");

  const partial = await drive(["rollback", "--confirm", CONFIRM_TOKEN, "--to", "14"]);
  assert.equal(partial.exitCode, 0, partial.receipt.error);
  assert.deepEqual(partial.receipt.steps.map((s) => s.name), ["15_stage_lifetime"]);
  assert.equal(partial.receipt.after["15_stage_lifetime"], false);
  const reapply = await drive(["apply", "--confirm", CONFIRM_TOKEN]);
  assert.deepEqual(reapply.receipt.steps.map((s) => s.name), ["15_stage_lifetime"]);
  assert.deepEqual(await fingerprint(), before, "15 round trip is exact");
  return { refusals: [enforcement.receipt.error.slice(0, 60), records.receipt.error.slice(0, 60)], heldMessage: heldId };
});

await proof.check("out-of-order state is refused before anything runs", async () => {
  // A disposable copy: 09 removed while 10..15 stay.
  await c.query("DROP FUNCTION public.media_safety_human_decision_v1(uuid, uuid, uuid, text, text, text[], boolean, text, text)");
  const { exitCode, receipt } = await drive(["apply", "--confirm", CONFIRM_TOKEN]);
  assert.equal(exitCode, 1);
  assert.match(receipt.error, /out-of-order state: 10_operation_cancellation present while 09_human_decisions is not/);
  assert.equal(receipt.steps.length, 0);
  // Restore 09 exactly through the file (idempotent CREATE OR REPLACE).
  env.psql(DB, F.sqlFile("09_human_decisions"));
  return { error: receipt.error };
});

await proof.check("full rollback with the owner's flags returns the catalog to the baseline exactly", async () => {
  const { exitCode, receipt } = await drive(["rollback", "--confirm", CONFIRM_TOKEN, "--discard-records", "--allow-enforcement-removal"]);
  assert.equal(exitCode, 0, receipt.error);
  assert.deepEqual(receipt.steps.map((s) => s.name), [...MIGRATIONS].reverse());
  assert.deepEqual(Object.values(receipt.after), MIGRATIONS.map(() => false));
  const now = await fingerprint();
  assert.deepEqual(now, baseline);
  const msg = (await c.query("SELECT id FROM public.main_messages WHERE id = $1", [heldId])).rows[0];
  assert.ok(msg, "rollback deletes no message");
  return { steps: receipt.steps.length };
});

await proof.check("re-apply equals the first apply", async () => {
  const { exitCode, receipt } = await drive(["apply", "--confirm", CONFIRM_TOKEN]);
  assert.equal(exitCode, 0, receipt.error);
  assert.deepEqual(await fingerprint(), applied);
  return { checks: receipt.checks.length };
});

await proof.check("account deletion: the API's manifest runs on the migrated schema exactly as purge_account_database_v2 does", async () => {
  // The purge's own loop (anonymise first, then purge; five tables skipped), as
  // its definer `postgres`, in a transaction that is rolled back. None of the
  // new tables has a foreign key to public.rora, so the purge's
  // unclassified-reference check is unchanged by the migrations either way.
  const U = 9301;
  const img = await F.seedObject(c, { ownerId: U, key: "ms-release/purge.jpg" });
  await F.insertOldApiMainMessage(c, { threadId: 883001, senderId: U, attachments: [{ url: img.url, type: "image" }] });
  await c.query("INSERT INTO public.client_operation_tombstones (user_id, kind, operation_id) VALUES ($1, 'main_message', gen_random_uuid())", [U]);
  await c.query(`INSERT INTO public.media_screening_results (sha256, capability, provider, model, rendition_version, owner_user_id, status)
    VALUES ($1, 'suitability.image', 'google_vision', 'safe_search', 'r1', $2, 'pending')`, [F.sha("purge"), U]);
  const fk = (await c.query(`SELECT c.relname FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
    WHERE k.contype = 'f' AND k.confrelid = 'public.rora'::regclass AND c.relname = ANY($1::text[])`,
  [["media_admissions", "media_safety_release_outbox", "client_operation_tombstones", "media_screening_results", "child_safety_report_submissions"]])).rows;
  assert.deepEqual(fk, [], "no new account foreign key");
  const entries = flattenManifest()
    .filter((e) => !["account_deletion_requests", "account_erasure_ledger", "verses", "rora_posts", "verse_sub_accounts"].includes(e.table) && e.disposition !== "cascade")
    .sort((a, b) => (a.disposition === "anonymise" ? 0 : 1) - (b.disposition === "anonymise" ? 0 : 1));
  const admission = (await c.query("SELECT id, state FROM public.media_admissions WHERE owner_user_id = $1", [U])).rows[0];
  assert.ok(admission, "the held message's admission exists");
  await c.query("BEGIN");
  try {
    await c.query("DELETE FROM public.moderation_media_jobs WHERE user_id = $1", [U]);
    for (const e of entries) {
      const sql = e.disposition === "anonymise"
        ? `UPDATE public."${e.table}" SET "${e.column}" = NULL WHERE "${e.column}" = $1`
        : `DELETE FROM public."${e.table}" WHERE "${e.column}" = $1`;
      await c.query(sql, [U]).catch((error) => { throw new Error(`${e.disposition} ${e.table}.${e.column}: ${error.message}`); });
    }
    const after = (await c.query(`SELECT
        (SELECT owner_user_id FROM public.media_admissions WHERE id = $2) admission_owner,
        (SELECT state FROM public.media_admissions WHERE id = $2) admission_state,
        (SELECT count(*)::int FROM public.client_operation_tombstones WHERE user_id = $1) tombstones,
        (SELECT count(*)::int FROM public.media_screening_results WHERE owner_user_id = $1) screening,
        (SELECT count(*)::int FROM public.main_messages WHERE sender_id = $1) messages`, [U, admission.id])).rows[0];
    assert.deepEqual(after, { admission_owner: null, admission_state: admission.state, tombstones: 0, screening: 0, messages: 0 });
    return { entries: entries.length, admissionDetached: true, stateKept: admission.state };
  } finally {
    await c.query("ROLLBACK");
  }
});

await c.end();
await proof.finish();
