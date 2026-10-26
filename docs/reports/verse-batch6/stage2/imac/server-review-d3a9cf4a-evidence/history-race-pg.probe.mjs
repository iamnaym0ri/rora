// Copy into exact source backend-logic/tests to execute. Synthetic, disposable
// PostgreSQL only. Real service and SQL adapter; no HTTP/auth proof claimed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { createPgRestSubset } from './helpers/pgRestSubset.mjs';

process.env.DOTENV_CONFIG_PATH = '/nonexistent/imac-pg.env';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'isolated-not-a-real-key';
const { patchReport } = await import('../verseArch/services/verseModerationService.js');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imac-report-history-'));
const port = 57000 + Math.floor(Math.random() * 2000);
const engine = new EmbeddedPostgres({databaseDir:dataDir,user:'postgres',password:'postgres',port,persistent:false});
await engine.initialise(); await engine.start();
const conf = {host:'localhost',port,user:'postgres',password:'postgres',database:'postgres',
  types:{getTypeParser:(oid,format)=>oid===20?Number:oid===1184?v=>new Date(v).toISOString():pg.types.getTypeParser(oid,format)}};
const admin = new pg.Client(conf), c1 = new pg.Client(conf), c2 = new pg.Client(conf);
const results=[];
try {
  await Promise.all([admin.connect(),c1.connect(),c2.connect()]);
  const version = (await admin.query('SELECT version() AS version')).rows[0].version;
  process.stdout.write(version+'\n');
  const source=fs.readFileSync(new URL('./moderationPlaneHardeningPgProof.mjs',import.meta.url),'utf8');
  const start=source.indexOf('const LIVE_SHAPE = `')+'const LIVE_SHAPE = `'.length;
  await admin.query(source.slice(start,source.indexOf('`;',start)));
  await admin.query(fs.readFileSync(new URL('../scripts/sql/2026-08-20_moderation_plane_hardening.sql',import.meta.url),'utf8'));
  const db1=createPgRestSubset(c1), db2=createPgRestSubset(c2);
  const read=async id=>(await admin.query('SELECT * FROM verse_moderation_reports WHERE id=$1',[id])).rows[0];
  const actions=async id=>(await admin.query('SELECT action,note FROM verse_moderation_actions WHERE report_id=$1 ORDER BY id',[id])).rows;
  const seed=async()=>(await admin.query("INSERT INTO verse_moderation_reports(verse_id,target_type,reported_user_id,reporter_user_id,reason) VALUES(71,'user',9,11,'harassment') RETURNING id")).rows[0].id;
  const decide=(db,id,actor,body)=>patchReport({db,verseId:71,reportId:id,actorUserId:actor,isOwner:actor===7,body,auditRecorder:async()=>{}});
  function gateHistoryFailure() {
    let reached,resume; const seen=new Promise(r=>reached=r), release=new Promise(r=>resume=r);
    const from=db1.from; let armed=true;
    db1.from=table=>{
      const q=from(table);if(table!=='verse_moderation_actions')return q;
      let inserting=false;const insert=q.insert;q.insert=(...args)=>{inserting=true;return insert(...args);};
      const single=q.maybeSingle;q.maybeSingle=async()=>{
        if(inserting&&armed){armed=false;reached();await release;
          // The failure originates in this disposable database. No insert is
          // committed; the other connection remains fully usable.
          try{await c1.query("DO $$ BEGIN RAISE EXCEPTION 'isolated history failure' USING ERRCODE='08006'; END $$;");}
          catch(error){return {data:null,error};}
        }
        return single();
      };return q;
    };
    return {seen,resume,restore:()=>{db1.from=from;}};
  }
  {
    const id=await seed();await decide(db1,id,8,{status:'resolved',resolution_note:'original'});
    const gate=gateHistoryFailure(), pending=decide(db1,id,8,{resolution_note:'first edit'});
    await gate.seen;let winner,snapshot;
    try{winner=await decide(db2,id,7,{resolution_note:'committed second edit'});snapshot=await read(id);}finally{gate.resume();}
    const failed=await pending;gate.restore();const row=await read(id), history=await actions(id);
    results.push({case:'note-compensation',pass:winner.ok&&row.resolution_note===snapshot.resolution_note,
      winnerOk:winner.ok,failedCode:failed.code,committedNote:snapshot.resolution_note,finalNote:row.resolution_note,history});
  }
  {
    const id=await seed();const gate=gateHistoryFailure(),pending=decide(db1,id,8,{status:'resolved'});
    await gate.seen;let duplicate;
    try{duplicate=await decide(db2,id,8,{status:'resolved'});}finally{gate.resume();}
    const failed=await pending;gate.restore();const row=await read(id);
    results.push({case:'replay-before-history-failure',pass:!(duplicate.ok&&duplicate.replayed&&row.status!==duplicate.report.status),
      failedCode:failed.code,duplicateOk:duplicate.ok,replayed:duplicate.replayed,returnedStatus:duplicate.report?.status,finalStatus:row.status,history:await actions(id)});
  }
} finally {
  await Promise.allSettled([admin.end(),c1.end(),c2.end()]);await engine.stop();
}
process.stdout.write(JSON.stringify(results,null,2)+'\n');
if(process.env.IMAC_PG_OUT)fs.writeFileSync(process.env.IMAC_PG_OUT,JSON.stringify(results,null,2)+'\n');
process.exit(results.length===2&&results.every(r=>r.pass)?0:1);
