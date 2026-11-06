// Existing worker connection only. No credential creation, role grant, variable write or mutation RPC.
import fs from 'node:fs';import crypto from 'node:crypto';import {BASE,pg} from './db.mjs';
const u=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;
const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(u.accessToken||u.token),'content-type':'application/json'},body:JSON.stringify({query:'query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',variables:{p:'694d97d3-76cc-4fac-a1e0-1c376221b722',e:'85b92c97-449a-42ec-9919-0be2d81e43b8',s:'93baea88-56c5-4451-b0dd-e87c3256c05a'}}),signal:AbortSignal.timeout(30000)});
const b=await r.json();if(!r.ok||b.errors)throw Error('Railway request failed: '+(b.errors?.[0]?.message||r.status));
const connectionString=b.data.variables.DATABASE_URL;if(!connectionString)throw Error('worker DATABASE_URL absent');
const c=new pg.Client({connectionString,application_name:'rora-release225-worker-read',statement_timeout:15000});let step='connect';const out={at:new Date().toISOString()};
try{
 await c.connect();step='read_only';await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 out.identity=(await c.query("SELECT current_user role,session_user session_role,current_setting('transaction_read_only') readonly,pg_has_role(current_user,'rora_media_worker','MEMBER') worker_member,has_function_privilege(current_user,'public.media_safety_provider_objects_v1(uuid,text)','EXECUTE') reader_execute")).rows[0];
 step='proof_reader';out.reader=(await c.query('SELECT public.media_safety_provider_objects_v1($1,$2) objects',[crypto.randomUUID(),'release225-nonexistent'])).rows;
 out.requiredRoleProven=out.identity.worker_member&&out.identity.readonly==='on'&&out.reader.length===1&&Array.isArray(out.reader[0].objects)&&out.reader[0].objects.length===0;
}catch(e){out.failure={step,code:e.code||e.name};out.requiredRoleProven=false;}
finally{await c.query('ROLLBACK').catch(()=>{});await c.end().catch(()=>{});}
fs.writeFileSync(BASE+'/apply/worker-runtime-33.json',JSON.stringify(out,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(out));if(!out.requiredRoleProven)process.exitCode=1;
