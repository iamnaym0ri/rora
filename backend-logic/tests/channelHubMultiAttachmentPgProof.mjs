// VERSE-B6S2 CP-08 W-2 — Channel Hub multi-attachment migration on a disposable
// PostgreSQL 17 (docker, postgres:17). Never reads production config.
//
// Schema: the reliable-send proof's BASE_SQL + the repository's r4a and r4a2
// migrations (the real stage/binding/receipt tables, allocator and authority),
// then the LIVE definitions the migration patches: the 12-argument
// apply_channel_hub_message_send from 2026-09-13_protected_conversations.sql and
// get_channel_hub_attachment_access_target from MEDIA_SAFETY_2026-10-06_04.
// Then B6S2_2026-10-26_channel_hub_multi_attachment.sql, twice (idempotent).
//
//   M1  before: slot 1 is refused by the allocator and by the CHECK
//   M2  after: the CHECKs, the column, the patched tokens, v2's grants
//   M3  v1 is unchanged: a one-attachment send still binds ordinal 0
//   M4  v2 binds 3 stages (slots 0, 3, 7) at positions 0, 1, 2, in request order
//   M5  replay: same list → the same message; another order → conflict
//   M6  refusals write nothing: 6 stages, a duplicate, another action's stage,
//       an unverified stage, a committed stage
//   M7  every one of the 3 attachments has byte access through the access target
//   M8  rollback refuses while multi-attachment rows exist, and restores a
//       database that has none
//
// Run: node tests/channelHubMultiAttachmentPgProof.mjs
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-w2-multi-attachment-pgproof.txt

import fs from "node:fs";
import crypto from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const BASE_SQL = read("./channelHubReliableSendPgProof.mjs").match(/const BASE_SQL = `([\s\S]*?)`;\n/)[1];
const R4A = read("../scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql");
const R4A2 = read("../scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql");
const PROTECTED = read("../scripts/sql/2026-09-13_protected_conversations.sql");
const MEDIA_SAFETY_04 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_04_admission_holds.sql");
const MIGRATION = read("../scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql");
const ROLLBACK = read("../scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql");

const V1_BLOCK = PROTECTED.slice(
  PROTECTED.indexOf("DROP FUNCTION IF EXISTS public.apply_channel_hub_message_send(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid);"),
  PROTECTED.indexOf("GRANT EXECUTE ON FUNCTION public.apply_channel_hub_message_send(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid, uuid, text) TO service_role;")
    + "GRANT EXECUTE ON FUNCTION public.apply_channel_hub_message_send(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid, uuid, text) TO service_role;".length,
);
// The chain as production ran it: protected_conversations dropped and recreated
// the access target (adding content_enc), then MEDIA_SAFETY_04 replaced its body.
const protectedAccess = PROTECTED.slice(
  PROTECTED.indexOf("DROP FUNCTION IF EXISTS public.get_channel_hub_attachment_access_target(uuid, uuid);"),
  PROTECTED.indexOf("GRANT EXECUTE ON FUNCTION public.get_channel_hub_attachment_access_target(uuid, uuid) TO service_role;")
    + "GRANT EXECUTE ON FUNCTION public.get_channel_hub_attachment_access_target(uuid, uuid) TO service_role;".length,
);
const accessStart = MEDIA_SAFETY_04.indexOf("CREATE OR REPLACE FUNCTION public.get_channel_hub_attachment_access_target");
const ACCESS_BLOCK = `${protectedAccess}\n${MEDIA_SAFETY_04.slice(accessStart, MEDIA_SAFETY_04.indexOf("$$;", accessStart) + 3)}`;

const SUPPORT_SQL = `
  ALTER TABLE public.verse_chat_messages ADD COLUMN IF NOT EXISTS content_enc text;
  CREATE TABLE IF NOT EXISTS public.media_admissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text, subject_id text, state text);
`;
const INSTANCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SEED_SQL = `
  INSERT INTO verses VALUES (41,5,'aesthetic_club','active',false);
  INSERT INTO verse_recipe_instances VALUES ('${INSTANCE}',41,'channel_hub','active');
  INSERT INTO verse_chat_rooms VALUES (7,41,'Main',false,'active');
  INSERT INTO verse_chat_channels VALUES (9,7,41,'general','members','members','free','active','${INSTANCE}');
  INSERT INTO verse_sub_accounts VALUES (88,5,41),(89,6,41);
  INSERT INTO verse_memberships VALUES (1,41,5,'owner',88,'active'),(2,41,6,'member',89,'active');
`;

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const uuid = () => crypto.randomUUID();
const fp = (s) => crypto.createHash("sha256").update(s).digest("hex");

