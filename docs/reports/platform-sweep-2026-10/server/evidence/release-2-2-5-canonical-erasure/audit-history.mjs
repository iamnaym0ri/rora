// Read-only continuation of the owner-authorized canonical audit. No account IDs/content emitted.
import fs from 'node:fs';
import {ro,env} from '../release-2-2-5-application/tools/db.mjs';
import {resolveEmail} from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/roraArch/contracts/protectedFields.js';
const findings=[];const safe=k=>/^[A-Za-z_][A-Za-z0-9_]{0,60}$/.test(k)?k:'[field]';
const result=await ro('operator',async q=>{
 const subjects=await q("SELECT a.id,a.username,a.name,a.email,a.email_enc FROM rora a JOIN account_deletion_requests r ON r.cleanup_user_id=a.id WHERE r.status='purging' AND r.purge_after<clock_timestamp()");
 if(subjects.length!==1)throw Error('due_count_changed');const s=subjects[0];const address=resolveEmail({row:s,env:env(),mode:'sealed'});
 const sub=(await q('SELECT id FROM verse_sub_accounts WHERE user_id=$1',[s.id])).map(x=>String(x.id));
 const refs=(await q('SELECT id::text ref FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT object_key FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT unnest(legacy_urls) FROM owned_media_objects WHERE owner_user_id=$1',[s.id])).map(x=>x.ref).filter(Boolean);
 const esc=x=>String(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const textHit=(v,n,min)=>n&&String(n).length>=min&&new RegExp('(^|[^\\p{L}\\p{N}_])'+esc(n)+'($|[^\\p{L}\\p{N}_])','iu').test(v);
 function scan(value,table,path=[],identity=false,persona=false){
  if(Array.isArray(value)){for(const v of value)scan(v,table,path,identity,persona);return;}
  if(value&&typeof value==='object'){for(const [k,v] of Object.entries(value)){const n=k.replaceAll('_','').toLowerCase();scan(v,table,[...path,safe(k)],/^(userids?|actorids?|ownerids?|subjectids?|userid|actoruserid|owneruserid|targetuserid|subjectuserid|linkeduserid|recipientuserid|senderuserid|updatedby|proposedby|approvedby|createdbyuserid)$/.test(n),/^(subaccountids?|personaid|verseSubaccountId)$/i.test(n));}return;}
  const kinds=[];if(identity&&String(value)===String(s.id))kinds.push('subject_account_reference');if(persona&&sub.includes(String(value)))kinds.push('subject_persona_reference');
  if(typeof value==='string'){if(textHit(value,s.username,3))kinds.push('subject_handle');if(textHit(value,s.name,4))kinds.push('subject_name');if(address&&value.toLowerCase().includes(address.toLowerCase()))kinds.push('subject_email');if(refs.some(r=>r.length>8&&value.includes(r)))kinds.push('owned_media_reference');}
  for(const category of kinds)findings.push({table,path:path.join('.'),category});
 }
 const counts={};for(const [table,column] of [['verse_configs','updated_by'],['verse_config_revisions','actor_id'],['verse_events','actor_id']]){
  const rows=await q(`SELECT to_jsonb(t)-$2::text document FROM public.${table} t WHERE ${column}=$1`,[s.id,column]);counts[table]=rows.length;for(const x of rows)scan(x.document,table);
 }
 return {rowsChecked:counts,subjectAddressChecked:Boolean(address),findings,pass:findings.length===0};
});
const out={at:new Date().toISOString(),...result};fs.writeFileSync(new URL('./history-audit.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));if(!out.pass)process.exitCode=1;
