// ADAPTED REVIEW HARNESS: PGlite 0.5.11, PostgreSQL 18.6 WASM, not Docker PG17. Original assertions preserved.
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
//   M9  (iMac SR-C00-02) the receipt list CHECK on the real table refuses '{}',
//       duplicates, a NULL or mismatched legacy first id, a NULL entry, a
//       non-1-based array and six ids; a valid pair and a legacy NULL list pass
//   M10 (iMac SR-C00-01) one attachment left in slot 1: v1 refuses it; v2
//       commits it at position 0, replays it, and its bytes are served
//   A1–A6 the REAL admission chain on its own database: MEDIA_SAFETY 01 (the
//       media_admissions table and helpers), the 04 hold / record / Channel Hub
//       attachment / job / supersede / write-guard / release-guard functions and
//       their triggers, the 06 outbox table and the 07 release function; minimal
//       neighbours only (state, jobs, events, policy, child-safety cases;
//       account_is_hidden answers false). A 3-attachment v2 send builds ONE open
//       cumulative admission (the two partial ones superseded), the message
//       waits unseen, every attachment's bytes are refused while checking or
//       refused, and only the real release exposes all three.
//
// Run: node tests/channelHubMultiAttachmentPgProof.mjs
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-w2-multi-attachment-pgproof.txt

import fs from "node:fs";
import crypto from "node:crypto";
import pg from "./pglite-adapter.mjs";
import { startDisposablePostgres } from "./pglite-adapter.mjs";

const read = (rel) => fs.readFileSync(new URL(rel, new URL("../../backend-logic/tests/channelHubMultiAttachmentPgProof.mjs", import.meta.url)), "utf8");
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

// The real admission chain (A1–A6), extracted by name from the migrations.
const MS01 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_01_media_admissions.sql");
const MS06 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_06_release_outbox.sql");
const MS07 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_07_release.sql");
function fnOf(src, name) {
  const start = src.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`no function ${name}`);
  const open = src.indexOf("AS $$", start);
  return src.slice(start, src.indexOf("$$;", open + 5) + 3);
}
const ADMISSION_TABLES = new Set(["verse_chat_messages", "channel_hub_message_attachments", "media_admissions", "moderation_subject_state"]);
const ADMISSION_TRIGGERS = [...MEDIA_SAFETY_04.matchAll(/DROP TRIGGER IF EXISTS \w+ ON public\.(\w+);\nCREATE TRIGGER [^;]+;/g)]
  .filter((m) => ADMISSION_TABLES.has(m[1])).map((m) => m[0]);
const outboxStart = MS06.indexOf("CREATE TABLE IF NOT EXISTS public.media_safety_release_outbox");
const ADMISSION_SQL = [
  MS01.replace(/^BEGIN;|^COMMIT;/gm, ""),
  `ALTER TABLE public.verse_chat_messages ADD COLUMN IF NOT EXISTS media_admission jsonb,
     ADD COLUMN IF NOT EXISTS visible_at timestamptz DEFAULT clock_timestamp();
   CREATE TABLE public.moderation_policy_versions (id uuid PRIMARY KEY);
   CREATE TABLE public.moderation_subject_state (id bigserial PRIMARY KEY, subject_type text NOT NULL, subject_id text NOT NULL,
     origin_architecture text, verse_type text, owner_user_id bigint, owner_subaccount_id bigint, visibility_state text NOT NULL,
     decision_state text NOT NULL, reason_codes jsonb DEFAULT '[]', metadata jsonb DEFAULT '{}', actioned_by uuid,
     updated_at timestamptz DEFAULT now(), UNIQUE (subject_type, subject_id));
   CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, subject_type text, subject_id text, media_url text, media_type text,
     verse_type text, channel_key text, user_id bigint, subaccount_id bigint, status text, available_at timestamptz, attempts int DEFAULT 0,
     claimed_by text, claimed_at timestamptz, last_error text, updated_at timestamptz DEFAULT now(), result jsonb, admission_id uuid,
     UNIQUE (subject_type, subject_id, media_url));
   CREATE TABLE public.moderation_events (id bigserial PRIMARY KEY, subject_type text, subject_id text, event_type text, actor_type text,
     actor_id text, previous_state jsonb, new_state jsonb, reason_codes jsonb, session_id text, policy_version uuid);
   CREATE TABLE public.child_safety_cases (subject_type text, subject_id text, state text);
   CREATE FUNCTION public.account_is_hidden(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT false';`,
  MS06.slice(outboxStart, MS06.indexOf(");", outboxStart) + 2),
  ...["media_safety_message_items_v1", "media_safety_resolve_items_v1", "media_safety_build_admission_v1", "media_safety_store_admission_v1",
    "media_safety_hold_subject_v1", "media_safety_admission_hold_v1", "media_safety_admission_record_v1", "media_safety_hub_attachment_hold_v1",
    "media_safety_admission_job_v1", "media_safety_admission_supersede_v1", "media_safety_slot_target_check_v1",
    "media_safety_admission_write_guard_v1", "media_safety_release_guard_v1"].map((name) => fnOf(MEDIA_SAFETY_04, name)),
  ...["media_safety_restricted_subject_v1", "media_safety_admission_restricted_v1", "media_safety_assessment_releasable_v1",
    "media_safety_jsonb_set_path_v1", "media_safety_install_slot_v1", "media_safety_release_v1"].map((name) => fnOf(MS07, name)),
  ...ADMISSION_TRIGGERS,
].join("\n");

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

