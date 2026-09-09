// Storage restoration is private and quarantined. A live object's presence
// permits recovery staging; it never proves a public audience or ownership.
import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';
import {snapshotHash,validateRestoreSnapshot,restorationObjectDecision} from '../../backend-logic/shared/restorePrivacy.js';
import {logger} from '../../backend-logic/shared/logger.js';
export async function importQuarantinedStorage({directory,snapshot,request}){
 validateRestoreSnapshot(snapshot);const root=await fs.realpath(directory);
 const manifest=JSON.parse(await fs.readFile(path.join(root,'storage-manifest.json'),'utf8'));
 const counts={uploaded:0,excludedRemoved:0,excludedAbsent:0,failed:0,state:'quarantine_only'};
 const buckets=await request('/bucket');if(!Array.isArray(buckets))throw new Error('storage_bucket_list_failed');
 for(const b of manifest.buckets){
  if(!/^[a-zA-Z0-9_-]+$/.test(b.id))throw new Error('unsafe_bucket_name');
  if(buckets.some(x=>x.id===b.id))await request('/bucket/'+encodeURIComponent(b.id),'PUT',{public:false});
  else await request('/bucket','POST',{id:b.id,name:b.id,public:false});
  const current=await request('/bucket/'+encodeURIComponent(b.id));if(current.public!==false)throw new Error('restore_bucket_must_be_private');
  for(const o of b.objects){
   validateRestoreSnapshot(snapshot); // A long restore must refresh its authority.
   if(typeof o.key!=='string'||o.key.startsWith('/')||o.key.includes('\\')||o.key.split('/').some(p=>!p||p==='.'||p==='..')||/[\x00-\x1f]/.test(o.key))throw new Error('unsafe_object_key');
   const decision=restorationObjectDecision(snapshot,b.id,o.key);
   if(decision==='exclude_removed'){counts.excludedRemoved++;continue;}
   if(decision!=='quarantine_only'){counts.excludedAbsent++;continue;}
   if(!o.sha256){counts.failed++;continue;}
   const src=await fs.realpath(path.join(root,'objects',b.id,o.key));if(!src.startsWith(root+path.sep))throw new Error('object_outside_bundle');
   const bytes=await fs.readFile(src);if(snapshotHash(bytes)!==o.sha256)throw new Error('restore_object_hash_mismatch');
   const endpoint='/object/'+encodeURIComponent(b.id)+'/'+o.key.split('/').map(encodeURIComponent).join('/');
   // Idempotent upsert. Any failed request aborts; rerun only after repairing
   // the failure and refreshing the authority if its one-hour window expired.
   await request(endpoint,'POST',bytes,o.mime||'application/octet-stream');counts.uploaded++;
  }
 }
 if(counts.failed)throw new Error('incomplete_storage_bundle');return counts;
}
async function main(){
 const args=Object.fromEntries(process.argv.slice(2).map(a=>{const i=a.indexOf('=');return[a.slice(2,i),a.slice(i+1)];}));
 for(const key of ['directory','authority','database-receipt','env-file'])if(!path.isAbsolute(args[key]||''))throw new Error('explicit_quarantine_artifacts_required');
 const info=JSON.parse(execFileSync('docker',['inspect',args.container],{encoding:'utf8'}))[0];
 if(info.Config.Labels?.['rora.restore']!=='quarantine'||Object.keys(info.HostConfig.PortBindings||{}).length)throw new Error('unpublished_quarantine_container_required');
 const nets=Object.entries(info.NetworkSettings.Networks);if(!nets.length)throw new Error('internal_network_required');
 for(const [name] of nets){if(!JSON.parse(execFileSync('docker',['network','inspect',name],{encoding:'utf8'}))[0].Internal)throw new Error('restore_network_has_external_egress');}
 const origin=new URL(args.origin);if(origin.protocol!=='http:'||!nets.some(([,n])=>n.IPAddress===origin.hostname)||origin.pathname!=='/'||origin.username||origin.password)throw new Error('quarantine_storage_origin_required');
 const raw=await fs.readFile(args.authority);if(snapshotHash(raw)!==args['authority-sha'])throw new Error('restore_authority_hash_mismatch');
 const snapshot=validateRestoreSnapshot(JSON.parse(raw)),receipt=JSON.parse(await fs.readFile(args['database-receipt'],'utf8'));
 if(receipt.state!=='quarantine_only'||receipt.authoritySha!==args['authority-sha'])throw new Error('database_overlay_receipt_required');
 const env=Object.fromEntries((await fs.readFile(args['env-file'],'utf8')).split('\n').filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1).trim()]));
 if(!env.SERVICE_ROLE_KEY)throw new Error('quarantine_storage_credential_required');
 const request=async(endpoint,method='GET',body,mime)=>{
  const r=await fetch(origin.origin+'/storage/v1'+endpoint,{method,headers:{apikey:env.SERVICE_ROLE_KEY,authorization:'Bearer '+env.SERVICE_ROLE_KEY,'content-type':mime||'application/json','x-upsert':'true'},body:body?(Buffer.isBuffer(body)?body:JSON.stringify(body)):undefined,signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Object.assign(new Error('quarantine_storage_request_failed'),{code:'storage_'+r.status});return r.json();
 };
 const result=await importQuarantinedStorage({directory:args.directory,snapshot,request});logger.info({result,context:'restoreStorage'},'Storage recovery staged privately; no publication');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(err=>{logger.error({err,context:'restoreStorage'},'Restore stopped; destination remains quarantined');process.exitCode=1;});
