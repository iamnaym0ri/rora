#!/usr/bin/env node
// Phase 4A-R4A2 — disposable PostgreSQL proof. Never reads production config.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const predecessorProof = fs.readFileSync(new URL("./channelHubReliableSendPgProof.mjs", import.meta.url), "utf8");
const baseSql = predecessorProof.match(/const BASE_SQL = `([\s\S]*?)`;\n/)[1];
const r4a = fs.readFileSync(new URL("../scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql", import.meta.url), "utf8");
const r4a2 = fs.readFileSync(new URL("../scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql", import.meta.url), "utf8");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-r4a2-pg-"));
const port = 55000 + Math.floor(Math.random() * 8000);
const engine = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "postgres", port, persistent: false });

let passed = 0;
const failures = [];
function check(name, condition) {
  if (condition) passed += 1;
  else failures.push(name);
}
async function expectCode(name, promise, code) {
  try { await promise; failures.push(`${name}: no error`); }
  catch (error) { check(`${name}: expected ${code}, got ${error.code}`, error.code === code); }
}
async function count(db, table, where = "true", params = []) {
  return Number((await db.query(`SELECT count(*)::int n FROM ${table} WHERE ${where}`, params)).rows[0].n);
}

const INSTANCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTION_A = "11111111-1111-4111-8111-111111111111";
const ACTION_B = "22222222-2222-4222-8222-222222222222";
const ACTION_C = "33333333-3333-4333-8333-333333333333";
const STAGE_A = "44444444-4444-4444-8444-444444444444";
const STAGE_B = "55555555-5555-4555-8555-555555555555";
const STAGE_C = "66666666-6666-4666-8666-666666666666";
const STAGE_D = "77777777-7777-4777-8777-777777777777";
const HASH_A = "a".repeat(64);

const SEED_SQL = `
  INSERT INTO verses VALUES (41,5,'aesthetic_club','active',false),(42,15,'aesthetic_club','active',false);
  INSERT INTO verse_recipe_instances VALUES
    ('${INSTANCE}',41,'channel_hub','active'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',42,'channel_hub','active');
  INSERT INTO verse_chat_rooms VALUES (7,41,'Main',false,'active'),(17,42,'Foreign',false,'active');
  INSERT INTO verse_chat_channels VALUES
    (9,7,41,'general','members','members','free','active','${INSTANCE}'),
    (19,17,42,'foreign','members','members','free','active','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  INSERT INTO verse_sub_accounts VALUES (88,5,41),(89,6,41),(98,15,42);
  INSERT INTO verse_memberships VALUES
    (1,41,5,'owner',88,'active'),(2,41,6,'member',89,'active'),(3,42,15,'owner',98,'active');
`;

function objectKey(stageId, char = "a") {
  return `channel-hub/stages/${stageId}/${char.repeat(32)}`;
}

const ALLOCATE_SQL = "SELECT * FROM allocate_channel_hub_attachment_stage($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)";
async function allocate(db, {
  stage = STAGE_A, actor = 5, verse = 41, room = 7, channel = 9, sender = 88,
  action = ACTION_A, bucket = "rora-channel-private", key = objectKey(stage),
  name = "proof.png", mediaClass = "image", mime = "image/png", size = 8, hash = HASH_A,
} = {}) {
  return (await db.query(ALLOCATE_SQL, [stage,actor,verse,room,channel,sender,action,0,bucket,key,name,mediaClass,mime,size,hash])).rows[0];
}

async function verify(db, { stage = STAGE_A, actor = 5, action = ACTION_A, hash = HASH_A } = {}) {
  await db.query("SELECT * FROM mark_channel_hub_attachment_uploaded($1,$2,$3)", [stage,actor,action]);
  return (await db.query("SELECT * FROM mark_channel_hub_attachment_verified($1,$2,$3,$4,$5,$6)", [stage,actor,action,hash,8,"image/png"])).rows[0];
}

const SEND_SQL = "SELECT * FROM apply_channel_hub_message_send($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)";
async function send(db, { action = ACTION_A, fingerprint = "b".repeat(64), content = "", stage = STAGE_A } = {}) {
  return (await db.query(SEND_SQL, [5,41,7,9,88,action,fingerprint,content,null,stage])).rows[0];
}

await engine.initialise();
await engine.start();
await engine.createDatabase("r4a2_clean");
await engine.createDatabase("r4a2_upgrade");
const config = (database) => ({ host: "localhost", port, user: "postgres", password: "postgres", database });
const clean = new pg.Client(config("r4a2_clean"));
const db = new pg.Client(config("r4a2_upgrade"));

