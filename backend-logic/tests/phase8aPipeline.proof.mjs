// A fresh isolated cluster + real PostgREST. No caller-supplied database URL.
// POSTGREST_BIN=/path/to/postgrest PROOF_PYTHON=/path/to/python node tests/phase8aPipeline.proof.mjs
// --postgres17 uses the existing Linux Docker helper; default uses installed embedded-postgres.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { createHmac, randomBytes } from 'node:crypto';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const here = import.meta.dirname;
const root = path.resolve(here, '../..');
if (!process.env.POSTGREST_BIN || !process.env.PROOF_PYTHON) throw Error('Set POSTGREST_BIN and PROOF_PYTHON to local tools');
const port = async () => { const server=createNetServer(); await new Promise(r=>server.listen(0,'127.0.0.1',r)); const n=server.address().port;await new Promise(r=>server.close(r));return n; };
const run = (cmd,args,env) => new Promise((resolve,reject)=>{
 const child=spawn(cmd,args,{cwd:root,env,stdio:['ignore','inherit','inherit']});
 child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(`proof child exit ${code}`)));
});
const dir=mkdtempSync(path.join(tmpdir(),'rora-phase8a-'));
let engine, db, rest, gateway, docker;
try {
 let connectionString;
 if(process.argv.includes('--postgres17')) { docker=await startDisposablePostgres('phase8a');connectionString=docker.connectionString; }
 else {
  const pgPort=await port();
  engine=new EmbeddedPostgres({databaseDir:path.join(dir,'db'),user:'postgres',password:'disposable-fixture',port:pgPort,persistent:false,
   postgresFlags:['-c','listen_addresses=127.0.0.1'],onLog(){},onError(message){process.stderr.write(String(message)+'\n');}});
  await engine.initialise();await engine.start();
  connectionString=`postgres://postgres:disposable-fixture@127.0.0.1:${pgPort}/postgres`;
 }
 db=new pg.Client({connectionString});await db.connect();
 await db.query(readFileSync(path.join(here,'fixtures/phase8aPipeline.sql'),'utf8'));
 for(const name of ['TRACK_B_2026-09-23_publication_gate.sql','2026-08-30_moderation_media_jobs.sql','TRACK_B_2026-09-23_child_safety_cases.sql','TRACK_B_2026-09-26_child_safety_panel_actions.sql'])
  await db.query(readFileSync(path.join(here,'../scripts/sql',name),'utf8'));
 // Install the actual strict reference matcher and alias extension, not a stand-in.
 for (const [file,name] of [['2026-09-08_legal_media_legacy_context.sql','media_value_references_v1'],['2026-09-08_media_cache_cutover.sql','media_reference_keys_v1']]) {
  const sql=readFileSync(path.join(here,'../scripts/sql',file),'utf8');
  const start=sql.indexOf('CREATE '+(file.includes('legacy_context')?'OR REPLACE ':'')+'FUNCTION public.'+name+'(');
  assertFunction(start);const end=sql.indexOf('$$;',start)+3;await db.query(sql.slice(start,end));
 }
 await db.query(readFileSync(path.join(here,'../scripts/sql/2026-09-10_media_upload_reference_match.sql'),'utf8'));
 function assertFunction(start){if(start<0)throw Error('proof function extraction failed');}
 const {essentialSql}=await import('../scripts/repairRiskContracts.mjs');await db.query(essentialSql);
 const restPort=await port(), secret=randomBytes(32).toString('hex');
 const authUrl=new URL(connectionString);authUrl.username='authenticator';authUrl.password='disposable-fixture';
 const runtimeUrl=new URL(connectionString);runtimeUrl.username='service_role';runtimeUrl.password='disposable-fixture';
 const jwtParts=[{alg:'HS256',typ:'JWT'},{role:'service_role',exp:Math.floor(Date.now()/1000)+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
 const token=jwtParts+'.'+createHmac('sha256',secret).update(jwtParts).digest('base64url');
 // Supply only explicit disposable configuration; never inherit production URLs or keys.
 const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'en_US.UTF-8',NODE_ENV:'test',DYLD_FALLBACK_LIBRARY_PATH:process.env.DYLD_FALLBACK_LIBRARY_PATH || '',
  PGRST_DB_URI:authUrl.toString(),PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:secret,
  PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:String(restPort),PGRST_LOG_LEVEL:'error',
  SUPABASE_SERVICE_ROLE_KEY:token,DATABASE_URL:runtimeUrl.toString(),
  GOOGLE_VISION_API_KEY:'fixture-only',EMBED_WORKER_URL:'http://127.0.0.1',RORA_PUBLICATION_GATE:'enforce',
  RORA_PUSH_ENABLED:'false',DOTENV_CONFIG_PATH:path.join(dir,'no-env')};
 rest=spawn(process.env.POSTGREST_BIN,[],{env,stdio:['ignore','ignore','pipe']});
 let restError='';rest.stderr.on('data',d=>{restError+=d.toString();});
 for(let i=0;i<100;i++) { try { if((await fetch(`http://127.0.0.1:${restPort}/`)).ok)break; }catch{} if(i===99)throw Error(`PostgREST not ready: ${restError}`);await new Promise(r=>setTimeout(r,100)); }
 gateway=createServer(async(req,res)=>{
  if(req.url.startsWith('/rest/v1/')) {
   const body=[];for await(const chunk of req)body.push(chunk);
   const headers={...req.headers};delete headers.host;delete headers.connection;delete headers['content-length'];
   const upstream=await fetch(`http://127.0.0.1:${restPort}${req.url.slice(8)}`,{method:req.method,headers,
    ...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(body)})});
   res.writeHead(upstream.status,Object.fromEntries(upstream.headers));res.end(Buffer.from(await upstream.arrayBuffer()));return;
  }
  // Deterministic private Storage transport: correct credential required, public route refused.
  if(req.url.startsWith('/storage/v1/object/rora-media/') && req.headers.authorization===`Bearer ${token}` && req.headers.apikey===token) {
   const bytes=Buffer.from('harmless synthetic image fixture');res.writeHead(200,{'Content-Length':bytes.length,'Content-Type':'image/png'});res.end(bytes);return;
  }
  res.writeHead(403);res.end();
 });
 await new Promise(r=>gateway.listen(0,'127.0.0.1',r));env.SUPABASE_URL=`http://127.0.0.1:${gateway.address().port}`;
 env.PROOF_FIXTURE_MARKER='phase8a-disposable';
 await db.query("COMMENT ON DATABASE postgres IS 'phase8a-disposable'");
 process.stdout.write(JSON.stringify({postgres:(await db.query('select version()')).rows[0].version,postgrest:'real process',scope:'disposable minimal schema, runtime service_role, synthetic bytes/providers'})+'\n');
 await run(process.execPath,['--experimental-test-module-mocks',path.join(here,'phase8aPipeline.submit.mjs')],env);
 await run(process.env.PROOF_PYTHON,[path.join(root,'embed-worker/proofs/publication_pipeline_pg.py')],env);
 await run(process.execPath,['--experimental-test-module-mocks',path.join(here,'automationWriters.proof.mjs')],env);
 await run(process.execPath,['--experimental-test-module-mocks',path.join(here,'mobileRetention.proof.mjs')],env);
 await run(process.execPath,['--experimental-test-module-mocks',path.join(here,'safetyCaseHandoff.proof.mjs')],env);
 process.stdout.write('PASS phase8a disposable PostgreSQL/PostgREST pipeline and retention\n');
} finally {
 if(rest && rest.exitCode===null && rest.signalCode===null){rest.kill('SIGTERM');await new Promise(r=>rest.once('exit',r));}
 await new Promise(r=>gateway?gateway.close(r):r());await db?.end();await engine?.stop();docker?.stop();rmSync(dir,{recursive:true,force:true});
}