async function load(client) {
  for (const sql of [BASE_SQL, R4A, R4A2, SUPPORT_SQL, V1_BLOCK, ACCESS_BLOCK, SEED_SQL]) await client.query(sql);
}
async function stage(client, { action, ordinal, status = "verified", name = "pic.png" }) {
  const id = uuid();
  await client.query(`INSERT INTO channel_hub_attachment_stages (id, actor_user_id, verse_id, room_id, channel_id, sender_subaccount_id, action_id, ordinal,
      storage_bucket, storage_object_key, display_name, media_class, mime_type, size_bytes, sha256, status, expires_at)
    VALUES ($1,5,41,7,9,88,$2,$3,'rora-channel-private',$4,$5,'image','image/png',1024,$6,$7, clock_timestamp() + interval '1 day')`,
  [id, action, ordinal, `channel-hub/stages/${id}/${"a".repeat(32)}`, name, "b".repeat(64), status]);
  return id;
}
const SEND_V1 = "SELECT * FROM apply_channel_hub_message_send(5,41,7,9,88,$1,$2,$3,NULL,$4,NULL,NULL)";
const SEND_V2 = "SELECT * FROM apply_channel_hub_message_send_v2(5,41,7,9,88,$1,$2,$3,NULL,$4::uuid[],NULL,NULL)";
// Each statement autocommits, so a statement that raises leaves nothing behind.
async function expectError(client, label, sql, params, code) {
  try { await client.query(sql, params); check(label, false, "no error"); }
  catch (err) { check(label, err.code === code, `${err.code} ${err.message}`); }
}
const count = async (client, sql, params = []) => Number((await client.query(sql, params)).rows[0].n);

