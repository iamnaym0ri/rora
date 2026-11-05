// Reviewer adapter: exact candidate proofs, loopback disposable PostgreSQL; no production credentials.
import { mock } from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import net from 'node:net';
const root=path.dirname(new URL(import.meta.url).pathname);
const source=path.resolve(process.argv[2]);
const proof=process.argv[3];
if(!['childSafetyR3Fence','childSafetyL1Evidence','childSafetyCs1PartsSql','childSafetyCs6VerdictCache','cs2ReportCallContext','cs3ConversationPreservation','cs6OwnerHeldMedia','cs6ScreeningFailed','reviewerCs3Preservation','reviewerG2Policy','reviewerPartMatchCache','reviewerPartMatchIndexFailure','reviewerPartMatchSecondPart'].includes(proof))throw new Error('invalid proof');
const require=createRequire(path.join(source,'package.json'));const pg=require('pg');
const bin=path.resolve(source,'node_modules/@embedded-postgres/darwin-x64/native/bin');
const data=fs.mkdtempSync(path.join(source,'../../pg-local-'));
const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
let started=false;
function stop(){if(started){execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-m','immediate','-w','stop'],{stdio:'pipe'});started=false;}fs.rmSync(data,{recursive:true,force:true});}
const start=async()=>{
 process.stdout.write(execFileSync(path.join(bin,'postgres'),['--version'],{encoding:'utf8'}));
 execFileSync(path.join(bin,'initdb'),['-D',data,'-U','postgres','-A','trust','--no-locale','-E','UTF8'],{stdio:'pipe'});
 execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-l',path.join(data,'server.log'),'-o',`-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`,'-w','start'],{stdio:'pipe'});started=true;
 const connectionString=`postgres://postgres@127.0.0.1:${port}/postgres`;
 return {host:'127.0.0.1',port,connectionString,stop,query:async(sql,params=[])=>{const c=new pg.Client({connectionString});await c.connect();try{return await c.query(sql,params);}finally{await c.end();}}};
};
mock.module(pathToFileURL(path.join(source,'tests/helpers/disposablePostgres.mjs')).href,{namedExports:{startDisposablePostgres:start}});
try{await import(pathToFileURL(path.join(source,`tests/${proof}.pgproof.mjs`)).href);}finally{if(!started && fs.existsSync(path.join(data,'server.log')))process.stdout.write(fs.readFileSync(path.join(data,'server.log'),'utf8'));stop();}