async function load(client, { admission = false } = {}) {
  // The admission database carries the real media_admissions table instead of the stub.
  const support = admission ? SUPPORT_SQL.replace(/CREATE TABLE IF NOT EXISTS public\.media_admissions[^;]*;/, "") : SUPPORT_SQL;
  for (const sql of [BASE_SQL, R4A, R4A2, support, ...(admission ? [ADMISSION_SQL] : []), V1_BLOCK, ACCESS_BLOCK, SEED_SQL]) await client.query(sql);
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

  // M9 — iMac SR-C00-02: the receipt list CHECK, on the real table. Each row
  // needs its own message and first stage (both unique).
  const message = async () => (await client.query(`INSERT INTO verse_chat_messages
      (verse_type, channel_key, room_id, channel_id, recipe_instance_id, sender_subaccount_id, content)
    VALUES ('aesthetic_club', '41:main:general', 7, 9, '${INSTANCE}', 88, 'x') RETURNING id`)).rows[0].id;
  const receipt = async (first, list) => client.query(`INSERT INTO channel_hub_send_receipts (actor_user_id, verse_id, action_id,
      request_fingerprint, room_id, channel_id, sender_subaccount_id, message_id, created_at, attachment_stage_id, attachment_stage_ids)
    VALUES (5, 41, $1, $2, 7, 9, 88, $3, clock_timestamp(), $4, $5::uuid[])`, [uuid(), fp(uuid()), await message(), first, list]);
  const fresh2 = async () => [await stage(client, { action: uuid(), ordinal: 0 }), await stage(client, { action: uuid(), ordinal: 1 })];
  const refusedBy = async (label, first, list) => {
    try { await receipt(first, list); check(`M9 ${label}: refused`, false, "accepted"); }
    catch (err) { check(`M9 ${label}: refused (23514)`, err.code === "23514", `${err.code} ${err.message}`); }
  };
  {
    const [x] = await fresh2();
    await refusedBy("an empty list, legacy id NULL", null, "{}");
    await refusedBy("an empty list, legacy id set", x, "{}");
    const [d] = await fresh2();
    await refusedBy("a duplicate pair", d, `{${d},${d}}`);
    const [n1, n2] = await fresh2();
    await refusedBy("a pair with a NULL legacy first id", null, `{${n1},${n2}}`);
    const [m1, m2] = await fresh2();
    await refusedBy("a pair whose first isn't the legacy id", m2, `{${m1},${m2}}`);
    const [e1] = await fresh2();
    await refusedBy("a NULL entry", e1, `{${e1},NULL}`);
    const [b1, b2] = await fresh2();
    await refusedBy("a non-1-based array", b1, `[2:3]={${b1},${b2}}`);
    const sixIds = [];
    for (let i = 0; i < 6; i += 1) sixIds.push((await fresh2())[0]);
    await refusedBy("six ids", sixIds[0], `{${sixIds.join(",")}}`);
    const [c1, c2] = await fresh2();
    let pairOk = "ok";
    try { await receipt(c1, `{${c1},${c2}}`); } catch (err) { pairOk = `${err.code} ${err.message}`; }
    const [l1] = await fresh2();
    let legacyOk = "ok";
    try { await receipt(l1, null); } catch (err) { legacyOk = `${err.code} ${err.message}`; }
    check("M9 controls: a valid distinct pair and a legacy single (NULL list) are accepted", pairOk === "ok" && legacyOk === "ok", `${pairOk} / ${legacyOk}`);
  }

  // M10 — iMac SR-C00-01: stage two files, remove the first; one is left in slot 1.
  {
    const a5 = uuid();
    await stage(client, { action: a5, ordinal: 0, name: "removed.png" });
    const left = await stage(client, { action: a5, ordinal: 1, name: "kept.png" });
    await expectError(client, "M10 v1 refuses the stage left in slot 1 (R4B04): why the API routes it to v2", SEND_V1, [a5, fp("left"), "", left], "R4B04");
    const single = (await client.query(SEND_V2, [a5, fp("left"), "", [left]])).rows;
    const r5 = (await client.query("SELECT attachment_stage_id, attachment_stage_ids FROM channel_hub_send_receipts WHERE action_id=$1", [a5])).rows[0];
    check("M10 v2 commits it at position 0; the receipt keeps it as the legacy id with a NULL list",
      single.length === 1 && single[0].attachment_stage_id === left && single[0].attachment_ordinal === 0 && single[0].attachment_display_name === "kept.png"
      && r5?.attachment_stage_id === left && r5?.attachment_stage_ids === null, JSON.stringify({ single: single.map((r) => r.attachment_ordinal), r5 }));
    const again = (await client.query(SEND_V2, [a5, fp("left"), "", [left]])).rows;
    check("M10 the same send replays the same message", again.length === 1 && again[0].replayed === true && again[0].message_id === single[0].message_id);
    const bytes = (await client.query("SELECT * FROM get_channel_hub_attachment_access_target($1,$2)", [single[0].message_id, single[0].attachment_id])).rows.length;
    check("M10 its bytes are served (no open admission in this database)", bytes === 1, String(bytes));
  }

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

  // A — the REAL admission chain, on its own database.
  await client.query("CREATE DATABASE w2_admission");
  const adm = new pg.Client({ connectionString: pgdb.connectionString.replace(/\/postgres$/, "/w2_admission") });
  await adm.connect();
  try {
    await load(adm, { admission: true });
    await adm.query(MIGRATION);
    const triggers = (await adm.query(`SELECT tgrelid::regclass::text rel, tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2`)).rows;
    check("A1 the real triggers are installed: hold + record on messages, the attachment hold, job + supersede + write guard on admissions, the release guard",
      ["a_media_admission", "a_media_admission_record", "a_media_admission_attachment", "media_safety_admission_job", "media_safety_admission_supersede",
        "media_safety_write_guard", "media_safety_release_guard"].every((name) => triggers.some((t) => t.tgname === name)), JSON.stringify(triggers.map((t) => `${t.rel}.${t.tgname}`)));

    const sendThree = async () => {
      const action = uuid();
      const ids = [await stage(adm, { action, ordinal: 0, name: "a.png" }), await stage(adm, { action, ordinal: 2, name: "b.png" }), await stage(adm, { action, ordinal: 5, name: "c.png" })];
      const rows = (await adm.query(SEND_V2, [action, fp(action), "three", ids])).rows;
      return { ids, rows, message: rows[0].message_id };
    };
    const admissionsOf = async (id) => (await adm.query(`SELECT id, state, revision, objects FROM media_admissions
      WHERE subject_type='verse_chat_message' AND subject_id=$1 ORDER BY admitted_at, id`, [String(id)])).rows;
    const servedCount = async (rows) => {
      let n = 0;
      for (const row of rows) n += (await adm.query("SELECT * FROM get_channel_hub_attachment_access_target($1,$2)", [row.message_id, row.attachment_id])).rows.length;
      return n;
    };

    const held = await sendThree();
    const heldAdmissions = await admissionsOf(held.message);
    const open = heldAdmissions.filter((a) => a.state === "checking");
    const keys = (await adm.query("SELECT storage_object_key FROM channel_hub_attachment_stages WHERE id = ANY($1)", [held.ids])).rows.map((r) => r.storage_object_key);
    const msgRow = (await adm.query("SELECT media_admission, visible_at FROM verse_chat_messages WHERE id=$1", [held.message])).rows[0];
    check("A2 three bindings → ONE open cumulative admission naming all three objects; the two partial ones superseded",
      open.length === 1 && open[0].objects.length === 3 && keys.every((k) => open[0].objects.some((o) => o.objectKey === k))
      && heldAdmissions.filter((a) => a.state === "superseded").length === 2 && heldAdmissions.length === 3,
      JSON.stringify(heldAdmissions.map((a) => [a.state, a.objects.length])));
    const mss = (await adm.query("SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=$1", [String(held.message)])).rows[0];
    check("A3 the message waits unseen: envelope names the open admission, first delivery, visible_at NULL, state soft_hidden / pending_review",
      msgRow.media_admission?.admissionId === open[0]?.id && msgRow.media_admission?.kind === "first_delivery" && msgRow.visible_at === null
      && mss?.visibility_state === "soft_hidden" && mss?.decision_state === "pending_review", JSON.stringify({ env: msgRow.media_admission, mss }));
    const jobs = (await adm.query("SELECT admission_id, status FROM moderation_media_jobs WHERE subject_id=$1", [String(held.message)])).rows;
    check("A3 a screening job exists for the open admission (one job per admission written; the superseded ones' jobs are noted, not claimed here)",
      jobs.some((j) => j.admission_id === open[0]?.id && j.status === "pending"), JSON.stringify(jobs.map((j) => [heldAdmissions.find((a) => a.id === j.admission_id)?.state, j.status])));
    check("A4 while checking, NONE of the three attachments' bytes are served", await servedCount(held.rows) === 0);

    // Refused (the automated decision's write, under the decision writer, as 08 does it).
    const refused = await sendThree();
    const refusedOpen = (await admissionsOf(refused.message)).find((a) => a.state === "checking");
    await adm.query("BEGIN");
    await adm.query("SELECT set_config('rora.media_safety_writer','decision',true)");
    await adm.query("UPDATE media_admissions SET state='refused', hold_reason='suitability_refused' WHERE id=$1", [refusedOpen.id]);
    await adm.query("COMMIT");
    check("A4 refused: none of its three attachments' bytes are served", await servedCount(refused.rows) === 0);
    let guard = null;
    try {
      await adm.query("UPDATE moderation_subject_state SET visibility_state='visible' WHERE subject_type='verse_chat_message' AND subject_id=$1", [String(refused.message)]);
    } catch (err) { guard = err.code; }
    check("A5 a refused message can't be made visible except through release (release guard RMS01)", guard === "RMS01", String(guard));

    // Release through the REAL media_safety_release_v1 (human path; the clear is
    // written under the decision writer, as 09 records it).
    const openAdmission = open[0];
    await adm.query("BEGIN");
    await adm.query("SELECT set_config('rora.media_safety_writer','decision',true)");
    await adm.query("UPDATE media_admissions SET human_decision = jsonb_build_object('decision','clear','revision',revision,'tier','mod') WHERE id=$1", [openAdmission.id]);
    await adm.query("COMMIT");
    const released = (await adm.query("SELECT media_safety_release_v1($1,$2,$3::jsonb) r",
      [openAdmission.id, openAdmission.revision, JSON.stringify({ type: "human", tier: "mod", accountId: uuid() })])).rows[0].r;
    const after = (await adm.query("SELECT visible_at FROM verse_chat_messages WHERE id=$1", [held.message])).rows[0];
    const outbox = Number((await adm.query("SELECT count(*) n FROM media_safety_release_outbox WHERE admission_id=$1", [openAdmission.id])).rows[0].n);
    check("A6 the real release: outcome released, first delivery, visible_at set, one outbox row",
      released?.outcome === "released" && released?.delivery === "first_delivery" && after.visible_at !== null && outbox === 1, JSON.stringify(released));
    check("A6 after release ALL three attachments' bytes are served; the refused message still serves none",
      await servedCount(held.rows) === 3 && await servedCount(refused.rows) === 0);
  } finally {
    await adm.end().catch(() => {});
  }
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  await client.end().catch(() => {});
  await pgdb.stop();
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail && !r.ok ? `  [${r.detail}]` : ""}`);
console.log(`\nVERSE-B6S2 W-2 multi-attachment pgproof: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
