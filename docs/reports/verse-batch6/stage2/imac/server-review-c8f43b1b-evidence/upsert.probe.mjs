// Review of a test helper only. PGlite 0.5.11 / PostgreSQL WASM, no network.
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const [sourceRoot,toolRoot,out]=process.argv.slice(2);
const {PGlite}=await import(pathToFileURL(path.join(toolRoot,'node_modules/@electric-sql/pglite/dist/index.js')));
const {createPgRestSubset}=await import(pathToFileURL(path.join(sourceRoot,'backend-logic/tests/helpers/pgRestSubset.mjs')));
const engine=new PGlite();await engine.waitReady;
const statements=[];const evidence=[];
const client={query:async(sql,params)=>{const r=params?.length?await engine.query(sql,params):(await engine.exec(sql)).at(-1);return {...r,rowCount:r.rows?.length??0};}};
const db=createPgRestSubset(client,{log:statements});
async function check(name,fn){try{await fn();evidence.push({name,pass:true});}catch(e){evidence.push({name,pass:false,error:e.message});}}
try{
 await engine.exec("CREATE TABLE proof_tasks(verse_id int,user_id int,task_key text,value text,untouched text DEFAULT 'kept',PRIMARY KEY(verse_id,user_id,task_key));");
 const opts={onConflict:'verse_id, user_id, task_key'};
 await check('insert then independent SQL read',async()=>{
  const r=await db.from('proof_tasks').upsert({verse_id:1,user_id:7,task_key:'first',value:'a'},opts).select('value, untouched').single();
  assert.equal(r.error,null);assert.equal(r.data.value,'a');
  assert.deepEqual((await engine.query('SELECT value, untouched FROM proof_tasks')).rows,[{value:'a',untouched:'kept'}]);
 });
 await check('same composite key merges sent columns, preserves omitted columns, remains one row',async()=>{
  const r=await db.from('proof_tasks').upsert({verse_id:1,user_id:7,task_key:'first',value:'b'},opts);assert.equal(r.error,null);
  assert.deepEqual((await engine.query('SELECT value, untouched FROM proof_tasks')).rows,[{value:'b',untouched:'kept'}]);
 });
 await check('ignoreDuplicates writes no replacement',async()=>{
  const r=await db.from('proof_tasks').upsert({verse_id:1,user_id:7,task_key:'first',value:'c'},{...opts,ignoreDuplicates:true}).select('value');
  assert.equal(r.error,null);assert.deepEqual(r.data,[]);assert.equal((await engine.query('SELECT value FROM proof_tasks')).rows[0].value,'b');
 });
 await check('different composite key inserts and reads back',async()=>{
  const r=await db.from('proof_tasks').upsert({verse_id:1,user_id:8,task_key:'first',value:'other'},opts);assert.equal(r.error,null);
  assert.equal((await engine.query('SELECT count(*)::int n FROM proof_tasks')).rows[0].n,2);
 });
 await check('missing conflict target refuses before SQL',async()=>{
  const before=statements.length;await assert.rejects(async()=>await db.from('proof_tasks').upsert({verse_id:1}),/without onConflict/);assert.equal(statements.length,before);
 });
 await check('invalid conflict identifier refuses before SQL',async()=>{
  const before=statements.length;await assert.rejects(async()=>await db.from('proof_tasks').upsert({verse_id:1},{onConflict:'verse_id)'}),/unsupported identifier/);assert.equal(statements.length,before);
 });
 const version=(await engine.query('SELECT version()')).rows[0].version;
 fs.writeFileSync(out,JSON.stringify({version,helperOnly:true,checks:evidence},null,2)+'\n');
 process.exitCode=evidence.some(e=>!e.pass)?1:0;
 process.stdout.write(`${evidence.filter(e=>e.pass).length}/${evidence.length} helper boundary checks passed\n`);
}finally{await engine.close();}
