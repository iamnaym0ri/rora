// Exact source proofs, replacing ONLY the Docker bootstrap with loopback PG18.4.
// No production configuration is read. Each proof gets a fresh disposable cluster.
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import net from 'node:net';
import assert from 'node:assert/strict';
const source=path.resolve(process.argv[2]), backend=path.join(source,'backend-logic');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim(),'c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0');
const local=path.dirname(fileURLToPath(import.meta.url));
const {default:EmbeddedPostgres}=await import(pathToFileURL(path.join(backend,'node_modules/embedded-postgres/dist/index.js')));
const proofs=process.argv.slice(3).length?process.argv.slice(3):['mainBatch5ReportReasons','mainBatch5CommentReceipts','mainBatch5BugReportDedup','mainBatch5AestheticPublic','mainBatch5DormantSubaccounts','mainBatch5ChildSafetyPreservation','mainBatch4NativeCommit'];
for(const name of proofs){
 const temp=mkdtempSync(path.join(tmpdir(),'b5-review-pg-'));
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const cluster=new EmbeddedPostgres({databaseDir:path.join(temp,'db'),port,user:'postgres',password:'disposable-fixture',persistent:false,createPostgresUser:false,postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});
 const generated=path.join(backend,'tests',`.imac-${name}.pgproof.mjs`);
 let started=false;
 try {
  await cluster.initialise();await cluster.start();started=true;
  const query=async(sql,params)=>{const c=cluster.getPgClient();await c.connect();try{return await c.query(sql,params);}finally{await c.end();}};
  process.stdout.write(`PROOF ${name}: ${(await query('SELECT version() v')).rows[0].v}\n`);
  globalThis.__b5ReviewDb={query,connectionString:`postgres://postgres:disposable-fixture@127.0.0.1:${port}/postgres`,stop(){}};
  let proof=readFileSync(path.join(backend,'tests',`${name}.pgproof.mjs`),'utf8').replace("import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';",'const startDisposablePostgres=async()=>globalThis.__b5ReviewDb;');
  if(name==='mainBatch5ChildSafetyPreservation') proof=proof.replace("  await check('preserving a CSAM report",readFileSync(path.join(local,'preservation-before.append.mjs'),'utf8')+"\n  await check('preserving a CSAM report");
  writeFileSync(generated,proof,{flag:'wx'});
  await import(pathToFileURL(generated));
 } finally {delete globalThis.__b5ReviewDb;if(started)await cluster.stop();rmSync(generated,{force:true});rmSync(temp,{recursive:true,force:true});}
}
