// Bounded current-reference reconciliation. Resources and curated imports keep
// their separate authorities. No orphan or partial-URL ownership inference.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import dotenv from 'dotenv';
import { corroborateHistoricalOwner } from '../mediaArch/historicalMediaOwnership.js';
const args = Object.fromEntries(process.argv.slice(2).map(v => { const i=v.indexOf('='); return [v.slice(2,i),v.slice(i+1)]; }));
if (!['audit','repair'].includes(args.mode) || !path.isAbsolute(args['env-file']||'') || !path.isAbsolute(args.receipt||'')) throw new Error('explicit_audit_or_repair_env_receipt_required');
const env=dotenv.parse(fs.readFileSync(args['env-file'])), url=new URL(env.DATABASE_URL);
if (url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres') throw new Error('unexpected_production_target');
const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,statement_timeout:15000});
const receipt={observedAt:new Date().toISOString(),mode:args.mode,limit:50,dispositions:[]};
try {
 await db.connect();await db.query('BEGIN');
 const candidates=(await db.query(`SELECT s.bucket_id bucket,s.name object_key,
  '[]'::jsonb sources,true bytes_present FROM storage.objects s
 LEFT JOIN owned_media_objects o ON o.bucket=s.bucket_id AND o.object_key=s.name
 WHERE s.bucket_id='rora-media' AND o.id IS NULL
 AND NOT EXISTS(SELECT 1 FROM media_storage_references r WHERE r.bucket=s.bucket_id AND r.object_key=s.name
  AND r.source_table IN ('verse_resources','channel_hub_attachment_stages','channel_hub_message_attachments'))
 ORDER BY s.name LIMIT 50`)).rows;
 // The index cannot enumerate an unregistered legacy URL. Check these bounded
 // objects against exact current parent values using the gateway's matcher.
 // Return references only, not post/profile/message content.
 const tables=['rora_posts','user_profiles','verse_sub_accounts','main_messages','dm_messages','verse_chat_messages','verse_boards','verses'];
 for(const object of candidates) {
  for(const table of tables) {
   const rows=(await db.query(`WITH candidate AS (
     SELECT jsonb_populate_record(NULL::owned_media_objects,jsonb_build_object('id',gen_random_uuid(),'bucket',$1::text,'object_key',$2::text,'legacy_urls','[]'::jsonb)) o
    ) SELECT x.r->>'id' id,x.r->>'owner' owner FROM public.${table} parent,candidate,
     LATERAL (SELECT media_reference_row_v1($3,to_jsonb(parent)) r) x
    WHERE (x.r->>'active')::boolean AND media_value_references_v1(x.r->'media',candidate.o) LIMIT 20`,[object.bucket,object.object_key,table])).rows;
   object.sources.push(...rows.map(r=>({...r,table})));
  }
 }
 const domains={rora_posts:'post',user_profiles:'profile',verse_sub_accounts:'persona',main_messages:'main_message',verse_boards:'board'};
 for (const row of candidates) {
  const owner=corroborateHistoricalOwner({bucket:row.bucket,objectKey:row.object_key,sources:row.sources.map(s=>({domain:domains[s.table],id:s.id,owner:s.owner}))});
  let disposition=!row.bytes_present?'missing_bytes':!owner?'ownership_not_corroborated':'eligible_exact_reference_repair';
  let objectId;
  if(owner&&row.bytes_present&&args.mode==='repair') {
   const result=await db.query(`INSERT INTO owned_media_objects(bucket,object_key,owner_user_id,audience,provenance)
    SELECT $1,$2,$3,'owner','upload_reference_repair' WHERE NOT media_account_unavailable_v1($3)
    AND EXISTS(SELECT 1 FROM storage.buckets WHERE id=$1 AND public=false)
    ON CONFLICT(bucket,object_key) DO NOTHING RETURNING id`,[row.bucket,row.object_key,owner]);
   objectId=result.rows[0]?.id;disposition=objectId?'technical_registration_repaired':'current_authority_changed';
  }
  // Do not publish private URLs, user IDs or correspondence in the receipt.
  receipt.dispositions.push({sourceTables:[...new Set(row.sources.map(s=>s.table))],disposition,...(objectId?{objectId}:{})});
 }
 receipt.unregisteredStorageSummary=(await db.query(`SELECT s.bucket_id,count(*)::int objects FROM storage.objects s LEFT JOIN owned_media_objects o ON o.bucket=s.bucket_id AND o.object_key=s.name
 WHERE s.bucket_id IN ('rora-media','rora-resource-private') AND o.id IS NULL GROUP BY s.bucket_id`)).rows;
 receipt.note='Unregistered storage includes Resource/attachment objects with separate authority and possible orphans; it is not a count of broken images. No independent assets are altered.';
 await db.query(args.mode==='repair'?'COMMIT':'ROLLBACK');receipt.complete=true;
} catch(error){await db.query('ROLLBACK').catch(()=>{});receipt.error={code:error.code||error.message};process.exitCode=1;}
finally{await db.end();fs.writeFileSync(args.receipt,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});}
