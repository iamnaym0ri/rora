// Follow-up for the five pre-release catalog comparisons: retain every old row,
// allowing only additions separately verified against the 31-42 postmigration receipts.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const root='docs/reports/platform-sweep-2026-10/server/evidence/';
const read=(ref,p)=>JSON.parse(execFileSync('git',['show',ref+':'+root+p],{maxBuffer:20*1024*1024}));
const old=read('ddfbe34e8a03efd6bb8284e139cfc19375f7c678','release-2-2-4-application/apply/catalog-after.json');
const after=read('c9f168872788876c62354c691bb503ab2969e988','release-2-2-5-application/apply/verify-41.json').catalog;
const last=read('c9f168872788876c62354c691bb503ab2969e988','release-2-2-5-canonical-erasure-application/catalog-after.json');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const keys={tables:x=>x.name,columns:x=>x.name+'/'+x.column_name,constraints:x=>x.table_name+'/'+x.name,indexes:x=>x.tablename+'/'+x.indexname,triggers:x=>x.table_name+'/'+x.name};
const allowed={
 tables:new Set(['provider_gif_clearances','verse_text_post_operations','account_deletion_verifications','canonical_erasure_context']),
 columns:new Set([...after.columns.map(x=>x.table_name+'/'+x.name),...last.columns.map(x=>'canonical_erasure_context/'+x.name)]),
 constraints:new Set([...after.constraints.map(x=>x.table_name+'/'+x.name),...last.constraints.map(x=>'canonical_erasure_context/'+x.name)]),
 indexes:new Set([...after.indexes.map(x=>x.table_name+'/'+x.name),...last.indexes.map(x=>'canonical_erasure_context/'+x.name)]),
 triggers:new Set(['verse_configs/verse_configs_erasure_actor_only'])
};
const queries=[],checks=[];
const raw=await withReadOnly(async q=>{
 for(const name of Object.keys(keys)){
  const sql=old.queries[name];queries.push({label:name,sql,params:[]});const r=await q(name,sql);
  if(!r.ok){checks.push({name,pass:false,code:r.code});continue}
  const was=new Set(old.facts[name].map(hash)),now=new Set(r.rows.map(hash));
  const missing=old.facts[name].filter(x=>!now.has(hash(x))),added=r.rows.filter(x=>!was.has(hash(x)));
  const unexpected=added.filter(x=>!allowed[name].has(keys[name](x)));
  checks.push({name,baselineRows:was.size,currentRows:now.size,baselinePreserved:missing.length===0,addedNames:added.map(keys[name]),missingNames:missing.map(keys[name]),unexpectedNames:unexpected.map(keys[name]),sha256:hash(r.rows),pass:missing.length===0&&unexpected.length===0});
 }
 return {};
});
const out={at:new Date().toISOString(),identity:raw.sessionRole,readOnly:raw.readOnly,queries,checks,pass:raw.sessionRole==='rora_audit_ro'&&raw.readOnly==='on'&&checks.every(x=>x.pass),explanation:'Initial literal full-catalog comparison included the expected new tables/columns/indexes/constraints/trigger. This follow-up preserves every old row and permits only named additions proven in the separate exact 31-42 checks. No product/schema change.'};
fs.writeFileSync(new URL('baseline.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify(out)+'\n');if(!out.pass)process.exitCode=1;
