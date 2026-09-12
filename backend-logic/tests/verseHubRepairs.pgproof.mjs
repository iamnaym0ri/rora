// Disposable PostgreSQL only; never loads production credentials.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import { favouriteSql, disconnectSql, repairOwnedTimestamp } from '../scripts/repairVerseHub.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-hub-proof-'));
const port = 57000 + Math.floor(Math.random() * 5000);
const engine = new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});
let db, other; let count=0;
const check = async (name, run) => { await run(); count++; process.stdout.write(`PASS ${name}\n`); };
try {
  await engine.initialise(); await engine.start(); await engine.createDatabase('hub_fixture');
  const config={host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'hub_fixture'};
  db=new pg.Client(config);other=new pg.Client(config);await db.connect();await other.connect();
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY);
    INSERT INTO rora VALUES(1),(2);
    CREATE TABLE rora_main_settings(user_id bigint PRIMARY KEY REFERENCES rora(id),settings jsonb DEFAULT '{}',updated_at timestamptz DEFAULT now());
    CREATE TABLE verses(verse_id bigint PRIMARY KEY,owner_user_id bigint,status text,is_predefined boolean,created_at timestamptz);
    CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY,user_id bigint,versetype text,deactivated_at timestamptz,purged_at timestamptz);
    CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,subaccount_id bigint,status text,UNIQUE(verse_id,user_id));
    CREATE TABLE oauth_identities(user_id bigint,provider text,provider_user_id text,UNIQUE(user_id,provider),UNIQUE(provider,provider_user_id));
    CREATE TABLE user_connectors(user_id bigint,connector_type text,connector_key text,metadata jsonb);
    INSERT INTO verses VALUES(10,1,'active',false,'2020-01-01'),(11,1,'active',false,'2026-01-01'),(12,2,'active',false,'2026-02-01'),(13,1,'archived',false,NULL),(20,NULL,'active',true,NULL);
    INSERT INTO verse_sub_accounts VALUES(100,1,'aesthetics',NULL,NULL),(101,1,'aesthetic_club',NULL,NULL);
    INSERT INTO verse_memberships VALUES(20,1,100,'active'),(12,1,101,'active');
  `);
  await db.query(favouriteSql); await db.query(disconnectSql);
  const set = async (user,id,wanted=true,client=db) => (await client.query('SELECT set_verse_favourite_v1($1,$2,$3,$4) value',[user,'aesthetic_club',id,wanted])).rows[0].value;
  await check('ownership-only favourite and idempotent retry need no membership',async()=>{
    assert.equal((await set(1,10)).favourited,true);
    assert.deepEqual((await set(1,10)).favouriteVerseIds,[10]);
    assert.equal((await db.query('SELECT count(*)::int n FROM verse_memberships WHERE verse_id=10')).rows[0].n,0);
  });
  await check('concurrent favourites preserve both records and unrelated settings',async()=>{
    await db.query(`UPDATE rora_main_settings SET settings=settings||'{"privacy":{"example":false}}' WHERE user_id=1`);
    await Promise.all([set(1,10),set(1,11,true,other)]);
    const doc=(await db.query('SELECT settings FROM rora_main_settings WHERE user_id=1')).rows[0].settings;
    assert.deepEqual(doc.verses.favouriteVerseIds,[10,11]);assert.equal(doc.privacy.example,false);
  });
  await check('outsider, archived and inactive memberships denied; valid member allowed',async()=>{
    await assert.rejects(set(2,10),e=>e.code==='42501');
    await assert.rejects(set(1,13),e=>e.code==='42501');
    assert.equal((await set(1,12)).favourited,true);
    await db.query("UPDATE verse_memberships SET status='inactive' WHERE verse_id=12");
    await assert.rejects(set(1,12),e=>e.code==='42501');
    assert.equal((await set(1,12,false)).favourited,false);
  });
  await check('transfer removes former owner eligibility; favourite never grants access',async()=>{
    await db.query('UPDATE verses SET owner_user_id=2 WHERE verse_id=10');
    await assert.rejects(set(1,10),e=>e.code==='42501');
    assert.equal((await set(2,10)).favourited,true);
    assert.equal((await set(1,10,false)).favourited,false);
    assert.equal((await set(2,10)).favourited,true);
  });
  await check('numeric instance never writes a shared template preference',async()=>{
    assert.deepEqual((await set(1,11)).favouriteVerses,[]);
    const predefined=(await db.query("SELECT set_verse_favourite_v1(1,'aesthetics',NULL,true) value")).rows[0].value;
    assert.deepEqual(predefined.favouriteVerses,['aesthetics']);
  });
  await check('private data plane prevents direct client RPC use',async()=>{
    for(const role of ['anon','authenticated']) for(const signature of ['set_verse_favourite_v1(bigint,text,bigint,boolean)','disconnect_oauth_identity_v1(bigint,text)']) {
      assert.equal((await db.query('SELECT has_function_privilege($1,$2,\'EXECUTE\') allowed',[role,signature])).rows[0].allowed,false);
    }
  });
  await check('disconnect removes identity and provider snapshot only for the authenticated account',async()=>{
    await db.query(`INSERT INTO oauth_identities VALUES(1,'discord','111'),(2,'discord','222');
      INSERT INTO user_connectors VALUES(1,'social','discord','{"identity":"fixture"}'),(2,'social','discord','{}');`);
    assert.equal((await db.query("SELECT disconnect_oauth_identity_v1(1,'discord') n")).rows[0].n,1);
    assert.equal((await db.query("SELECT disconnect_oauth_identity_v1(1,'discord') n")).rows[0].n,0);
    assert.deepEqual((await db.query('SELECT user_id::int FROM oauth_identities')).rows,[{user_id:2}]);
    assert.deepEqual((await db.query('SELECT user_id::int FROM user_connectors')).rows,[{user_id:2}]);
  });
  await check('disconnect cleanup failure rolls back identity removal',async()=>{
    await db.query(`CREATE FUNCTION reject_fixture_delete() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture failure'; END$$;
      CREATE TRIGGER fixture_failure BEFORE DELETE ON user_connectors FOR EACH ROW EXECUTE FUNCTION reject_fixture_delete();`);
    await assert.rejects(db.query("SELECT disconnect_oauth_identity_v1(2,'discord')"),/fixture failure/);
    assert.equal((await db.query('SELECT count(*)::int n FROM oauth_identities WHERE user_id=2')).rows[0].n,1);
  });
  await check('owned timestamp repair refuses drift and replaces membership chronology',async()=>{
    assert.throws(()=>repairOwnedTimestamp('changed'),/definition_changed/);
    const result=repairOwnedTimestamp("select max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end) as created_at group by vers.verse_id,");
    assert.match(result,/select vers.created_at as created_at/);assert.match(result,/group by vers.created_at/);
  });
  process.stdout.write(`${count} PostgreSQL proofs passed\n`);
} finally { if(other)await other.end();if(db)await db.end();await engine.stop();fs.rmSync(dir,{recursive:true,force:true}); }
