// Operator proposal, exercised ONLY on the existing disposable PostgreSQL helper.
import assert from 'node:assert/strict';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { batch4ReportDuplicateSql } from '../scripts/batch4ReportDuplicateProposal.mjs';
import { batch4FavouriteSql } from '../scripts/batch4VerseFavouriteProposal.mjs';
const db = await startDisposablePostgres('b4-favourite', { dataTmpfsMb: 128 });
let checks=0; const check=async(label,fn)=>{await fn();checks++;process.stdout.write(`PASS ${label}\n`);};
const favourite=async(id,wanted=true)=> (await db.query('select set_verse_favourite_v1(1,$1,$2,$3) value',['aesthetic_club',id,wanted])).rows[0].value;
try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE rora_main_settings(user_id bigint PRIMARY KEY,settings jsonb,updated_at timestamptz);
    CREATE TABLE verses(verse_id bigint PRIMARY KEY,owner_user_id bigint,status text,is_predefined boolean);
    CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY,user_id bigint,versetype text,deactivated_at timestamptz,purged_at timestamptz);
    CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,subaccount_id bigint,status text);
    INSERT INTO verses VALUES(10,1,'active',false),(11,1,'active',false),(12,2,'active',false),(20,NULL,'active',true);
    INSERT INTO verse_sub_accounts VALUES(2,1,'aesthetics',NULL,NULL);
    INSERT INTO verse_memberships VALUES(20,1,2,'active');
    INSERT INTO rora_main_settings VALUES(1,'{"privacy":{"unchanged":true},"verses":{"favouriteVerseIds":[10]}}',now());`);
  await db.query(batch4FavouriteSql);
  await check('legacy favourite keeps unknown time on retry',async()=>assert.deepEqual((await favourite(10)).favouriteVerseTimestamps,{}));
  let first;
  await check('new favourite records server time; same-state retry preserves exact timestamp',async()=>{
    first=(await favourite(11)).favouriteVerseTimestamps['verse:11'];assert.ok(Number.isFinite(Date.parse(first)));
    assert.equal((await favourite(11)).favouriteVerseTimestamps['verse:11'],first);
  });
  await check('unfavourite removes timestamp; refavourite records a later time',async()=>{
    assert.equal((await favourite(11,false)).favouriteVerseTimestamps['verse:11'],undefined);
    assert.ok(Date.parse((await favourite(11)).favouriteVerseTimestamps['verse:11'])>Date.parse(first));
  });
  await check('concurrent settings keep both favourites and unrelated privacy',async()=>{
    await favourite(10,false);await favourite(11,false);await Promise.all([favourite(10),favourite(11)]);
    const settings=(await db.query('select settings from rora_main_settings where user_id=1')).rows[0].settings;
    assert.deepEqual(settings.verses.favouriteVerseIds,[10,11]);assert.equal(settings.privacy.unchanged,true);
    assert.deepEqual(Object.keys(settings.verses.favouriteVerseTimestamps).sort(),['verse:10','verse:11']);
  });
  await check('predefined timestamp namespace is independent',async()=>{
    const value=(await db.query("select set_verse_favourite_v1(1,'aesthetics',NULL,true) value")).rows[0].value;
    assert.ok(value.favouriteVerseTimestamps['predefined:aesthetics']);assert.ok(value.favouriteVerseTimestamps['verse:10']);
  });
  await check('unauthorized target rolls back and clients cannot execute RPC',async()=>{
    await assert.rejects(favourite(12),e=>e.code==='42501');
    for(const role of ['anon','authenticated']) assert.equal((await db.query("select has_function_privilege($1,'set_verse_favourite_v1(bigint,text,bigint,boolean)','EXECUTE') allowed",[role])).rows[0].allowed,false);
  });
  await check('backend runtime role executes the new function and reads its own result',async()=>{
    const client=new pg.Client({connectionString:db.connectionString});await client.connect();
    try{await client.query('set role service_role');const r=await client.query("select set_verse_favourite_v1(1,'aesthetic_club',11,true) value");assert.ok(r.rows[0].value.favouriteVerseTimestamps['verse:11']);}finally{await client.end();}
  });
  await check('report unique index rejects concurrent duplicate, permits different actor/target',async()=>{
    await db.query('CREATE TABLE content_reports(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,reporter_user_id bigint,subject_type text,subject_id text)');
    await db.query(batch4ReportDuplicateSql);
    const insert=()=>db.query("insert into content_reports(reporter_user_id,subject_type,subject_id) values(1,'post','99')");
    const results=await Promise.allSettled([insert(),insert()]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected').reason.code,'23505');
    await db.query("insert into content_reports(reporter_user_id,subject_type,subject_id) values(2,'post','99'),(1,'post','100')");
    assert.equal((await db.query('select count(*)::int n from content_reports')).rows[0].n,3);
  });
  process.stdout.write(`${checks} disposable PostgreSQL checks passed; no production schema applied\n`);
} finally {db.stop();}
