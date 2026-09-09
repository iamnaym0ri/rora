// Compatible, bounded mapping of corroborated historical ownership only. No
// bucket visibility, source URL, publication status or content bytes change.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import pg from 'pg';import dotenv from 'dotenv';
import {inventoryHistoricalMedia} from './inventoryHistoricalMedia.mjs';
import {corroborateHistoricalOwner} from '../mediaArch/historicalMediaOwnership.js';
export async function registerCorroboratedHistoricalMedia(db, {apply=false}={}) {
 const inventory=await inventoryHistoricalMedia(db);
 const personas=new Map((await db.query('SELECT id::text,user_id::text FROM verse_sub_accounts')).rows.map(r=>[r.id,r.user_id]));
 const eligible=inventory.records.flatMap(o=>{const owner=corroborateHistoricalOwner(o,personas);return owner?[{bucket:o.bucket,object_key:o.objectKey,owner_user_id:owner,legacy_urls:o.urls}]:[];});
 let registered=0;
 if(apply&&eligible.length){
  const mismatch=await db.query(`SELECT 1 FROM jsonb_to_recordset($1::jsonb) c(bucket text,object_key text,owner_user_id bigint)
   JOIN owned_media_objects o ON o.bucket=c.bucket AND o.object_key=c.object_key WHERE o.owner_user_id IS DISTINCT FROM c.owner_user_id LIMIT 1`,[JSON.stringify(eligible)]);
  if(mismatch.rowCount)throw new Error('existing_media_ownership_conflict');
  registered=(await db.query(`INSERT INTO owned_media_objects(bucket,object_key,owner_user_id,audience,legacy_urls,provenance)
   SELECT c.bucket,c.object_key,c.owner_user_id,'owner',c.legacy_urls,'historical-server-path-and-authored-row:2026-09-07'
   FROM jsonb_to_recordset($1::jsonb) c(bucket text,object_key text,owner_user_id bigint,legacy_urls text[])
   JOIN rora r ON r.id=c.owner_user_id
   WHERE NOT EXISTS(SELECT 1 FROM media_erasure_ledger l WHERE l.bucket=c.bucket AND l.object_key=c.object_key)
   ON CONFLICT(bucket,object_key) DO NOTHING`,[JSON.stringify(eligible)])).rowCount;
 }
 return {state:apply?'ownership_mappings_committed_no_publication_change':'read_only_plan',objects:inventory.records.length,corroborated:eligible.length,registered,remaining:inventory.records.length-eligible.length,inventoryDigest:crypto.createHash('sha256').update(JSON.stringify(inventory.records)).digest('hex')};
}
if(process.argv[1]&&path.resolve(process.argv[1])===new URL(import.meta.url).pathname){
 const opts=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split('=')));if(!path.isAbsolute(opts['env-file']||'')||!path.isAbsolute(opts.receipt||''))throw new Error('explicit_paths_required');
 const env=dotenv.parse(fs.readFileSync(opts['env-file']));const url=new URL(env.DATABASE_URL);if(url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres')throw new Error('unexpected_target');
 process.env.SUPABASE_URL=env.SUPABASE_URL;
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});const report={startedAt:new Date().toISOString(),target:url.hostname};
 try{await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');await db.query("SET LOCAL lock_timeout='5s';SET LOCAL statement_timeout='20s'");
  if(opts.apply==='true')await db.query('LOCK TABLE owned_media_objects IN SHARE ROW EXCLUSIVE MODE');
  Object.assign(report,await registerCorroboratedHistoricalMedia(db,{apply:opts.apply==='true'}));await db.query('COMMIT');report.completedAt=new Date().toISOString();
 }catch(e){await db.query('ROLLBACK');report.error=e.code||e.message;throw e;}finally{await db.end();fs.writeFileSync(opts.receipt,JSON.stringify(report,null,2)+'\n',{mode:0o600});}
}
