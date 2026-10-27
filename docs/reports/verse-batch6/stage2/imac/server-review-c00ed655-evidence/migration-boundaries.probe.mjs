// Independent review probe derived from c00ed655 tests/channelHubMultiAttachmentPgProof.mjs bootstrap.
// Uses PGlite 0.5.11 / PostgreSQL 18.6 WASM in memory; NOT the supplied Docker PostgreSQL 17 proof.
// Loads exact SQL and applies the forward migration once. Omits only CREATE EXTENSION pgcrypto;
// gen_random_uuid is built in. Real cumulative admission triggers are NOT loaded.
// Runs eight boundary assertions: singleton slot1, two nonzero slots, and six receipt CHECK cases.
// node <this-file> <exact-server-source-root> <isolated-pglite-install-root>
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
const sourceRoot = path.resolve(process.argv[2]);
const toolRoot = path.resolve(process.argv[3]);
const { PGlite } = await import(pathToFileURL(path.join(toolRoot, "node_modules/@electric-sql/pglite/dist/index.js")));


const read = (rel) => fs.readFileSync(path.resolve(sourceRoot, "backend-logic/tests", rel), "utf8");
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
  for (const sql of [BASE_SQL, R4A, R4A2, SUPPORT_SQL, V1_BLOCK, ACCESS_BLOCK, SEED_SQL]) await client.query(sql.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""));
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


const db = new PGlite();
const client = { query: async (sql, params) => params ? db.query(sql,params) : ((await db.exec(sql)).at(-1) || {rows:[]}) };
const observations = [];
try {
  observations.push({engine:(await db.query("SELECT version() AS version")).rows[0].version});
  await load(client);
  await client.query(MIGRATION);
  const action = uuid();
  const one = await stage(client,{action,ordinal:1});
  try {
    const rows = (await client.query(SEND_V1,[action,fp("single-slot-one"),"",one])).rows;
    observations.push({case:"single verified slot1 via model-selected v1",status:"committed",rows:rows.length});
    check("single selected slot1 must send",true);
  } catch(err) {
    observations.push({case:"single verified slot1 via model-selected v1",code:err.code,message:err.message});
    check("single selected slot1 must send",false,`${err.code} ${err.message}`);
  }
  const multiAction=uuid();const stages=[await stage(client,{action:multiAction,ordinal:2}),await stage(client,{action:multiAction,ordinal:4})];
  const sent=(await client.query(SEND_V2,[multiAction,fp("multi-control"),"",stages])).rows;
  check("two verified nonzero slots via v2 commit in request order",sent.length===2 && sent[0].attachment_stage_id===stages[0] && sent[1].attachment_stage_id===stages[1]);
  const expr=MIGRATION.match(/CHECK \(attachment_stage_ids IS NULL OR \([\s\S]*?\)\);/)[0].replace(/;$/,"");
  await db.exec(`CREATE TEMP TABLE constraint_probe(attachment_stage_id uuid,attachment_stage_ids uuid[], ${expr})`);
  const a=uuid(),c=uuid();
  for (const [label,first,ids,expected] of [
    ["NULL list remains valid for old receipts",null,null,true],
    ["valid distinct pair accepted",a,[a,c],true],
    ["one-item list refused",a,[a],false],
    ["empty list refused",null,[],false],
    ["duplicate ids refused",a,[a,a],false],
    ["list without legacy first id refused",null,[a,c],false]
  ]) {
    let accepted=true,code=null;
    try {await db.query("INSERT INTO constraint_probe VALUES($1,$2::uuid[])",[first,ids]);}catch(err){accepted=false;code=err.code;}
    observations.push({case:label,accepted,code});check(label,accepted===expected);
  }
} catch(err) {check("harness completed",false,err.stack||String(err));}
finally {await db.close();}
process.stdout.write(JSON.stringify({observations,results,passed:results.filter(r=>r.ok).length,total:results.length},null,2)+"\n");
process.exitCode=results.every(r=>r.ok)?0:1;
