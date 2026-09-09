// Read-only repeatable snapshot. Report counts only; no session envelopes,
// object URLs, messages, credentials or individual account details are written.
import fs from 'node:fs';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url)),env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const config=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8'}));
for(const k of ['SUPABASE_URL','RORA_TRUSTED_STORAGE_ORIGINS','RORA_MEDIA_REFERENCE_SECRET','SESSION_SECRET','RORA_PUBLIC_MEDIA_ORIGIN']){const v=config.services['6c69ae7e-7a42-40a1-9cf7-45936d7e298c'].variables[k];if(v)process.env[k]=typeof v==='string'?v:v.value;}
const {classifyMediaValue}=await import('../../../../backend-logic/mediaArch/mediaProjection.js');
const db=new(require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});
const pairs=[['rora_posts','media'],['user_profiles','profile_picture'],['user_profiles','banner_picture'],['user_profiles','background_image'],['verse_sub_accounts','profiledata'],['verse_sub_accounts','acc_settings'],['main_messages','attachments'],['dm_messages','attachments'],['verse_chat_messages','media_url'],['verse_boards','cover_image_url'],['verses','builder_config'],['verses','compiled_payload'],['saved_content','media_snapshot'],['verse_aesthetics_seed','image_url']];
const report={observedAt:new Date().toISOString(),columns:[],gaps:[]};
try{await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='20s'");
 report.storage=(await db.query('SELECT bucket_id,count(*)::int objects FROM storage.objects GROUP BY bucket_id ORDER BY bucket_id')).rows;
 report.ownerMetadata=(await db.query('SELECT bucket_id,count(*)::int objects,count(owner_id)::int with_owner_id,count(owner)::int with_owner FROM storage.objects GROUP BY bucket_id')).rows;
 report.registered=(await db.query('SELECT audience,count(*)::int objects,count(*) FILTER(WHERE deleted_at IS NOT NULL)::int deleted FROM owned_media_objects GROUP BY audience')).rows;
 report.resources=(await db.query("SELECT visibility,status,moderation_status,count(*)::int resources,count(storage_object_key)::int object_keys FROM verse_resources GROUP BY visibility,status,moderation_status")).rows;
 for(const [table,column] of pairs){await db.query('SAVEPOINT column_read');try{
  const {rows}=await db.query(`SELECT "${column}" value FROM public."${table}" WHERE "${column}" IS NOT NULL`);const counts={};const origins={};let urlRows=0;
  for(const row of rows){const urls=JSON.stringify(row.value).match(/https?:\/\/[^\s"'<>\\)\]}]+/g)||[];if(urls.length)urlRows++;
   for(const url of urls){if(url.includes('/storage/v1/')){const host=new URL(url).origin;origins[host]=(origins[host]||0)+1;}const parsed=classifyMediaValue(url);const key=parsed.class==='external_link'&&url.includes('/storage/v1/')?'unresolved_storage_reference':parsed.class;counts[key]=(counts[key]||0)+1;}
  }report.columns.push({table,column,scanned:rows.length,rowsWithUrls:urlRows,classes:counts,storageOrigins:origins});
 }catch(e){report.gaps.push({table,column,code:e.code});await db.query('ROLLBACK TO SAVEPOINT column_read');}await db.query('RELEASE SAVEPOINT column_read');}
 await db.query('COMMIT');
}finally{await db.end();fs.writeFileSync(new URL('../media-inventory-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report,null,2)+'\n');}
