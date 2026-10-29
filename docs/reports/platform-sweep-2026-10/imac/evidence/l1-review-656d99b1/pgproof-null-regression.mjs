import { mock } from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import net from 'node:net';
const root=path.dirname(new URL(import.meta.url).pathname);
const source=path.join(root,'source/backend-logic');
const require=createRequire(path.join(source,'package.json'));const pg=require('pg');
const bin=path.resolve(source,'node_modules/@embedded-postgres/darwin-x64/native/bin');
const data=fs.mkdtempSync(path.join(root,'pg-local-'));
const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
let started=false;
function stop(){if(started){execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-m','immediate','-w','stop'],{stdio:'pipe'});started=false;}fs.rmSync(data,{recursive:true,force:true});}
let probed=false;
async function probe(connectionString){
 const {default:assert}=await import('node:assert/strict');
 const {createHash}=await import('node:crypto');
 const c=new pg.Client({connectionString});await c.connect();
 try{
  await c.query('BEGIN');
  const digest=createHash('sha256').update('benign fixture text').digest('hex');
  const good={alg:'rora-evidence-seal.v1:RSA-OAEP-256+A256GCM',contentCiphertextSha256:digest,wrappedKey:'d3JhcHBlZA==',contentIv:'aXY=',contentTag:'dGFn',factsIv:'aXY=',factsTag:'dGFn',factsCiphertext:'e30='};
  const invalid=[null,{},[],true,1,'sealed'];
  for(const key of Object.keys(good)){
   const absent={...good};delete absent[key];invalid.push(absent,{...good,[key]:null},{...good,[key]:42},{...good,[key]:''});
  }
  for(const envelope of invalid){
   const r=(await c.query('SELECT known_content_seal_envelope_valid_v1($1::jsonb) valid, known_content_seal_digest_v1($1::jsonb) digest',[JSON.stringify(envelope)])).rows[0];
   assert.deepEqual(r,{valid:false,digest:null});
  }
  assert.deepEqual((await c.query('SELECT known_content_seal_envelope_valid_v1(NULL) valid, known_content_seal_digest_v1(NULL) digest')).rows[0],{valid:false,digest:null});
  assert.equal((await c.query('SELECT known_content_seal_envelope_valid_v1($1::jsonb) valid',[JSON.stringify(good)])).rows[0].valid,true);
  await c.query('SET LOCAL ROLE service_role');
  const id='11111111-1111-4111-8111-111111111111';const bytes=Buffer.from('benign fixture text');
  const op={p_evidence_id:id,p_uploader:75,p_match:{provider:'fixture',vendorTest:false},p_evidence:{occurredAt:new Date().toISOString(),surface:'fixture',contentSha256:digest,mime:'image/png',mediaClass:'image',sizeBytes:bytes.length,bucket:'child-safety-evidence',objectKey:'known-content/'+id+'.seal',bytesPreserved:false,envelope:{}}};
  await c.query('SAVEPOINT hold_probe');let refused;
  try{await c.query('SELECT hold_known_content_pending_v1($1,$2::jsonb,$3,$4)',[id,JSON.stringify(op),digest,bytes.toString('base64')]);}catch(e){refused=e.code;}
  assert.equal(refused,'23514');await c.query('ROLLBACK TO hold_probe');
  await c.query('SAVEPOINT record_probe');let recordRefused;
  try{await c.query('SELECT * FROM record_known_content_match_v1($1,$2,$3::jsonb,$4::jsonb)',[id,75,JSON.stringify(op.p_match),JSON.stringify(op.p_evidence)]);}catch(e){recordRefused=e.message;}
  assert.equal(recordRefused,'evidence_envelope_invalid');await c.query('ROLLBACK TO record_probe');
  await c.query('SAVEPOINT mark_probe');let markRefused;
  try{await c.query('SELECT mark_known_content_bytes_preserved_v1($1,NULL)',[id]);}catch(e){markRefused=e.message;}
  assert.equal(markRefused,'evidence_digest_invalid');await c.query('ROLLBACK TO mark_probe');
  await c.query('RESET ROLE');
  assert.equal((await c.query('SELECT count(*)::int n FROM child_safety_known_content_pending WHERE evidence_id=$1',[id])).rows[0].n,0);
  assert.equal((await c.query('SELECT count(*)::int n FROM child_safety_known_content_evidence WHERE evidence_id=$1',[id])).rows[0].n,0);
  process.stdout.write('INDEPENDENT_NULL_BOUNDARY '+JSON.stringify({validatorRefusals:invalid.length+1,validControl:true,role:'service_role',emptyEnvelopeHoldRefused:refused,emptyEnvelopeRecordRefused:recordRefused,nullDigestMarkRefused:markRefused,writtenRows:0,transactionRolledBack:true,fixtureOnly:true})+'\n');
 }finally{await c.query('ROLLBACK');await c.end();}
}
const start=async()=>{
 execFileSync(path.join(bin,'initdb'),['-D',data,'-U','postgres','-A','trust','--no-locale','-E','UTF8'],{stdio:'pipe'});
 execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-l',path.join(data,'server.log'),'-o',`-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`,'-w','start'],{stdio:'pipe'});started=true;
 const connectionString=`postgres://postgres@127.0.0.1:${port}/postgres`;
 return {host:'127.0.0.1',port,connectionString,stop,query:async(sql,params=[])=>{const c=new pg.Client({connectionString});await c.connect();try{const result=await c.query(sql,params);if(!probed&&sql.includes('CREATE TABLE IF NOT EXISTS public.child_safety_known_content_pending')){probed=true;await probe(connectionString);}return result;}finally{await c.end();}}};
};
mock.module(pathToFileURL(path.join(source,'tests/helpers/disposablePostgres.mjs')).href,{namedExports:{startDisposablePostgres:start}});
try{await import(pathToFileURL(path.join(source,'tests/childSafetyL1Evidence.pgproof.mjs')).href);}finally{if(!started && fs.existsSync(path.join(data,'server.log')))process.stdout.write(fs.readFileSync(path.join(data,'server.log'),'utf8'));stop();}
