// Disposable only: derive exact postimage guards for the data-preserving rollback.
import fs from 'node:fs';
import pg from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/node_modules/pg/lib/index.js';
import {startDisposablePostgres} from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/tests/helpers/disposablePostgres.mjs';
import {setupCanonicalErasureFixture} from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/tests/helpers/canonicalErasureFixture.mjs';
const box=await startDisposablePostgres('canonical-erasure-hashes',{image:'postgres:17'});
const db=new pg.Client({connectionString:box.connectionString});
try{await db.connect();await setupCanonicalErasureFixture(db);
 await db.query(fs.readFileSync('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.sql','utf8'));
 const sigs=['purge_account_database_v2(bigint,uuid,jsonb,text)','finalize_deleted_owner_verses(bigint)','variant_config_reject_mutation()','variant_config_guard_builder_config()','canonical_erasure_subject_v1()','canonical_erasure_payload_sensitive_v1(jsonb,bigint,bigint[],text,text,text,text[],text)','canonical_erasure_guard_config_v1()'];
 const rows=(await db.query('SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) hash FROM pg_proc p WHERE p.oid=ANY($1::regprocedure[])',[sigs])).rows;
 const hashes=Object.fromEntries(rows.map(x=>[x.signature,x.hash]));fs.writeFileSync(new URL('./post-function-hashes.json',import.meta.url),JSON.stringify(hashes,null,2)+'\n');console.log(JSON.stringify({disposableApply:'PASS',hashes}));
}finally{await db.end().catch(()=>{});box.stop();}
