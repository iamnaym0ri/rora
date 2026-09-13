// Read-only authority capture. Contains restricted identifiers/corrections;
// save outside the repository, 0600, never in the public evidence report.
import fs from 'node:fs/promises';import path from 'node:path';import pg from 'pg';import dotenv from 'dotenv';
import {privateCaseDirectory} from '../shared/privacyResponse.js';import {snapshotHash} from '../shared/restorePrivacy.js';import {logger} from '../shared/logger.js';
const args=Object.fromEntries(process.argv.slice(2).map(a=>{const i=a.indexOf('=');return[a.slice(2,i),a.slice(i+1)];}));
async function main(){
 if(!path.isAbsolute(args['env-file']||'')||!path.isAbsolute(args.directory||''))throw new Error('explicit_private_paths_required');
 const dir=await privateCaseDirectory(args.directory),env=dotenv.parse(await fs.readFile(args['env-file']));const url=new URL(env.DATABASE_URL);
 if(url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres')throw new Error('unexpected_authority_target');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_restore_authority_capture'});
 try{await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='30s'");
 const snapshot={schema:3,capturedAt:new Date().toISOString(),authorityReference:'production-postgres:'+new Date().toISOString()};
 snapshot.accounts=(await db.query('SELECT id,account_is_hidden(id) hidden FROM rora ORDER BY id')).rows;
 snapshot.removedMedia=(await db.query('SELECT * FROM media_erasure_ledger ORDER BY bucket,object_key')).rows;
 snapshot.liveObjects=[];
 let cursor=['',''];
 for(;;){
  const page=(await db.query(`SELECT o.bucket_id bucket,o.name object_key FROM storage.objects o
    WHERE (o.bucket_id,o.name)>($1,$2) AND NOT EXISTS(SELECT 1 FROM media_storage_fences f
      WHERE f.bucket=o.bucket_id AND f.object_key=o.name AND f.state<>'live')
    ORDER BY o.bucket_id,o.name LIMIT 100`,cursor)).rows;
  snapshot.liveObjects.push(...page);if(page.length<100)break;
  const last=page.at(-1);cursor=[last.bucket,last.object_key];
 }
 snapshot.currentControls=[];
 for(const [table,where] of [['safety_media_holds','expires_at>clock_timestamp()'],['copyright_use_restrictions','active'],['copyright_media_holds','expires_at>clock_timestamp()'],['verse_platform_containment','true'],['media_storage_fences',"state<>'live'"]]){
  const rows=(await db.query(`SELECT to_jsonb(t) record FROM public.${table} t WHERE ${where}`)).rows;
  snapshot.currentControls.push(...rows.map(row=>({table,record:row.record})));
 }
 snapshot.verseStates=(await db.query('SELECT verse_id,status,visibility FROM verses ORDER BY verse_id')).rows;
 snapshot.closedRightsRecords=(await db.query('SELECT * FROM legal_closed_rights_records ORDER BY case_id')).rows;
 snapshot.adminControls=(await db.query('SELECT * FROM admin_record_controls ORDER BY record_kind,record_key')).rows;
 snapshot.reviewedRecords=[];
 for(const c of snapshot.adminControls.filter(c=>c.state!=='removed'&&['note','audit'].includes(c.record_kind))){
  const table=c.record_kind==='note'?'user_case_notes':'privilege_audit_log';
  const {rows}=await db.query(`SELECT to_jsonb(t) record FROM ${table} t WHERE id::text=$1`,[c.record_key]);
  if(rows[0])snapshot.reviewedRecords.push({kind:c.record_kind,key:c.record_key,record:rows[0].record});
 }
 await db.query('COMMIT');const bytes=JSON.stringify(snapshot)+'\n';await fs.writeFile(path.join(dir,'restore-authority.json'),bytes,{flag:'wx',mode:0o600});
 logger.info({sha256:snapshotHash(bytes),accounts:snapshot.accounts.length,removedMedia:snapshot.removedMedia.length,reviewedRecords:snapshot.reviewedRecords.length,context:'restoreAuthority'},'Fresh restricted authority captured; no data restored');
 }finally{await db.end();}
}
main().catch(err=>{logger.error({err,context:'restoreAuthority'},'Authority capture failed');process.exitCode=1;});