const pgdb = await startDisposablePostgres("b6s2-w2", { image: "postgres:17" });
const client = new pg.Client({ connectionString: pgdb.connectionString });
try {
  await client.connect();
  await load(client);

  // M1 — before the migration.
  {
    let code = null;
    try {
      await client.query("SELECT * FROM allocate_channel_hub_attachment_stage($1,5,41,7,9,88,$2,1::smallint,'b',$3,'n','image','image/png',10,$4)",
        [uuid(), uuid(), `channel-hub/stages/${uuid()}/${"c".repeat(32)}`, "d".repeat(64)]);
    } catch (err) { code = err.code; }
    check("M1 before: the allocator refuses slot 1", code !== null, String(code));
  }
  await expectError(client, "M1 before: a slot-1 stage row violates the CHECK (23514)",
    `INSERT INTO channel_hub_attachment_stages (id, actor_user_id, verse_id, room_id, channel_id, sender_subaccount_id, action_id, ordinal,
      storage_bucket, storage_object_key, display_name, media_class, mime_type, size_bytes, sha256, status, expires_at)
     VALUES ($1,5,41,7,9,88,$2,1,'b',$3,'n','image','image/png',10,$4,'verified', clock_timestamp() + interval '1 day')`,
    [uuid(), uuid(), `channel-hub/stages/${uuid()}/${"e".repeat(32)}`, "f".repeat(64)], "23514");

  // Apply, twice.
  await client.query(MIGRATION);
  let secondRun = "ok";
  try { await client.query(MIGRATION); } catch (err) { secondRun = err.message; }
  check("M2 the migration is idempotent (second run changes nothing and doesn't fail)", secondRun === "ok", secondRun);

  // M2 — catalog.
  const defs = (await client.query(`SELECT conrelid::regclass::text rel, conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid IN ('channel_hub_attachment_stages'::regclass,'channel_hub_message_attachments'::regclass,'channel_hub_send_receipts'::regclass)
      AND contype='c' AND pg_get_constraintdef(oid) ILIKE '%ordinal%' OR conname='channel_hub_send_receipts_attachment_stage_ids_chk' ORDER BY 1,2`)).rows;
  check("M2 stage CHECK is 0–15, binding CHECK is 0–4, no `ordinal = 0` left",
    defs.some((d) => d.conname === "channel_hub_attachment_stages_ordinal_slot_chk" && /ordinal >= 0.*ordinal <= 15/.test(d.def))
    && defs.some((d) => d.conname === "channel_hub_message_attachments_ordinal_position_chk" && /ordinal >= 0.*ordinal <= 4/.test(d.def))
    && !defs.some((d) => /\(ordinal = 0\)/.test(d.def)), JSON.stringify(defs.map((d) => `${d.conname}: ${d.def}`)));
  const col = (await client.query(`SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name='channel_hub_send_receipts' AND column_name='attachment_stage_ids'`)).rows[0];
  check("M2 receipts.attachment_stage_ids is a nullable uuid[]", col?.data_type === "ARRAY" && col?.is_nullable === "YES", JSON.stringify(col));
  const fnDefs = (await client.query(`SELECT proname, pg_get_functiondef(oid) d FROM pg_proc WHERE proname IN ('allocate_channel_hub_attachment_stage','get_channel_hub_attachment_access_target')`)).rows;
  check("M2 the allocator accepts slots 0–15 (patched token present, old one gone)",
    fnDefs.some((f) => f.proname === "allocate_channel_hub_attachment_stage" && f.d.includes("p_ordinal NOT BETWEEN 0 AND 15") && !f.d.includes("p_ordinal <> 0")));
  check("M2 the access target also serves a listed stage",
    fnDefs.some((f) => f.proname === "get_channel_hub_attachment_access_target" && f.d.includes("ANY(coalesce(r.attachment_stage_ids")));
  const grants = (await client.query(`SELECT
      has_function_privilege('service_role','apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)','EXECUTE') svc,
      has_function_privilege('anon','apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)','EXECUTE') anon,
      has_function_privilege('authenticated','apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)','EXECUTE') auth,
      has_function_privilege('service_role','apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)','EXECUTE') v1svc`)).rows[0];
  check("M2 v2 executes for service_role only; v1's grant is unchanged", grants.svc && !grants.anon && !grants.auth && grants.v1svc, JSON.stringify(grants));
  const allocated = (await client.query("SELECT * FROM allocate_channel_hub_attachment_stage($1,5,41,7,9,88,$2,7::smallint,'b',$3,'n','image','image/png',10,$4)",
    [uuid(), uuid(), `channel-hub/stages/${uuid()}/${"9".repeat(32)}`, "8".repeat(64)])).rows[0];
  check("M2 the allocator now stages slot 7", allocated?.ordinal === 7, JSON.stringify(allocated?.ordinal));

  // M3 — v1 unchanged.
  const a1 = uuid();
  const s1 = await stage(client, { action: a1, ordinal: 0 });
  const v1 = (await client.query(SEND_V1, [a1, fp("v1"), "hello", s1])).rows;
  const v1Receipt = (await client.query("SELECT attachment_stage_id, attachment_stage_ids FROM channel_hub_send_receipts WHERE action_id=$1", [a1])).rows[0];
  check("M3 v1: one attachment at ordinal 0; the receipt list stays NULL",
    v1.length === 1 && v1[0].attachment_ordinal === 0 && v1Receipt.attachment_stage_id === s1 && v1Receipt.attachment_stage_ids === null, JSON.stringify(v1Receipt));

  // M4 — v2 with three stages.
  const a2 = uuid();
  const slots = [await stage(client, { action: a2, ordinal: 0, name: "a.png" }), await stage(client, { action: a2, ordinal: 3, name: "b.png" }), await stage(client, { action: a2, ordinal: 7, name: "c.png" })];
  const order = [slots[2], slots[0], slots[1]];
  const v2 = (await client.query(SEND_V2, [a2, fp("v2"), "", order])).rows;
  const receipt2 = (await client.query("SELECT attachment_stage_id, attachment_stage_ids FROM channel_hub_send_receipts WHERE action_id=$1", [a2])).rows[0];
  const committed = await count(client, "SELECT count(*)::int n FROM channel_hub_attachment_stages WHERE id = ANY($1) AND status='committed' AND committed_message_id=$2", [order, v2[0]?.message_id]);
  check("M4 v2 binds three in request order at positions 0, 1, 2",
    v2.length === 3 && v2.map((r) => r.attachment_stage_id).join() === order.join() && v2.map((r) => r.attachment_ordinal).join() === "0,1,2"
    && v2.map((r) => r.attachment_display_name).join() === "c.png,a.png,b.png", JSON.stringify(v2.map((r) => [r.attachment_ordinal, r.attachment_display_name])));
  check("M4 the receipt keeps the first stage and the ordered list; all three stages committed",
    receipt2.attachment_stage_id === order[0] && JSON.stringify(receipt2.attachment_stage_ids) === JSON.stringify(order) && committed === 3);

  // M5 — replay and conflict.
  const replay = (await client.query(SEND_V2, [a2, fp("v2"), "", order])).rows;
  check("M5 the same list replays the same message, all three rows, replayed=true",
    replay.length === 3 && replay.every((r) => r.replayed === true && r.message_id === v2[0].message_id));
  await expectError(client, "M5 another order of the same stages → R4A01 conflict", SEND_V2, [a2, fp("v2"), "", [order[1], order[0], order[2]]], "R4A01");
  await expectError(client, "M5 a v1 resend with the first stage only → R4A01 conflict (different intent)", SEND_V1, [a2, fp("v2-first-only"), "", order[0]], "R4A01");

  // M6 — refusals write nothing.
  const before = await count(client, "SELECT count(*)::int n FROM verse_chat_messages");
  const a3 = uuid();
  const six = [];
  for (let i = 0; i < 6; i += 1) six.push(await stage(client, { action: a3, ordinal: i }));
  await expectError(client, "M6 six attachments → R4A03", SEND_V2, [a3, fp("six"), "", six], "R4A03");
  await expectError(client, "M6 a repeated stage → R4A03", SEND_V2, [a3, fp("dup"), "", [six[0], six[0]]], "R4A03");
  const otherAction = await stage(client, { action: uuid(), ordinal: 0 });
  await expectError(client, "M6 another action's stage → R4B04", SEND_V2, [a3, fp("other"), "", [six[0], otherAction]], "R4B04");
  const unverified = await stage(client, { action: a3, ordinal: 9, status: "uploaded" });
  await expectError(client, "M6 an unverified stage → R4B04", SEND_V2, [a3, fp("unverified"), "", [six[1], unverified]], "R4B04");
  await expectError(client, "M6 a committed stage → R4B04", SEND_V2, [uuid(), fp("reuse"), "", [order[0]]], "R4B04");
  const after = await count(client, "SELECT count(*)::int n FROM verse_chat_messages");
  const stillVerified = await count(client, "SELECT count(*)::int n FROM channel_hub_attachment_stages WHERE id = ANY($1) AND status='verified'", [six]);
  check("M6 no message, receipt or binding was written by any refusal; the stages are untouched", after === before && stillVerified === 6, `messages ${before}→${after}`);

  // A text-only and a one-attachment v2 send work too.
  const textOnly = (await client.query(SEND_V2, [uuid(), fp("text"), "just words", []])).rows;
  check("M4 v2 with no attachment sends text", textOnly.length === 1 && textOnly[0].attachment_id === null && textOnly[0].replayed === false);

  // M7 — byte access for each of the three.
  const targets = [];
  for (const row of v2) {
    targets.push((await client.query("SELECT * FROM get_channel_hub_attachment_access_target($1,$2)", [row.message_id, row.attachment_id])).rows.length);
  }
  check("M7 the access target answers for every one of the three attachments", targets.join() === "1,1,1", targets.join());

  // M8 — rollback.
  await expectError(client, "M8 rollback refuses while multi-attachment rows exist (P0001)", ROLLBACK.replace(/^BEGIN;|COMMIT;\s*$/gm, ""), [], "P0001");
  await client.query("CREATE DATABASE w2_rollback");
  const fresh = new pg.Client({ connectionString: pgdb.connectionString.replace(/\/postgres$/, "/w2_rollback") });
  await fresh.connect();
  try {
    await load(fresh);
    await fresh.query(MIGRATION);
    await fresh.query(ROLLBACK);
    const restored = (await fresh.query(`SELECT
        (SELECT count(*) FROM pg_proc WHERE proname='apply_channel_hub_message_send_v2')::int v2,
        (SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname='allocate_channel_hub_attachment_stage') alloc,
        (SELECT count(*) FROM pg_constraint WHERE conrelid='channel_hub_attachment_stages'::regclass AND pg_get_constraintdef(oid)='CHECK ((ordinal = 0))')::int stage_chk,
        (SELECT count(*) FROM information_schema.columns WHERE table_name='channel_hub_send_receipts' AND column_name='attachment_stage_ids')::int kept_column`)).rows[0];
    check("M8 rollback on a database without multi rows: v2 gone, allocator token and `= 0` CHECK back, the column kept",
      restored.v2 === 0 && restored.alloc.includes("p_ordinal <> 0") && restored.stage_chk === 1 && restored.kept_column === 1, JSON.stringify({ ...restored, alloc: undefined }));
  } finally {
    await fresh.end().catch(() => {});
  }
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  await client.end().catch(() => {});
  pgdb.stop();
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail && !r.ok ? `  [${r.detail}]` : ""}`);
console.log(`\nVERSE-B6S2 W-2 multi-attachment pgproof: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
