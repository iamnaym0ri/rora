// Test-only worker process: a fresh process each run, isolated PostgreSQL only.
import {execFileSync} from 'node:child_process';import pg from 'pg';
process.env.SUPABASE_URL='https://synthetic.example.test';process.env.SUPABASE_SERVICE_ROLE_KEY='synthetic';process.env.NODE_ENV='production';process.env.LOG_LEVEL='silent';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});await db.connect();
const adapter={rpc:async(name,args)=>{
 const queries={claim_media_invalidation_v1:['SELECT * FROM claim_media_invalidation_v1()',[]],finish_media_invalidation_v1:['SELECT finish_media_invalidation_v1($1,$2) value',[args?.p_token,args?.p_error]]};
 if(!queries[name])throw new Error('Unexpected test RPC');
 const [sql,values]=queries[name];try{const r=await db.query(sql,values);return {data:name.startsWith('claim')?r.rows:r.rows[0].value,error:null};}catch(e){return {data:null,error:e};}
}};
try {const {runMediaInvalidation}=await import('../../mediaArch/mediaInvalidation.js');const result=await runMediaInvalidation({db:adapter,purge:async()=>({outcome:process.argv[2]==='fail'?'failed':'accepted'})});process.stdout.write(JSON.stringify(result)+'\n');}finally{await db.end();}
