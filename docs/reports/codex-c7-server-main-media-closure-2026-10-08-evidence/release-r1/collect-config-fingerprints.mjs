import fs from 'node:fs';import crypto from 'node:crypto';import {createRequire} from 'node:module';
const ev=process.cwd()+'/docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/release-r1/';const phase=process.argv[2]||'before';
const ids={API:'6c69ae7e-7a42-40a1-9cf7-45936d7e298c',dispatcher:'d1aadb19-79ef-4302-a31b-efa420cf9b0d',worker:'93baea88-56c5-4451-b0dd-e87c3256c05a'};
const keyPath='/tmp/rora-c7-config-fingerprint-key';if(!fs.existsSync(keyPath))fs.writeFileSync(keyPath,crypto.randomBytes(32),{mode:0o600});const salt=fs.readFileSync(keyPath);
const snapshots={};for(const [name,s] of Object.entries(ids)){
 const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:`Bearer ${process.env.BUILD_RAILWAY_TOKEN}`,'content-type':'application/json','user-agent':'Rora-C7-release/1'},body:JSON.stringify({query:'query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',variables:{p:'694d97d3-76cc-4fac-a1e0-1c376221b722',e:'85b92c97-449a-42ec-9919-0be2d81e43b8',s}})});
 const x=await r.json();if(!r.ok||x.errors)throw new Error('Railway variable read failed for '+name);
 const v=x.data.variables; snapshots[name]={key_count:Object.keys(v).length,keys:Object.keys(v).sort(),fingerprint:crypto.createHmac('sha256',salt).update(JSON.stringify(Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))))).digest('hex')};
}
const pg=createRequire('/home/iamnaym0ri/projects/rora-c7-closure/backend-logic/package.json')('pg');const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
try{
 await db.query('BEGIN READ ONLY');
 snapshots.smokeAccounts=(await db.query(`SELECT r.id,r.role,r.is_minor,r.age_band,(SELECT count(*)::int FROM push_installations i WHERE i.user_id=r.id AND i.disabled_at IS NULL AND i.detached_at IS NULL) AS attached_installations FROM rora r WHERE r.id IN (50,64) ORDER BY id`)).rows;
 snapshots.smokeThread=(await db.query('SELECT thread_id,user_id,role,closed_at FROM main_message_participants WHERE thread_id=208 ORDER BY user_id')).rows;
 await db.query('ROLLBACK');
 if(snapshots.smokeAccounts.length!==2||snapshots.smokeAccounts.some(a=>a.attached_installations!==0||a.is_minor===true||!['user','member',null].includes(a.role)))throw new Error('Smoke accounts no longer safe ordinary phone-less fixtures');
 if(snapshots.smokeThread.length!==2||snapshots.smokeThread.map(x=>Number(x.user_id)).join(',')!=='50,64')throw new Error('Smoke thread identity changed');
}finally{await db.end()}
snapshots.at_utc=new Date().toISOString();
if(phase==='after'){const prior=JSON.parse(fs.readFileSync(ev+'configuration-before.json'));for(const name of Object.keys(ids))if(prior[name].fingerprint!==snapshots[name].fingerprint)throw new Error('Unexpected configuration change '+name)}
fs.writeFileSync(ev+'configuration-'+phase+'.json',JSON.stringify(snapshots,null,2)+'\n');console.log(JSON.stringify({at:snapshots.at_utc,service_configuration_fingerprints_saved:true,smoke_accounts:snapshots.smokeAccounts,smoke_thread:snapshots.smokeThread,phase}));
