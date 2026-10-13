// Isolated proof only: no application .env, network database or owner fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const proposal = new URL("../../docs/reports/feed-batch1-proposal/create_recipe_comment_reliable_v1.sql", import.meta.url);
const rollback = new URL("../../docs/reports/feed-batch1-proposal/create_recipe_comment_reliable_v1.rollback.sql", import.meta.url);
const port = 57000 + Math.floor(Math.random() * 6000);
const engine = new EmbeddedPostgres({ databaseDir: fs.mkdtempSync(path.join(os.tmpdir(), "feed-native-op-")),
  user: "postgres", password: "postgres", port, persistent: false });
let admin, runtime;
let passed = 0;
async function check(name, run) { await run(); passed++; process.stdout.write(`PASS ${name}\n`); }
const hash = "vfy.v1.client-operation.proof." + "h".repeat(43);
const resources = { reader: { verse: 43, work: 400, persona: 6 }, showcase_wall: { verse: 41, work: 100, persona: 2 } };

await engine.initialise();
await engine.start();
try {
  const config = { host: "localhost", port, user: "postgres", password: "postgres", database: "postgres" };
  async function client(role = null) {
    const c = new pg.Client(config); await c.connect(); if (role) await c.query(`SET ROLE ${role}`); return c;
  }
  admin = await client();
  // Same columns/types touched by the existing native RPCs and receipt trigger.
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE verses(verse_id bigint PRIMARY KEY,owner_user_id bigint,is_predefined boolean,template_key text);
    CREATE TABLE verse_recipe_instances(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,verse_id bigint,archetype_key text,recipe_key text,status text);
    CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY,user_id bigint,versetype text,verse_id bigint,profiledata jsonb DEFAULT '{}',deactivated_at timestamptz,purged_at timestamptz);
    CREATE TABLE verse_memberships(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,verse_id bigint,user_id bigint,role text,subaccount_id bigint REFERENCES verse_sub_accounts(id),status text,UNIQUE(verse_id,user_id));
    CREATE TABLE rora_posts(id bigint PRIMARY KEY,user_id bigint,verse_id text,visibility text DEFAULT 'public',metadata jsonb DEFAULT '{}',comment_count integer DEFAULT 0);
    CREATE TABLE rora_comments(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,post_id bigint REFERENCES rora_posts(id),parent_comment_id bigint REFERENCES rora_comments(id),user_id bigint,text text,created_at timestamptz DEFAULT clock_timestamp(),verse_subaccount_id bigint REFERENCES verse_sub_accounts(id),client_operation_id uuid,client_request_hash text);
    CREATE TABLE client_operation_receipts(user_id bigint NOT NULL,kind text NOT NULL CHECK(kind IN ('main_message','main_post','main_comment')),operation_id uuid NOT NULL,request_hash text NOT NULL,result_id bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,kind,operation_id));
    CREATE TABLE client_operation_tombstones(user_id bigint,kind text,operation_id uuid,cancelled_at timestamptz DEFAULT clock_timestamp(),reason text,PRIMARY KEY(user_id,kind,operation_id));
    ALTER TABLE client_operation_receipts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE client_operation_tombstones ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON client_operation_receipts,client_operation_tombstones FROM PUBLIC,anon,authenticated;
    GRANT SELECT,INSERT,DELETE ON client_operation_receipts TO service_role;
    GRANT SELECT ON client_operation_tombstones TO service_role;
    INSERT INTO verses VALUES (41,7,false,'aesthetic_club'),(43,7,false,'aesthetic_club');
    INSERT INTO verse_recipe_instances(verse_id,archetype_key,recipe_key,status) VALUES (41,'gallery_showcase','showcase_wall','active'),(43,'editorial_journal','reader','active');
    INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id) VALUES (1,7,'self_verse',41),(2,8,'self_verse',41),(5,7,'self_verse',43),(6,8,'self_verse',43);
    INSERT INTO verse_memberships(verse_id,user_id,role,subaccount_id,status) VALUES (41,7,'owner',1,'active'),(41,8,'member',2,'active'),(43,7,'owner',5,'active'),(43,8,'member',6,'active');
    INSERT INTO rora_posts(id,user_id,verse_id,metadata) VALUES (100,7,'41','{"showcase":{"kind":"work"}}'),(400,7,'43','{"reader":{"kind":"work","discussionEnabled":true}}');
  `);
  // Use the actual current receipt-trigger function, including advisory lock
  // and tombstones, rather than a mock that could permit duplicate receipts.
  const receiptSql = fs.readFileSync(new URL("../scripts/sql/MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql", import.meta.url), "utf8")
    .match(/CREATE OR REPLACE FUNCTION public\.record_client_operation_v1\(\)[\s\S]*?end \$\$;/)[0];
  await admin.query(receiptSql);
  await admin.query("CREATE TRIGGER record_client_operation AFTER INSERT ON rora_comments FOR EACH ROW EXECUTE FUNCTION record_client_operation_v1('main_comment','user_id')");
  for (const name of ["2026-08-06_reader_discussion_authority.sql", "2026-08-10_showcase_discussion_authority.sql"]) {
    await admin.query(fs.readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8"));
  }
  const signature = "public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)";
  const sql = fs.readFileSync(proposal, "utf8");
  const catalogBefore = (await admin.query("SELECT relname,relrowsecurity,relacl FROM pg_class WHERE oid IN ('client_operation_receipts'::regclass,'rora_comments'::regclass,'client_operation_tombstones'::regclass) ORDER BY relname")).rows;
  await check("proposal applies and reapplies without changing existing table ACL/RLS", async () => {
    await admin.query(sql); await admin.query(sql);
    assert.deepEqual((await admin.query("SELECT relname,relrowsecurity,relacl FROM pg_class WHERE oid IN ('client_operation_receipts'::regclass,'rora_comments'::regclass,'client_operation_tombstones'::regclass) ORDER BY relname")).rows, catalogBefore);
  });
  runtime = await client("service_role");
  const submit = async (recipe, opts = {}, c = runtime) => {
    const r = resources[recipe] || resources.reader;
    return (await c.query("SELECT * FROM create_recipe_comment_reliable_v1($1,$2,$3,$4,$5,$6,$7,$8)",
      [recipe, opts.verse ?? r.verse, opts.work ?? r.work, opts.actor ?? 8, opts.text ?? "A response", opts.parent ?? null, opts.id ?? randomUUID(), hash])).rows[0];
  };
  const totals = async () => (await admin.query("SELECT (SELECT count(*) FROM rora_comments)::int AS comments,(SELECT count(*) FROM client_operation_receipts)::int AS receipts,(SELECT sum(comment_count) FROM rora_posts)::int AS roots")).rows[0];
  async function refused(recipe, opts, code) {
    const before = await totals();
    await assert.rejects(submit(recipe, opts), e => e.code === code);
    assert.deepEqual(await totals(), before);
  }
  await check("only backend runtime may execute the new function", async () => {
    for (const role of ["anon", "authenticated"]) {
      const c = await client(role);
      try { await assert.rejects(submit("reader", {}, c), e => e.code === "42501"); } finally { await c.end(); }
    }
    assert.equal((await admin.query("SELECT prosecdef,proconfig FROM pg_proc WHERE oid=$1::regprocedure", [signature])).rows[0].prosecdef, true);
  });
  for (const recipe of Object.keys(resources)) {
    await check(`${recipe}: runtime read proves one comment + receipt + exact persona and root counter`, async () => {
      const before = await totals(), id = randomUUID(), row = await submit(recipe, { id });
      assert.equal(Number(row.post_id), resources[recipe].work);
      assert.equal(Number(row.verse_subaccount_id), resources[recipe].persona);
      const receipt = (await runtime.query("SELECT * FROM client_operation_receipts WHERE user_id=8 AND kind='main_comment' AND operation_id=$1", [id])).rows[0];
      assert.equal(receipt.result_id, row.id); assert.equal(receipt.request_hash, hash);
      assert.deepEqual(await totals(), { comments: before.comments+1, receipts: before.receipts+1, roots: before.roots+1 });
      await refused(recipe, { id }, "23505");
    });
    await check(`${recipe}: concurrent identical operations have exactly one winner`, async () => {
      const c = await client("service_role");
      try {
        const before = await totals(), id = randomUUID();
        const results = await Promise.allSettled([submit(recipe,{id}), submit(recipe,{id},c)]);
        assert.equal(results.filter(x => x.status === "fulfilled").length, 1);
        assert.equal(results.find(x => x.status === "rejected").reason.code, "23505");
        assert.deepEqual(await totals(), { comments: before.comments+1, receipts: before.receipts+1, roots: before.roots+1 });
      } finally { await c.end(); }
    });
    await check(`${recipe}: same UUID is isolated by account`, async () => {
      const id = randomUUID(), a = await submit(recipe,{id}), b = await submit(recipe,{id,actor:7});
      assert.notEqual(a.id,b.id); assert.equal(Number(b.user_id),7);
    });
    await check(`${recipe}: reply belongs to this root/work and never increments root count`, async () => {
      const root = await submit(recipe), before = await totals();
      const reply = await submit(recipe,{parent:root.id});
      assert.equal(reply.parent_comment_id,root.id);
      assert.equal((await totals()).roots,before.roots);
      await refused(recipe,{parent:reply.id},"22023");
      const other = await submit(recipe === "reader" ? "showcase_wall" : "reader");
      await refused(recipe,{parent:other.id},"22023");
    });
    await check(`${recipe}: removed membership / wrong Verse / oversized text refuse without receipt`, async () => {
      await refused(recipe,{verse:999},"P0002");
      await refused(recipe,{text:"x".repeat(2001)},"22023");
      await admin.query("UPDATE verse_memberships SET status='removed' WHERE user_id=8 AND verse_id=$1",[resources[recipe].verse]);
      try { await refused(recipe,{},"P0002"); } finally { await admin.query("UPDATE verse_memberships SET status='active' WHERE user_id=8 AND verse_id=$1",[resources[recipe].verse]); }
    });
    await check(`${recipe}: deactivated persona cannot submit`, async () => {
      await admin.query("UPDATE verse_sub_accounts SET deactivated_at=now() WHERE id=$1",[resources[recipe].persona]);
      try { await refused(recipe,{},"P0002"); } finally { await admin.query("UPDATE verse_sub_accounts SET deactivated_at=null WHERE id=$1",[resources[recipe].persona]); }
    });
  }
  await check("Reader disabled discussion remains enforced by original native RPC", async () => {
    await admin.query("UPDATE rora_posts SET metadata=jsonb_set(metadata,'{reader,discussionEnabled}','false') WHERE id=400");
    try { await refused("reader",{},"P0002"); } finally { await admin.query("UPDATE rora_posts SET metadata=jsonb_set(metadata,'{reader,discussionEnabled}','true') WHERE id=400"); }
  });
  await check("Showcase private work remains unreadable/unwritable to ordinary member", async () => {
    await admin.query("UPDATE rora_posts SET visibility='private' WHERE id=100");
    try { await refused("showcase_wall",{},"P0002"); } finally { await admin.query("UPDATE rora_posts SET visibility='public' WHERE id=100"); }
  });
  await check("receipt failure atomically rolls back canonical comment and counter", async () => {
    await admin.query("CREATE FUNCTION proof_receipt_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION USING ERRCODE='P9999',MESSAGE='isolated receipt fault'; END $$; CREATE TRIGGER proof_fail BEFORE INSERT ON client_operation_receipts FOR EACH ROW EXECUTE FUNCTION proof_receipt_failure()");
    try { await refused("reader",{},"P9999"); await refused("showcase_wall",{},"P9999"); }
    finally { await admin.query("DROP TRIGGER proof_fail ON client_operation_receipts; DROP FUNCTION proof_receipt_failure()"); }
  });
  await check("existing tombstone remains authoritative and invalid recipe cannot write", async () => {
    const id=randomUUID(); await admin.query("INSERT INTO client_operation_tombstones(user_id,kind,operation_id) VALUES(8,'main_comment',$1)",[id]);
    await refused("reader",{id},"RMS10"); await refused("invented",{},"22023");
  });
  await check("rollback leaves committed comments/receipts and old native functions intact", async () => {
    const before=await totals(); await admin.query(fs.readFileSync(rollback,"utf8"));
    assert.equal((await admin.query("SELECT to_regprocedure($1) AS fn",[signature])).rows[0].fn,null);
    assert.deepEqual(await totals(),before);
    assert.ok((await admin.query("SELECT to_regprocedure('create_reader_comment_v1(bigint,bigint,bigint,text,bigint)') AS fn")).rows[0].fn);
    await admin.query(sql);
  });
  process.stdout.write(`Native operation disposable proof: ${passed} passed. No shared database used.\n`);
} finally {
  await runtime?.end(); await admin?.end(); await engine.stop();
}
