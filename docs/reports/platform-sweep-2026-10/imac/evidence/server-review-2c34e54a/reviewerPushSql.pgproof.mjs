// Independent registration-overlap proof: real model, two service_role
// connections, disposable PostgreSQL via pgRestSubset (not PostgREST).
import assert from 'node:assert/strict';
import pg from 'pg';
import {writeFileSync} from 'node:fs';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
import {createPgRestSubset} from './helpers/pgRestSubset.mjs';
import {touchAttachment, recordInstallationTimeZone, currentInstallationTimeZone,stampMicros} from '../pushArch/pushInstallationModel.js';
import {quietHoursActive} from '../roraArch/contracts/minorQuietHours.js';
pg.types.setTypeParser(1184,v=>v);
const box=await startDisposablePostgres('reviewer-push');
const c1=new pg.Client({connectionString:box.connectionString}), c2=new pg.Client({connectionString:box.connectionString});
const checks=[];
const installationId='9f1c7c22-0000-4000-8000-00000000abcd';
const args={installationId,userId:11,expectedRevision:4,expectedLabel:null,expectedSeen:'2026-09-23T11:00:00Z'};
try{
 await c1.connect();await c2.connect();
 await c1.query(`CREATE ROLE service_role NOLOGIN BYPASSRLS;
 CREATE TABLE push_installations(id uuid default gen_random_uuid(),installation_id text primary key,platform text,provider text,app_namespace text,environment text,token_hash text,token_updated_at timestamptz,user_id bigint,attachment_revision bigint,attached_at timestamptz,detached_at timestamptz,detached_reason text,notifications_enabled boolean,expires_at timestamptz,last_seen_at timestamptz,failure_count integer,disabled_at timestamptz,disabled_reason text,created_at timestamptz,session_ref text,binding_confirmed_at timestamptz,time_zone text,time_zone_reported_at timestamptz);
 ALTER TABLE push_installations ENABLE ROW LEVEL SECURITY;
 GRANT USAGE ON SCHEMA public TO service_role;
 GRANT SELECT,INSERT,UPDATE,DELETE ON push_installations TO service_role;`);
 await c1.query('SET ROLE service_role');await c2.query('SET ROLE service_role');
 assert.equal((await c1.query('select current_user')).rows[0].current_user,'service_role');
 const db1=createPgRestSubset(c1),db2=createPgRestSubset(c2);
 for(const newerZoneFails of [false,true]){
  await c1.query('DELETE FROM push_installations');
  await c1.query(`INSERT INTO push_installations(installation_id,user_id,attachment_revision,last_seen_at,session_ref,disabled_at) VALUES ($1,11,4,$2,null,null)`,[installationId,args.expectedSeen]);
  let newerGeneration,oldGeneration;
  const paused={from(name){const q=db1.from(name),update=q.update.bind(q),end=q.maybeSingle.bind(q);
   q.update=p=>{oldGeneration=p.last_seen_at;return update(p);};
   q.maybeSingle=async()=>{
    const b=await touchAttachment(args,db2);newerGeneration=b.last_seen_at;
    if(!newerZoneFails) assert.equal((await recordInstallationTimeZone({...args,generation:newerGeneration,timeZone:'America/Los_Angeles'},db2)).recorded,true);
    return end();
   };return q;
  }};
  const older=await touchAttachment(args,paused);assert.equal(older,null);
  assert.ok(stampMicros(newerGeneration)>stampMicros(oldGeneration));
  assert.equal((await recordInstallationTimeZone({...args,generation:oldGeneration,timeZone:'Asia/Tokyo'},db1)).recorded,false);
  const row=(await c1.query('SELECT * FROM push_installations')).rows[0];
  assert.equal(row.last_seen_at,newerGeneration);
  assert.equal(currentInstallationTimeZone(row),newerZoneFails?null:'America/Los_Angeles');
  if(!newerZoneFails) assert.equal(quietHoursActive({now:new Date('2026-09-23T12:00:00Z'),timeZone:currentInstallationTimeZone(row)}).quiet,true);
  checks.push({newerZoneFails,olderWriteFenced:true,oldZoneRefused:true,runtimeRole:'service_role'});
 }
}finally{await c1.end().catch(()=>{});await c2.end().catch(()=>{});box.stop();}
const result={passed:checks.length,failed:0,transport:'pgRestSubset, two service_role connections',checks};
if(process.env.PROOF_RECEIPT)writeFileSync(process.env.PROOF_RECEIPT,JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
