// Release 2.2.7 step 4, M-1 (proposal section 6 step 2): the P0 read (p0/catalog.json) decides; this re-reads it with the
// same SELECT (READ ONLY, rolled back) right after the worker deploy and records the decision. NULL -> no write.
import fs from 'node:fs';import {ro,save,BASE} from './db.mjs';
const p0=JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json'));
const r=await ro('operator',async q=>({m1:await q(p0.m1Sql)}));
const before=p0.operator.m1[0],now=r.m1[0];
const decision=before.active_mapping===null?'no_write_null_pin':['sfw-2026-10-06.1','sfw-2026-11-08.1'].includes(before.active_mapping)?'guarded_update':'stop_and_ask';
const o={at:new Date().toISOString(),sql:p0.m1Sql,p0Read:before,reRead:now,decision,rollbackValue:before.active_mapping,write:null,
 note:'Section 6 step 2: active_mapping NULL (no pin) -> the worker default sfw-2026-11-08.2 applies now; no write. Rollback value NULL: nothing to put back.',
 pass:decision==='no_write_null_pin'&&JSON.stringify(before)===JSON.stringify(now)&&now.active==='1'};
save('deploy/m1.json',o);console.log(JSON.stringify(o));if(!o.pass)process.exitCode=1;
