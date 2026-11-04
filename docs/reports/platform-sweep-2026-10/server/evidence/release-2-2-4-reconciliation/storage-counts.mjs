// Counts only, no object names/keys/content. Temporal windows do not establish ID-level identity.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const windows={ios_room:['01:10:30','01:10:50'],ios_post:['01:15:05','01:15:30'],android_room:['01:19:35','01:20:00'],android_post:['01:24:50','01:25:15'],android_discard:['02:28:35','02:29:00']};
const queries=[];
const out=await withReadOnly(async q=>{
 const r={};
 for(const [name,[a,b]] of Object.entries(windows)){
  const sql="SELECT sweep_audit.row_count('storage.objects','created_at',$1::timestamptz)-sweep_audit.row_count('storage.objects','created_at',$2::timestamptz) AS objects_remaining";
  const params=[`2026-11-03T${a}Z`,`2026-11-03T${b}Z`];queries.push({name,sql,params});r[name]=await q(name,sql,params);
 }
 return r;
});
out.queries=queries;fs.writeFileSync(new URL('storage-counts.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify(out,null,2)+'\n');
