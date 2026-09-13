import {discordSql} from '../scripts/riskDiscordSql.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import pg from 'pg';import EmbeddedPostgres from 'embedded-postgres';import {ageSql} from '../scripts/riskAgeSql.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rora-age-proof-')),port=56000+Math.floor(Math.random()*1000),engine=new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});let db;let checks=0;
try{await engine.initialise();await engine.start();db=new pg.Client({host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'postgres'});await db.connect();
await db.query(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE TABLE rora(id bigint PRIMARY KEY,birth_date date);CREATE TABLE rora_main_settings(user_id bigint PRIMARY KEY,settings jsonb,updated_at timestamptz);
INSERT INTO rora VALUES(1,CURRENT_DATE-interval '17 years'),(2,CURRENT_DATE-interval '18 years'),(3,NULL);
INSERT INTO rora_main_settings VALUES(1,'{"privacy":{"profileVisibility":"public","directMessagePolicy":"everyone"}}',clock_timestamp());`);await db.query(ageSql);
const row=async(id)=>(await db.query('SELECT * FROM rora_main_settings WHERE user_id=$1',[id])).rows[0];
assert.equal((await row(1)).settings.privacy.profileVisibility,'friends');checks++;
await db.query(`INSERT INTO rora_main_settings VALUES(2,'{"privacy":{"profileVisibility":"public","directMessagePolicy":"everyone"}}',clock_timestamp()),(3,'{}',clock_timestamp())`);
assert.equal((await row(2)).settings.privacy.profileVisibility,'public');assert.equal((await row(3)).settings.privacy.profileVisibility,'friends');checks++;
await assert.rejects(db.query(`UPDATE rora_main_settings SET settings=jsonb_set(settings,'{privacy,profileVisibility}','"public"') WHERE user_id=1`),e=>e.code==='42501');checks++;
let before=await row(1);let next=structuredClone(before.settings);next.privacy.profileVisibility='public';
// Keep expected timestamp as server text (JS Date would lose database microseconds).
const expected=(await db.query('SELECT updated_at::text value FROM rora_main_settings WHERE user_id=1')).rows[0].value;
await db.query('SELECT save_main_settings_choices_v1(1,$1,$2,$3)',[next,expected,['privacy.profileVisibility']]);assert.equal((await row(1)).settings.privacy.profileVisibility,'public');assert.equal((await db.query('SELECT count(*)::int n FROM privacy_choices')).rows[0].n,1);checks++;
await assert.rejects(db.query('SELECT save_main_settings_choices_v1(1,$1,$2,$3)',[next,expected,[]]),e=>e.code==='40001');checks++;
await db.query("UPDATE rora SET birth_date=CURRENT_DATE-interval '16 years' WHERE id=1");assert.equal((await row(1)).settings.privacy.profileVisibility,'friends');assert.equal((await row(1)).settings.verseSystem.data.allowPersonalization,false);checks++;
await db.query("UPDATE rora SET birth_date=CURRENT_DATE-interval '18 years' WHERE id=1");assert.equal((await row(1)).settings.privacy.profileVisibility,'friends');checks++;
await db.query("CREATE TABLE user_connectors(user_id bigint,connector_type text,connector_key text,metadata jsonb);INSERT INTO user_connectors VALUES(1,'social','discord','{}')");
await db.query(discordSql);assert.equal((await db.query('SELECT metadata FROM user_connectors')).rows[0].metadata.importAudience,'self');checks++;
const share=await row(1);share.settings.privacy.linkedAccountsVisibility='public';const shareExpected=(await db.query('SELECT updated_at::text value FROM rora_main_settings WHERE user_id=1')).rows[0].value;
await db.query('SELECT save_main_settings_choices_v1(1,$1,$2,$3)',[share.settings,shareExpected,['privacy.linkedAccountsVisibility']]);assert.equal((await db.query('SELECT metadata FROM user_connectors')).rows[0].metadata.importAudience,'public');checks++;
process.stdout.write(JSON.stringify({proof:'age defaults, inherited correction, explicit choice, stale write, younger correction and no age-up publication',checks})+'\n');
}finally{await db?.end();await engine.stop();fs.rmSync(dir,{recursive:true,force:true});}
