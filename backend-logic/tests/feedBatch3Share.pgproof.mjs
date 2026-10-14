// Disposable local PostgreSQL only. No application environment or live writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import { randomUUID } from 'node:crypto';
const port = 57000 + Math.floor(Math.random()*6000);
const engine = new EmbeddedPostgres({ databaseDir: fs.mkdtempSync(path.join(os.tmpdir(),'feed3-share-')),user:'postgres',password:'postgres',port,persistent:false });
let admin, runtime, passed = 0;
const check = async (name, run) => { await run(); passed++; process.stdout.write(`PASS ${name}\n`); };
const proposal = fs.readFileSync(new URL('../../docs/reports/feed-batch3-server/proposed-share-contract.sql',import.meta.url),'utf8');
await engine.initialise(); await engine.start();
try {
  const client = async role => { const c = new pg.Client({host:'localhost',port,user:'postgres',password:'postgres',database:'postgres'}); await c.connect(); if(role) await c.query(`SET ROLE ${role}`); return c; };
  admin = await client();
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    CREATE TABLE rora(id integer PRIMARY KEY,username text,hidden boolean DEFAULT false);
    CREATE TABLE friends(id serial PRIMARY KEY,user_id integer,friend_id integer,UNIQUE(user_id,friend_id));
    CREATE TABLE user_blocks(user_id bigint,blocked_user_id bigint,kind text);
    CREATE TABLE rora_main_settings(user_id bigint PRIMARY KEY,settings jsonb);
    CREATE TABLE main_message_threads(id bigint PRIMARY KEY,kind text);
    CREATE TABLE main_message_participants(thread_id bigint,user_id bigint,PRIMARY KEY(thread_id,user_id));
    CREATE TABLE main_messages(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,thread_id bigint,sender_id bigint,body text,body_enc text,
      meta jsonb,created_at timestamptz DEFAULT clock_timestamp(),visible_at timestamptz DEFAULT clock_timestamp(),client_operation_id uuid,client_request_hash text);
    CREATE TABLE client_operation_receipts(user_id bigint,kind text,operation_id uuid,request_hash text,result_id bigint,created_at timestamptz DEFAULT now(),PRIMARY KEY(user_id,kind,operation_id));
    CREATE TABLE media_admissions(subject_type text,subject_id text,source text);
    CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text,decision_state text);
    CREATE FUNCTION account_content_hidden_v1(bigint) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce((SELECT hidden FROM rora WHERE id=$1),true) $$;
    CREATE FUNCTION protected_representation_only_v1(text,jsonb,jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
    CREATE FUNCTION contact_allowed_v1(bigint,bigint) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT NOT EXISTS(SELECT 1 FROM user_blocks WHERE kind='block'
      AND ((user_id=$1 AND blocked_user_id=$2) OR (user_id=$2 AND blocked_user_id=$1))) $$;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO service_role;
    GRANT INSERT ON main_messages TO service_role; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
    INSERT INTO rora SELECT n,'friend_'||lpad(n::text,4,'0'),false FROM generate_series(1,522)n;
    INSERT INTO friends(user_id,friend_id) SELECT 1,n FROM generate_series(2,522)n UNION ALL SELECT n,1 FROM generate_series(2,522)n;
    INSERT INTO main_message_threads SELECT n,'dm' FROM generate_series(2,522)n;
    INSERT INTO main_message_participants SELECT n,1 FROM generate_series(2,522)n UNION ALL SELECT n,n FROM generate_series(2,522)n;
  `);
  const cancellation = fs.readFileSync(new URL('../scripts/sql/MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql',import.meta.url),'utf8');
  await admin.query(cancellation);
  await admin.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON main_messages FOR EACH ROW EXECUTE FUNCTION record_client_operation_v1('main_message','sender_id')`);
  await admin.query(fs.readFileSync(new URL('../scripts/sql/2026-09-14_main_message_block_guard.sql',import.meta.url),'utf8'));
  const before = (await admin.query("SELECT relname,relacl,relrowsecurity FROM pg_class WHERE oid IN ('friends'::regclass,'main_messages'::regclass) ORDER BY relname")).rows;
  await check('proposal applies twice without rewriting data or changing existing table privileges/RLS', async () => {
    await admin.query(proposal); await admin.query(proposal);
    assert.deepEqual((await admin.query("SELECT relname,relacl,relrowsecurity FROM pg_class WHERE oid IN ('friends'::regclass,'main_messages'::regclass) ORDER BY relname")).rows,before);
  });
  runtime = await client('service_role');
  const list = async (opts={},c=runtime) => (await c.query('SELECT * FROM feed_share_recipients_v1($1,$2,$3,$4,$5,$6,$7)',
    [opts.user??1,opts.q??'',opts.limit??21,opts.asOf??new Date(),opts.count??null,opts.name??null,opts.id??null])).rows;
  const send = async (opts={},c=runtime) => c.query(`INSERT INTO main_messages(thread_id,sender_id,body,meta,client_operation_id,client_request_hash)
    VALUES($1,$2,'fixture',$3,$4,$5) RETURNING id`,[opts.thread??2,opts.sender??1,opts.meta??{type:'shared_content',feedShare:{recipientUserId:opts.sender===2?1:opts.thread??2},sharedContent:{contentId:'100',contentType:'verse_post'}},opts.op??randomUUID(),'h'.repeat(64)]);
  await check('runtime identity reads the RPC; anon/authenticated cannot invoke it', async () => {
    assert.equal((await list()).length,21);
    for (const role of ['anon','authenticated']) { const c=await client(role); try { await assert.rejects(list({},c),e=>e.code==='42501'); } finally { await c.end(); } }
  });
  await check('query searches beyond the legacy 500-person cap with literal case-insensitive username matching', async () => {
    assert.equal(Number((await list({q:'FRIEND_0522'}))[0].user_id),522);
    await admin.query("UPDATE rora SET username=CASE id WHEN 520 THEN 'Al_ice' WHEN 521 THEN 'AlXice' ELSE 'Al%ice' END WHERE id IN(520,521,522)");
    assert.deepEqual((await list({q:'AL_'})).map(r=>Number(r.user_id)),[520]);
    assert.deepEqual((await list({q:'al%'})).map(r=>Number(r.user_id)),[522]);
  });
  await check('frequency counts only committed shared direct messages from this account', async () => {
    await send(); await send(); await send(); await send({thread:3});
    await send({thread:2,meta:{type:'text'}}); await send({thread:2,sender:2});
    await admin.query("WITH held AS (INSERT INTO main_messages(thread_id,sender_id,meta,visible_at) VALUES(2,1,'{\"type\":\"shared_content\",\"mediaAdmission\":{\"admissionId\":\"pending\"}}',null),(2,1,'{\"type\":\"shared_content\"}',null) RETURNING id) INSERT INTO media_admissions SELECT 'main_dm_message',id::text,'db_default' FROM held");
    await admin.query("WITH held AS (INSERT INTO main_messages(thread_id,sender_id,meta) VALUES(2,1,'{\"type\":\"shared_content\"}') RETURNING id) INSERT INTO moderation_subject_state SELECT 'main_dm_message',id::text,'visible','pending_review' FROM held");
    await runtime.query('BEGIN'); await send(); await runtime.query('ROLLBACK');
    const rows=await list(); assert.equal(Number(rows[0].user_id),2); assert.equal(Number(rows[0].share_count),3);
    assert.equal(Number(rows[1].user_id),3); assert.equal(Number(rows[1].share_count),1);
    assert.equal((await list({user:522})).length,1);
  });
  await check('legacy visible-at-null without admission counts; a DB-default held row without metadata does not', async () => {
    await admin.query("INSERT INTO main_messages(thread_id,sender_id,meta,visible_at) VALUES(3,1,'{\"type\":\"shared_content\"}',null)");
    assert.equal(Number((await list()).find(r=>Number(r.user_id)===3).share_count),2);
    assert.equal(Number((await list()).find(r=>Number(r.user_id)===2).share_count),3);
    const falseDelivered=await admin.query("SELECT count(*) FROM main_messages m JOIN media_admissions a ON a.subject_type='main_dm_message' AND a.subject_id=m.id::text WHERE m.visible_at IS NULL AND coalesce(m.meta#>>'{mediaAdmission,admissionId}','')='' ");
    assert.equal(Number(falseDelivered.rows[0].count),1,'negative control: metadata-only predicate would miscount the DB-default hold');
  });
  await check('pagination has deterministic count/name/id order and snapshot excludes later successful sends', async () => {
    const asOf=new Date(); const first=await list({limit:4,asOf}); const last=first.at(-1);
    await send({thread:3});
    const next=await list({limit:4,asOf,count:last.sort_count,name:last.sort_username,id:last.user_id});
    assert.equal(new Set([...first,...next].map(r=>r.user_id)).size,8);
    assert.equal(Number((await list({asOf})).find(r=>Number(r.user_id)===3).share_count),2);
    assert.equal((await list({limit:999})).length,51);
  });
  await check('friend removal, reverse-only edge, blocks, unavailable accounts and no-DM preference are excluded', async () => {
    await admin.query("DELETE FROM friends WHERE user_id=4 AND friend_id=1; INSERT INTO user_blocks VALUES(5,1,'block'),(1,6,'restrict'); UPDATE rora SET hidden=true WHERE id=7; INSERT INTO rora_main_settings VALUES(8,'{\"privacy\":{\"directMessagePolicy\":\"none\"}}')");
    for(const id of [4,5,7,8]) assert.equal((await list({q:`friend_${String(id).padStart(4,'0')}`})).length,0);
    assert.equal((await list({q:'friend_0006'})).length,1);
  });
  await check('send-time guards reject removed friend, blocked, hidden and no-DM recipients', async () => {
    for(const thread of [4,5,7,8]) await assert.rejects(send({thread}),e=>e.code==='42501');
    await send({thread:6});
  });
  await check('same operation has one message/receipt; cancellation still wins before insertion', async () => {
    const op=randomUUID(); await send({op}); await assert.rejects(send({op}),e=>e.code==='23505');
    assert.equal(Number((await runtime.query('SELECT count(*) FROM main_messages WHERE client_operation_id=$1',[op])).rows[0].count),1);
    assert.equal(Number((await runtime.query('SELECT count(*) FROM client_operation_receipts WHERE operation_id=$1',[op])).rows[0].count),1);
    const cancelled=randomUUID(); await runtime.query("SELECT * FROM cancel_client_operation_v1(1,'main_message',$1)",[cancelled]);
    await assert.rejects(send({op:cancelled}),e=>e.code==='RMS10');
  });
  await check('share winner holds friendship until commit; removal cannot overtake it', async () => {
    const other=await client();
    try {
      await runtime.query('BEGIN'); await send({thread:9});
      await other.query("SET lock_timeout='100ms'");
      await assert.rejects(other.query('DELETE FROM friends WHERE user_id=1 AND friend_id=9'),e=>e.code==='55P03');
      await runtime.query('COMMIT');
      await other.query('DELETE FROM friends WHERE (user_id=1 AND friend_id=9) OR (user_id=9 AND friend_id=1)');
      await assert.rejects(send({thread:9}),e=>e.code==='42501');
    } finally { await runtime.query('ROLLBACK'); await other.end(); }
  });
  await check('removal winner is respected by an insert whose snapshot began while removal was uncommitted', async () => {
    const other=await client();
    try {
      await other.query('BEGIN'); await other.query('DELETE FROM friends WHERE (user_id=1 AND friend_id=10) OR (user_id=10 AND friend_id=1)');
      const inserting=send({thread:10}).then(()=>null,e=>e);
      await new Promise(resolve=>setTimeout(resolve,50)); await other.query('COMMIT');
      assert.equal((await inserting)?.code,'42501');
    } finally { await other.query('ROLLBACK'); await other.end(); }
  });
  await check('plain direct messages and group shares retain their existing contracts', async () => {
    await send({thread:4,meta:{type:'text'}});
    await admin.query("INSERT INTO main_message_threads VALUES(900,'group'); INSERT INTO main_message_participants VALUES(900,1),(900,4),(900,5)");
    await send({thread:900,meta:{type:'shared_content',sharedContent:{contentId:'100',contentType:'verse_post'}}});
    await assert.rejects(send({thread:900}),e=>e.code==='42501');
    await assert.rejects(send({thread:2,meta:{type:'shared_content',feedShare:{recipientUserId:3}}}),e=>e.code==='42501');
  });
  await check('explicit additive rollback removes only proposal objects and preserves all message/receipt/friend data', async () => {
    const counts=async()=> (await admin.query('SELECT (SELECT count(*) FROM main_messages) messages,(SELECT count(*) FROM client_operation_receipts) receipts,(SELECT count(*) FROM friends) friends')).rows;
    const before=await counts();
    await admin.query(fs.readFileSync(new URL('../../docs/reports/feed-batch3-server/proposed-share-contract.rollback.sql',import.meta.url),'utf8'));
    assert.deepEqual(await counts(),before);
    assert.equal((await admin.query("SELECT to_regprocedure('feed_share_recipients_v1(bigint,text,integer,timestamp with time zone,bigint,text,bigint)') AS fn")).rows[0].fn,null);
  });
  process.stdout.write(`${passed} isolated PostgreSQL checks passed; proposal remains UNAPPLIED in production.\n`);
} finally { await runtime?.end(); await admin?.end(); await engine.stop(); }