try {
  await clean.connect();
  await db.connect();

  await clean.query(baseSql);
  await clean.query(r4a);
  await clean.query(r4a2);
  check("clean install creates empty private stage ledger", await count(clean, "channel_hub_attachment_stages") === 0);
  check("clean install creates empty committed binding ledger", await count(clean, "channel_hub_message_attachments") === 0);
  check("obsolete nine-argument send overload is gone", (await clean.query("SELECT to_regprocedure('apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)') IS NULL ok")).rows[0].ok);
  check("ten-argument atomic wrapper exists", (await clean.query("SELECT to_regprocedure('apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid)') IS NOT NULL ok")).rows[0].ok);
  await clean.query(r4a2);
  check("R4A2 clean reapply is idempotent", await count(clean, "channel_hub_attachment_stages") === 0);

  await db.query(baseSql);
  await db.query(SEED_SQL);
  const before = await db.query("SELECT count(*)::int messages FROM verse_chat_messages");
  await db.query(r4a);
  await db.query(r4a2);
  await db.query(r4a2);
  check("upgrade and reapply preserve predecessor messages", (await db.query("SELECT count(*)::int messages FROM verse_chat_messages")).rows[0].messages === before.rows[0].messages);

  const initiated = await allocate(db);
  check("stage is server-coordinate-bound and expires in about 24 hours", initiated.stage_status === "initiated"
    && Number(initiated.actor_user_id) === 5
    && Number(initiated.verse_id) === 41
    && new Date(initiated.expires_at).getTime() - Date.now() > 23 * 60 * 60 * 1000);
  const stageReplay = await allocate(db, { stage: STAGE_B, key: objectKey(STAGE_B, "b") });
  check("same action/file replays original stage and object key", stageReplay.replayed === true && stageReplay.stage_id === STAGE_A && stageReplay.storage_object_key === objectKey(STAGE_A));
  await expectCode("same action with edited metadata conflicts", allocate(db, { name: "edited.png" }), "R4B01");
  await expectCode("cross-Verse target is refused before stage mutation", allocate(db, { verse: 41, room: 17, channel: 19 }), "R4A02");
  await expectCode("actor cannot stage with another sender identity", allocate(db, { sender: 89 }), "R4A02");

  const verified = await verify(db);
  check("upload and post-storage verification reach verified", verified.stage_status === "verified");
  await expectCode("verified bytes must match allocated hash", db.query(
    "SELECT * FROM mark_channel_hub_attachment_verified($1,$2,$3,$4,$5,$6)",
    [STAGE_A,5,ACTION_A,"c".repeat(64),8,"image/png"],
  ), "R4B04");

  const sent = await send(db);
  check("attachment-only send creates one canonical message", sent.replayed === false && !!sent.message_id);
  check("one transaction creates receipt and committed binding", await count(db,"channel_hub_send_receipts","message_id=$1",[sent.message_id]) === 1
    && await count(db,"channel_hub_message_attachments","message_id=$1",[sent.message_id]) === 1);
  const committedStage = (await db.query("SELECT status,committed_message_id FROM channel_hub_attachment_stages WHERE id=$1",[STAGE_A])).rows[0];
  check("same transaction commits the exact stage", committedStage.status === "committed" && committedStage.committed_message_id === sent.message_id);
  check("canonical message stores no bucket key or URL", (await db.query("SELECT media_url,media_type FROM verse_chat_messages WHERE id=$1",[sent.message_id])).rows[0].media_url == null);
  const replay = await send(db);
  check("lost-response retry returns original attachment binding", replay.replayed === true && replay.message_id === sent.message_id && replay.attachment_id === sent.attachment_id);
  await expectCode("attachment send edit conflicts under the original action", send(db,{ fingerprint:"d".repeat(64),content:"edited" }), "R4A01");

  await allocate(db,{ stage:STAGE_B,action:ACTION_B,key:objectKey(STAGE_B,"b") });
  await verify(db,{ stage:STAGE_B,action:ACTION_B });
  const messageCount = await count(db,"verse_chat_messages");
  await db.query("CREATE FUNCTION fail_attachment_binding() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION USING ERRCODE='F4201',MESSAGE='synthetic'; END$$");
  await db.query("CREATE TRIGGER fail_r4a2_binding BEFORE INSERT ON channel_hub_message_attachments FOR EACH ROW EXECUTE FUNCTION fail_attachment_binding() ");
  await expectCode("binding failure rolls back message receipt and commit", send(db,{ action:ACTION_B,stage:STAGE_B,fingerprint:"e".repeat(64) }), "F4201");
  check("binding failure leaves no partial message or receipt", await count(db,"verse_chat_messages") === messageCount
    && await count(db,"channel_hub_send_receipts","action_id=$1",[ACTION_B]) === 0);
  check("binding failure restores stage to verified", (await db.query("SELECT status FROM channel_hub_attachment_stages WHERE id=$1",[STAGE_B])).rows[0].status === "verified");
  await db.query("DROP TRIGGER fail_r4a2_binding ON channel_hub_message_attachments; DROP FUNCTION fail_attachment_binding() ");

  await db.query("UPDATE channel_hub_attachment_stages SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[STAGE_B]);
  const claim = (await db.query("SELECT * FROM claim_channel_hub_attachment_cleanup(100,120)")).rows;
  check("cleanup claims expired uncommitted stage only", claim.length === 1 && claim[0].stage_id === STAGE_B);
  check("cleanup performs a final relational recheck", (await db.query("SELECT * FROM authorize_channel_hub_attachment_cleanup($1,$2)",[STAGE_B,claim[0].lease_token])).rows[0].delete_allowed === true);
  await db.query("SELECT * FROM complete_channel_hub_attachment_cleanup($1,$2)",[STAGE_B,claim[0].lease_token]);
  check("successful cleanup reaches cleaned idempotently", (await db.query("SELECT status FROM channel_hub_attachment_stages WHERE id=$1",[STAGE_B])).rows[0].status === "cleaned");
  check("committed stage is never cleanup-eligible", !(await db.query("SELECT * FROM claim_channel_hub_attachment_cleanup(100,120)")).rows.some((row)=>row.stage_id===STAGE_A));

  await allocate(db,{ stage:STAGE_C,action:ACTION_C,key:objectKey(STAGE_C,"c") });
  await db.query("UPDATE channel_hub_attachment_stages SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[STAGE_C]);
  const recheckClaim = (await db.query("SELECT * FROM claim_channel_hub_attachment_cleanup(1,120)")).rows[0];
  // Simulate a relational binding appearing before external delete: the final
  // authorization must refuse, even though the earlier claim succeeded.
  const shellMessage = (await db.query("INSERT INTO verse_chat_messages(verse_type,channel_key,room_id,channel_id,recipe_instance_id,sender_subaccount_id,content) VALUES('aesthetic_club','41:main:general',7,9,$1,88,'shell') RETURNING id",[INSTANCE])).rows[0].id;
  await db.query("INSERT INTO channel_hub_message_attachments(message_id,stage_id,ordinal,display_name,media_class,mime_type,size_bytes,sha256) VALUES($1,$2,0,'proof.png','image','image/png',8,$3)",[shellMessage,STAGE_C,HASH_A]);
  check("late relational binding prevents external delete", (await db.query("SELECT * FROM authorize_channel_hub_attachment_cleanup($1,$2)",[STAGE_C,recheckClaim.lease_token])).rows[0].delete_allowed === false);
  await db.query("DELETE FROM channel_hub_message_attachments WHERE stage_id=$1",[STAGE_C]);

  await allocate(db,{ stage:STAGE_D,action:"88888888-8888-4888-8888-888888888888",key:objectKey(STAGE_D,"d") });
  await db.query("UPDATE channel_hub_attachment_stages SET expires_at=clock_timestamp()-interval '1 minute' WHERE id IN ($1,$2)",[STAGE_C,STAGE_D]);
  await db.query("UPDATE channel_hub_attachment_stages SET cleanup_lease_until=clock_timestamp()-interval '1 minute' WHERE id=$1",[STAGE_C]);
  const c1 = new pg.Client(config("r4a2_upgrade"));
  const c2 = new pg.Client(config("r4a2_upgrade"));
  await c1.connect(); await c2.connect();
  const concurrentClaims = await Promise.all([
    c1.query("SELECT * FROM claim_channel_hub_attachment_cleanup(1,120)"),
    c2.query("SELECT * FROM claim_channel_hub_attachment_cleanup(1,120)"),
  ]);
  const claimedIds = concurrentClaims.flatMap((result)=>result.rows.map((row)=>row.stage_id));
  check("SKIP LOCKED concurrent cleanup claims do not duplicate work", new Set(claimedIds).size === claimedIds.length);
  await c1.end(); await c2.end();

  const security = (await db.query(`
    SELECT
      (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='channel_hub_attachment_stages'::regclass) stage_rls,
      (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='channel_hub_message_attachments'::regclass) binding_rls,
      has_table_privilege('service_role','channel_hub_attachment_stages','SELECT') service_table,
      has_function_privilege('anon','allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text)','EXECUTE') anon_allocate,
      has_function_privilege('service_role','allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text)','EXECUTE') service_allocate,
      has_function_privilege('service_role','assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)','EXECUTE') service_internal
  `)).rows[0];
  check("both lifecycle tables enable and force RLS", security.stage_rls && security.binding_rls);
  check("service role has wrapper-only access", !security.service_table && !security.anon_allocate && security.service_allocate && !security.service_internal);

  await db.query("SET ROLE service_role");
  const listed = await db.query("SELECT * FROM list_channel_hub_message_attachments($1)",[[sent.message_id]]);
  await db.query("RESET ROLE");
  check("service wrapper returns safe committed metadata", listed.rows.length === 1
    && !Object.keys(listed.rows[0]).some((key)=>key.includes("storage") || key.includes("sha")));
  await db.query("SET ROLE anon");
  await expectCode("anon cannot read private lifecycle rows", db.query("SELECT * FROM channel_hub_attachment_stages"), "42501");
  await db.query("RESET ROLE");

  process.stdout.write(`${JSON.stringify({ verdict: failures.length ? "FAIL" : "PASS", passed, failed: failures.length, failures }, null, 2)}\n`);
  if (failures.length) process.exitCode = 1;
} finally {
  try { await clean.end(); } catch { /* noop */ }
  try { await db.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir,{ recursive:true,force:true }); } catch { /* noop */ }
}
