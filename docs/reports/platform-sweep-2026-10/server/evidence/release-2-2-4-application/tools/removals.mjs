// 070: no mutation or forced claim. Four IDs come from pinned 2.2.3 evidence and the Android receipt at R2.2.4.
import fs from 'node:fs';
import {BASE,IDS,ro} from './db.mjs';
const phase=process.argv[2]||'before';
const before=phase==='before'?null:JSON.parse(fs.readFileSync(BASE+'/p0/removals-before.json'));
const hashes=before?.rows.map(x=>x.key_fingerprint).filter(Boolean)||[];
const out={at:new Date().toISOString(),phase,...await ro('priv',async q=>({
 steps:await q("SELECT entity_id, completed_at IS NOT NULL done, completed_at,attempts,last_error_code,next_attempt_at FROM public.media_removal_steps WHERE kind='resource' AND entity_id=ANY($1) ORDER BY entity_id",[IDS]),
 openCounts:await q("SELECT last_error_code,count(*)::int n FROM public.media_removal_steps WHERE kind='resource' AND completed_at IS NULL GROUP BY 1 ORDER BY 1"),
 rows:await q("SELECT id,status,resource_type,storage_access_mode,storage_object_key IS NULL key_null,url IS NULL url_null,description IS NULL description_null,title='[deleted]' title_scrubbed,md5(storage_bucket||E'\\n'||storage_object_key) key_fingerprint FROM public.verse_resources WHERE id=ANY($1::uuid[]) ORDER BY id",[IDS]),
 referencedObjects:await q("SELECT count(*)::int n FROM storage.objects o JOIN public.verse_resources r ON r.storage_bucket=o.bucket_id AND r.storage_object_key=o.name WHERE r.id=ANY($1::uuid[])",[IDS]),
 originalObjects:phase==='before'?null:await q("SELECT count(*)::int n FROM storage.objects WHERE md5(bucket_id||E'\\n'||name)=ANY($1)",[hashes]),
 fences:phase==='before'?await q("SELECT coalesce(f.state,'absent') state,count(*)::int n FROM public.verse_resources r LEFT JOIN public.media_storage_fences f ON f.bucket=r.storage_bucket AND f.object_key=r.storage_object_key WHERE r.id=ANY($1::uuid[]) GROUP BY 1 ORDER BY 1",[IDS]):await q("SELECT state,count(*)::int n FROM public.media_storage_fences WHERE md5(bucket||E'\\n'||object_key)=ANY($1) GROUP BY 1 ORDER BY 1",[hashes])
 }))};
out.pass=out.steps.length===4&&out.rows.length===4&&out.referencedObjects[0].n===0&&(phase==='before'?out.steps.every(x=>!x.done)&&out.openCounts.reduce((n,x)=>n+x.n,0)===4:out.steps.every(x=>x.done)&&out.originalObjects[0].n===0&&out.rows.every(x=>x.key_null&&x.url_null&&x.description_null&&x.title_scrubbed));
fs.writeFileSync(BASE+'/'+(phase==='before'?'p0':'smoke')+'/removals-'+phase+'.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));if(!out.pass)process.exitCode=1;
