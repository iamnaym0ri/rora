// Real PostgREST 14.12 + Supabase PostgREST client, isolated PostgreSQL17.6.
// Only synthetic credentials and rows. No production environment loading.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import pg from 'pg';
import {createHmac} from 'node:crypto';
import {PostgrestClient} from '@supabase/postgrest-js';
const ip=name=>execFileSync('docker',['inspect',name,'--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const host=ip('rora-legal-rehearsal-20260907'),base=`http://${ip('rora-legal-rest-rehearsal-20260907')}:3000`;
const secret='synthetic-legal-rehearsal-only-secret-20260907';
const token=role=>{const body=[{alg:'HS256',typ:'JWT'},{role,exp:Math.floor(Date.now()/1000)+600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');return body+'.'+createHmac('sha256',secret).update(body).digest('base64url');};
const rest=role=>new PostgrestClient(base,{headers:{Authorization:'Bearer '+token(role)}});
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'}),service=rest('service_role');
let original;
const checks=[];const check=async(name,fn)=>{await fn();checks.push({name,result:'passed'});process.stdout.write(`PASS ${name}\n`);};
try{await db.connect();
 original={authority:(await db.query('SELECT * FROM audience_processing_authority')).rows[0],ledger:(await db.query('SELECT * FROM audience_release_ledger')).rows,snapshots:(await db.query('SELECT * FROM audience_protected_snapshots')).rows};
 await db.query("DELETE FROM audience_protected_snapshots;DELETE FROM audience_release_ledger;UPDATE audience_processing_authority SET enabled=true,purpose_reference='synthetic:rest-adapter',approved_by='synthetic:operator',privacy_document_id=(SELECT privacy_id FROM legal_current_documents),valid_until=now()+interval '1 hour',retention_days=30");
 await db.query("NOTIFY pgrst, 'reload schema'");
await check('unauthorized JWT roles cannot read audience raw records or protected tables',async()=>{
 for(const role of ['anon','authenticated'])for(const table of ['platform_audience_daily','audience_protected_snapshots','admin_record_controls']){
  const result=await rest(role).from(table).select('*').limit(1);assert.ok(result.error,`${role}:${table}`);assert.ok([401,403].includes(result.status));
 }
});
await check('service role cannot bypass the protected snapshot RPC using table access',async()=>{
 for(const table of ['audience_processing_authority','audience_protected_snapshots','audience_release_ledger'])assert.ok((await service.from(table).select('*')).error);
});
await check('session JSON projection returns only required fields through real adapter',async()=>{
 const sid='legal-rest-synthetic-fixture';await db.query("INSERT INTO session(sid,sess,expire) VALUES($1,$2,now()+interval '1 hour')",[sid,JSON.stringify({user:{id:88005,email:'DO_NOT_RETURN@example.test'},lastActivity:123456789,cookie:{secret:'DO_NOT_RETURN'},csrfToken:'DO_NOT_RETURN'})]);
 try{const result=await service.from('session').select('userId:sess->user->>id,lastActivity:sess->>lastActivity').eq('sid',sid);
  assert.equal(result.error,null);assert.deepEqual(result.data,[{userId:'88005',lastActivity:'123456789'}]);assert.ok(!JSON.stringify(result.data).includes('DO_NOT_RETURN'));
 }finally{await db.query('DELETE FROM session WHERE sid=$1',[sid]);}
});
await check('protected snapshot RPC and range return real JSON shapes; repeated refresh is frozen',async()=>{
 const day=(await db.query("SELECT (now() AT TIME ZONE 'UTC')::date::text AS snapshot_date")).rows[0].snapshot_date;
 const first=await service.rpc('release_audience_snapshot_v1',{p_day:day}),again=await service.rpc('release_audience_snapshot_v1',{p_day:day});
 assert.equal(first.error,null);assert.deepEqual(first.data,again.data);assert.equal(first.data.day,day);
 const range=await service.rpc('read_audience_snapshots_v1',{p_from:day,p_to:day});assert.equal(range.error,null);assert.deepEqual(range.data,[first.data]);
});
}finally{
 if(original){await db.query('DELETE FROM audience_protected_snapshots;DELETE FROM audience_release_ledger');
  for(const row of original.ledger)await db.query('INSERT INTO audience_release_ledger SELECT (jsonb_populate_record(NULL::audience_release_ledger,$1::jsonb)).*',[row]);
  for(const row of original.snapshots)await db.query('INSERT INTO audience_protected_snapshots SELECT (jsonb_populate_record(NULL::audience_protected_snapshots,$1::jsonb)).*',[row]);
  await db.query('DELETE FROM audience_processing_authority');await db.query('INSERT INTO audience_processing_authority SELECT (jsonb_populate_record(NULL::audience_processing_authority,$1::jsonb)).*',[original.authority]);}
 await db.end();fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/rest-adapter-proof.json',import.meta.url),JSON.stringify({environment:'network-isolated, synthetic data only',postgres:'17.6',postgrest:'14.12',runtime:process.version,checks},null,2)+'\n');}
