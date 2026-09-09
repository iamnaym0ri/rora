// Read-only inventory. Private output contains identifiers/references, never
// message text or credential envelopes. No origin is inferred from user input.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import pg from 'pg';import dotenv from 'dotenv';
import {resolveTrustedStorageUrl,resolveOwnMediaUrl} from '../mediaArch/mediaReference.js';
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
export async function inventoryHistoricalMedia(db){
 const objects=(await db.query('SELECT bucket_id,name FROM storage.objects ORDER BY bucket_id,name')).rows;
 const byKey=new Map(objects.map(o=>[o.bucket_id+'\0'+o.name,{bucket:o.bucket_id,objectKey:o.name,urls:new Set(),owners:new Set(),domains:new Set(),sources:[]} ]));
 const queries=[
  ['post',"SELECT id::text id,user_id::text owner,media value FROM rora_posts WHERE media IS NOT NULL"],
  ['profile',"SELECT id::text id,user_id::text owner,jsonb_build_array(profile_picture,banner_picture,background_image) value FROM user_profiles"],
  ['persona',"SELECT id::text id,user_id::text owner,jsonb_build_array(profiledata,acc_settings) value FROM verse_sub_accounts"],
  ['main_message',"SELECT id::text id,sender_id::text owner,coalesce(attachments,meta->'attachments') value FROM main_messages"],
  ['verse_dm',"SELECT m.id::text id,a.user_id::text owner,m.media_storage_provider,m.media_storage_bucket,m.media_storage_object_key,m.thread_id::text thread_id,jsonb_build_array(m.attachments,m.media_url) value FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id"],
  ['chat',"SELECT m.id::text id,a.user_id::text owner,to_jsonb(m.media_url) value FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id"],
  ['board',"SELECT b.id::text id,a.user_id::text owner,jsonb_build_array(b.cover_image_url,b.cover_media_url) value FROM verse_boards b JOIN verse_sub_accounts a ON a.id=b.subaccount_id"],
  ['design',"SELECT verse_id::text id,owner_user_id::text owner,jsonb_build_array(builder_config,compiled_payload) value FROM verses"],
  ['seed',"SELECT id::text id,NULL::text owner,to_jsonb(image_url) value FROM verse_aesthetics_seed"],
 ];
 let missing=0,unresolved=0;
 const walk=(value,fn)=>{if(typeof value==='string')fn(value);else if(Array.isArray(value))value.forEach(v=>walk(v,fn));else if(value&&typeof value==='object')Object.values(value).forEach(v=>walk(v,fn));};
 for(const [domain,sql] of queries)for(const row of (await db.query(sql)).rows){
  walk(row.value,url=>{const parsed=resolveTrustedStorageUrl(url)||resolveOwnMediaUrl(url);
   if(!parsed){if(typeof url==='string'&&url.includes('/storage/v1/object/'))unresolved++;return;}
   const item=byKey.get(parsed.bucket+'\0'+parsed.objectKey);if(!item){missing++;return;}
   item.urls.add(url.split('?')[0]);if(row.owner)item.owners.add(row.owner);item.domains.add(domain);
   const proof={domain,id:row.id,owner:row.owner,rowSha:sha(JSON.stringify(row.value)),...(domain==='verse_dm'?{durableUpload:row.media_storage_provider==='supabase'&&row.media_storage_bucket===item.bucket&&row.media_storage_object_key===item.objectKey&&item.objectKey.startsWith('verse/')&&item.objectKey.includes('/dm/'+row.thread_id+'/')}:{})};
   if(!item.sources.some(s=>s.domain===domain&&s.id===row.id))item.sources.push(proof);
  });
 }
 // Durable provider/domain rows also cover objects that never used public URLs.
 for(const [domain,sql] of [
  ['resource',"SELECT id::text id,coalesce(created_by_user_id,(SELECT user_id FROM verse_sub_accounts WHERE verse_sub_accounts.id=created_by_subaccount_id))::text owner,storage_bucket bucket,storage_object_key key FROM verse_resources WHERE storage_object_key IS NOT NULL"],
  ['channel_attachment',"SELECT id::text id,actor_user_id::text owner,storage_bucket bucket,storage_object_key key FROM channel_hub_attachment_stages"],
  ['licensed_seed',"SELECT id::text id,NULL::text owner,'rora-media'::text bucket,storage_object_key key,can_store_binary,hotlink_only,status,moderation_status,license_type FROM verse_seed_assets WHERE storage_object_key IS NOT NULL"],
 ])for(const row of (await db.query(sql)).rows){
  const item=byKey.get(row.bucket+'\0'+row.key);if(!item){missing++;continue;}
  if(row.owner)item.owners.add(row.owner);item.domains.add(domain);
  item.sources.push({domain,id:row.id,owner:row.owner,rowSha:sha(JSON.stringify(row)),...(domain==='licensed_seed'?{licenseType:row.license_type,canStoreBinary:row.can_store_binary,hotlinkOnly:row.hotlink_only,status:row.status,moderationStatus:row.moderation_status}:{})});
 }
 const records=[...byKey.values()].map(o=>{
  // This is a candidate, NOT ownership approval. A copied URL and row author
  // alone cannot prove authorship. Review concrete upload/import evidence.
  return {...o,urls:[...o.urls].sort(),owners:[...o.owners].sort(),domains:[...o.domains].sort(),state:!o.sources.length?'unreferenced_requires_review':o.owners.size!==1?'shared_or_unattributed_requires_review':'single_owner_candidate_requires_provenance'};
 });
 return {version:1,capturedAt:new Date().toISOString(),state:'inventory_only_no_access_granted',unresolved,missing,records};
}
if(process.argv[1]&&path.resolve(process.argv[1])===new URL(import.meta.url).pathname){
 const opts=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split('=')));
 if(!path.isAbsolute(opts['env-file']||'')||!path.isAbsolute(opts.output||''))throw new Error('absolute_private_paths_required');
 const env=dotenv.parse(fs.readFileSync(opts['env-file']));const u=new URL(env.DATABASE_URL);
 if(u.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||u.pathname!=='/postgres')throw new Error('unexpected_target');
 process.env.SUPABASE_URL=env.SUPABASE_URL;process.env.RORA_PUBLIC_MEDIA_ORIGIN='https://api.rorasocial.com';
 const out=path.resolve(opts.output),parent=path.dirname(out),repo=path.resolve(new URL('../../',import.meta.url).pathname);
 if(out.startsWith(repo+path.sep)||fs.realpathSync(parent)!==parent||(fs.statSync(parent).mode&0o077))throw new Error('private_directory_outside_checkout_required');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});
 try{await db.connect();await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='20s'");const report=await inventoryHistoricalMedia(db);await db.query('COMMIT');
  const bytes=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(out,bytes,{flag:'wx',mode:0o600});
  const states={};for(const r of report.records)states[r.state]=(states[r.state]||0)+1;
  process.stdout.write(JSON.stringify({capturedAt:report.capturedAt,sha256:sha(bytes),objects:report.records.length,states,unresolved:report.unresolved,missing:report.missing,privateOutput:out})+'\n');
 }finally{await db.end();}
}
