import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const u=new URL(env.DATABASE_URL);assert.equal(u.hostname,'rora-data-vps.tail3e8e6b.ts.net');assert.equal(u.pathname,'/postgres');
const known=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/media-integration-20260908/binding-outcomes.json')).filter(o=>!o.owner_allowed);
assert.equal(known.length,2);
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});
const report={at:new Date().toISOString(),readOnly:true,scope:'Two previously denied objects by recorded primary keys; actual parent authority; no media downloads',objects:[]};
try{await db.connect();await db.query("BEGIN READ ONLY; SET LOCAL statement_timeout='15s'");
 for(const knownObject of known){
  const o=(await db.query('SELECT id,owner_user_id FROM owned_media_objects WHERE id=$1',[knownObject.id])).rows[0];assert.ok(o);
  const authority=(await db.query('SELECT EXISTS(SELECT 1 FROM authorize_owned_media($1,NULL)) anonymous,EXISTS(SELECT 1 FROM authorize_owned_media($1,$2)) owner,EXISTS(SELECT 1 FROM authorize_owned_media_v2($1,$2)) previous_owner',[o.id,o.owner_user_id])).rows[0];
  const profile=(await db.query(`SELECT coalesce(s.settings#>>'{privacy,profileVisibility}',p.privacy_settings->>'profileVisibility','public') profile_visibility,media_value_references_v1(to_jsonb(p.profile_picture),o) picture_reference,media_value_references_v1(to_jsonb(p.banner_picture),o) banner_reference FROM owned_media_objects o JOIN user_profiles p ON p.user_id=o.owner_user_id LEFT JOIN rora_main_settings s ON s.user_id=p.user_id WHERE o.id=$1`,[o.id])).rows[0];
  const parents=(await db.query(`SELECT a.deactivated_at IS NULL persona_active,v.verse_id IS NOT NULL parent_resolves,media_verse_is_available_v1(v.verse_id) parent_available,v.visibility,coalesce(a.acc_settings#>>'{verse_settings,privacy,accountPrivate}',a.acc_settings#>>'{privacy,accountPrivate}','false') private FROM owned_media_objects o JOIN verse_sub_accounts a ON a.user_id=o.owner_user_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id) WHERE o.id=$1 AND (media_value_references_v1(a.profiledata,o) OR media_value_references_v1(a.acc_settings,o)) ORDER BY a.id LIMIT 100`,[o.id])).rows;
  assert.ok(parents.length<100);assert.equal(authority.owner,true);assert.equal(authority.previous_owner,false);
  report.objects.push({number:report.objects.length+1,authority,profile,parentContexts:parents});
 }
 await db.query('COMMIT');
}finally{await db.end();fs.writeFileSync(new URL('../public-cache-shared-images.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
process.stdout.write(JSON.stringify({verified:report.objects.length,authority:report.objects.map(o=>o.authority)})+'\n');
