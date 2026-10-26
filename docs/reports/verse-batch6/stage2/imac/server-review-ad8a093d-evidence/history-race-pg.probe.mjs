// Independent successor to #851's two interleavings. Copy into snapshot tests/.
// Only synthetic rows and disposable embedded PostgreSQL; real patchReport + SQL.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { createPgRestSubset } from './helpers/pgRestSubset.mjs';
process.env.DOTENV_CONFIG_PATH='/nonexistent/imac-probe.env';
process.env.SUPABASE_URL='http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY='isolated-not-a-real-key';
const {patchReport}=await import('../verseArch/services/verseModerationService.js');
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'imac-history-ad8-'));
const port=57000+Math.floor(Math.random()*4000);
const engine=new EmbeddedPostgres({databaseDir:dataDir,user:'postgres',password:'postgres',port,persistent:false,postgresFlags:['-c','listen_addresses=127.0.0.1']});
await engine.initialise();await engine.start();
const conf={host:'127.0.0.1',port,user:'postgres',password:'postgres',database:'postgres',
 types:{getTypeParser:(oid,format)=>oid===20?Number:oid===1184?v=>new Date(v).toISOString():pg.types.getTypeParser(oid,format)}};
const admin=new pg.Client(conf),c1=new pg.Client(conf),c2=new pg.Client(conf);
const results=[];const lock=285126;
try {
 await Promise.all([admin.connect(),c1.connect(),c2.connect()]);
 process.stdout.write((await admin.query('SELECT version() AS v')).rows[0].v+'\n');
 const source=fs.readFileSync(new URL('./moderationPlaneHardeningPgProof.mjs',import.meta.url),'utf8');
 const start=source.indexOf('const LIVE_SHAPE = `')+'const LIVE_SHAPE = `'.length;
 await admin.query(source.slice(start,source.indexOf('`;',start)));
 await admin.query(fs.readFileSync(new URL('../scripts/sql/2026-08-20_moderation_plane_hardening.sql',import.meta.url),'utf8'));
 await admin.query(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;
 GRANT USAGE ON SCHEMA public TO service_role;
 GRANT SELECT,INSERT,UPDATE,DELETE ON verse_moderation_reports TO service_role;
 GRANT SELECT,INSERT ON verse_moderation_actions TO service_role;
 GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;
 ALTER TABLE verse_moderation_reports ENABLE ROW LEVEL SECURITY;
 ALTER TABLE verse_moderation_reports FORCE ROW LEVEL SECURITY;
 ALTER TABLE verse_moderation_actions ENABLE ROW LEVEL SECURITY;
 ALTER TABLE verse_moderation_actions FORCE ROW LEVEL SECURITY;`);
 await admin.query(fs.readFileSync(process.env.IMAC_DECISION_SQL,'utf8'));
 await admin.query(`CREATE FUNCTION imac_pause_history() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 IF current_setting('imac.fail_history',true)='yes' THEN
 PERFORM pg_advisory_xact_lock(${lock});
 RAISE EXCEPTION 'independent injected history refusal' USING ERRCODE='08006';
 END IF;
 RETURN NEW;
 END $$;
 CREATE TRIGGER imac_pause_history BEFORE INSERT ON verse_moderation_actions FOR EACH ROW EXECUTE FUNCTION imac_pause_history();`);
 await c1.query('SET ROLE service_role');await c2.query('SET ROLE service_role');
 const pid1=(await c1.query('SELECT pg_backend_pid() AS p')).rows[0].p;
 const pid2=(await c2.query('SELECT pg_backend_pid() AS p')).rows[0].p;
 const db1=createPgRestSubset(c1),db2=createPgRestSubset(c2);
 const read=async id=>(await admin.query('SELECT status,resolved_by,resolution_note,xmin::text FROM verse_moderation_reports WHERE id=$1',[id])).rows[0];
 const history=async id=>(await admin.query('SELECT action,actor_user_id,note FROM verse_moderation_actions WHERE report_id=$1 ORDER BY id',[id])).rows;
 const seed=async()=>(await admin.query("INSERT INTO verse_moderation_reports(verse_id,target_type,reported_user_id,reporter_user_id,reason) VALUES(71,'user',9,11,'harassment') RETURNING id")).rows[0].id;
 const decide=(db,id,actor,body)=>patchReport({db,verseId:71,reportId:id,actorUserId:actor,isOwner:actor===7,body,auditRecorder:async()=>{}});
 async function state(pid,pending){
 let done=false;pending.finally(()=>done=true);
 for(let i=0;i<200;i++){
 if(done)return 'completed';
 const rows=(await admin.query("SELECT wait_event_type,wait_event FROM pg_stat_activity WHERE pid=$1",[pid])).rows;
 if(rows[0]?.wait_event_type==='Lock')return rows[0].wait_event;
 await new Promise(r=>setTimeout(r,10));
 }throw Error('independent gate timeout');
 }
 for(const scenario of ['note-compensation','replay-before-history-failure']){
 const id=await seed();
 if(scenario==='note-compensation')await decide(db1,id,8,{status:'resolved',resolution_note:'original'});
 const before=await read(id);
 await admin.query('SELECT pg_advisory_lock($1)',[lock]);
 await c1.query("SET imac.fail_history='yes'");
 let first,second,firstState,secondState,during,failed,winner;
 try{
 first=decide(db1,id,8,scenario==='note-compensation'?{resolution_note:'first edit'}:{status:'resolved'});
 firstState=await state(pid1,first);
 during=await read(id);
 second=decide(db2,id,scenario==='note-compensation'?7:8,scenario==='note-compensation'?{resolution_note:'committed second edit'}:{status:'resolved'});
 secondState=await state(pid2,second);
 }finally{await admin.query('SELECT pg_advisory_unlock_all()');}
 [failed,winner]=await Promise.all([first,second]);
 await c1.query('RESET imac.fail_history');
 const after=await read(id),actions=await history(id);
 const blocked=['tuple','transactionid'].includes(secondState);
 const snapshotStable=JSON.stringify(before)===JSON.stringify(during);
 const pass=firstState==='advisory'&&blocked&&snapshotStable&&failed.code===500&&winner.ok===true&&
 (scenario==='note-compensation'?
 after.resolution_note==='committed second edit'&&actions.length===2&&actions[1].actor_user_id===7&&actions[1].note===after.resolution_note:
 winner.replayed!==true&&after.status==='resolved'&&actions.length===1&&actions[0].action==='resolved');
 results.push({scenario,pass,firstState,secondState,snapshotStable,failedCode:failed.code,winnerOk:winner.ok,replayed:winner.replayed??false,before,during,after,history:actions});
 }
}finally{
 await admin.query('SELECT pg_advisory_unlock_all()').catch(()=>{});
 await Promise.allSettled([admin.end(),c1.end(),c2.end()]);await engine.stop();
}
process.stdout.write(JSON.stringify(results,null,2)+'\n');
if(process.env.IMAC_PG_OUT)fs.writeFileSync(process.env.IMAC_PG_OUT,JSON.stringify(results,null,2)+'\n');
process.exit(results.length===2&&results.every(x=>x.pass)?0:1);
