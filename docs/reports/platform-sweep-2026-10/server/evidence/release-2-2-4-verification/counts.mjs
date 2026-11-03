// Counts through the dedicated audit role only. No direct content reads or privileged fallback.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={
 removal_total:"SELECT sweep_audit.row_count('public.media_removal_steps') AS n",
 removal_completed:"SELECT sweep_audit.row_count('public.media_removal_steps','completed_at','-infinity') AS n",
 removal_next_attempt_set:"SELECT sweep_audit.row_count('public.media_removal_steps','next_attempt_at','-infinity') AS n",
 withholds_total:"SELECT sweep_audit.row_count('public.media_object_withholds') AS n",
 withholds_released:"SELECT sweep_audit.row_count('public.media_object_withholds','released_at','-infinity') AS n",
 recheck_control_count:"SELECT sweep_audit.row_count('public.media_recheck_control') AS n",
 recheck_mode_catalog:"SELECT pg_get_functiondef('public.media_recheck_status_v1()'::regprocedure) AS definition",
 essential_errors:"SELECT value,row_count FROM sweep_audit.value_counts('public.essential_worker_state','error_code')"
};
const out=await withReadOnly(async q=>{const r={};for(const [k,s]of Object.entries(queries))r[k]=await q(k,s);return r;});
out.queries=queries;out.at=new Date().toISOString();
if(out.result.removal_total.ok&&out.result.removal_completed.ok)out.openRemovalSteps=Number(out.result.removal_total.rows[0].n)-Number(out.result.removal_completed.rows[0].n);
if(out.result.withholds_total.ok&&out.result.withholds_released.ok)out.activeWithholds=Number(out.result.withholds_total.rows[0].n)-Number(out.result.withholds_released.rows[0].n);
fs.writeFileSync(new URL('counts.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
