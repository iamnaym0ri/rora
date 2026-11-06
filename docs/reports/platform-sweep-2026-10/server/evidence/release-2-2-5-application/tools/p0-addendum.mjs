import fs from 'node:fs';
import {BASE,ro,source,snapshot,save,SRC} from './migration-common.mjs';
const old=JSON.parse(fs.readFileSync(SRC+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/catalog-before.json'));
const guards=[...source(41).matchAll(/md5\(pg_get_functiondef\('([^']+)'::regprocedure\)\)<>'([a-f0-9]+)'/g)];
const checks=[];
const result=await ro('audit',async q=>{
 for(const m of guards){const row=(await q('SELECT md5(pg_get_functiondef($1::regprocedure)) hash',[m[1]]))[0];checks.push({name:m[1],pass:row.hash===m[2]});}
 const present=(await q("SELECT to_regclass('public.account_deletion_verifications') IS NOT NULL present"))[0].present;
 checks.push({name:'new verification table absent',pass:!present});
 const locks=await q("SELECT c.relname name,l.mode,l.granted,count(*)::int count FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE c.relname=ANY($1) AND l.pid<>pg_backend_pid() GROUP BY 1,2,3",[['account_deletion_requests','account_cleanup_steps','admin_record_controls','admin_retention_rules','user_case_notes','privilege_audit_log']]);
 return {locks,catalog:await snapshot(q)};
});
const staff=await ro('operator',async q=>({rules:await q(old.queries.rules),columns:await q(old.queries.columns,[[...new Set(old.columns.map(x=>x.table_name))]])}));
checks.push({name:'staff columns unchanged',pass:JSON.stringify(staff.columns)===JSON.stringify(old.columns)},{name:'staff retention rules unchanged',pass:JSON.stringify(staff.rules)===JSON.stringify(old.rules)});
const out={at:new Date().toISOString(),...result,staff,checks,pass:checks.every(x=>x.pass)};
save('p0/addendum-catalog.json',out);save('p0/schema-before.json',result.catalog);
console.log(JSON.stringify({at:out.at,pass:out.pass,checks,locks:result.locks}));if(!out.pass)process.exitCode=1;
