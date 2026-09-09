// Only the added cutover capability marker; isolated database, same runner.
import fs from 'node:fs';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';
import {applyMigration} from '../../../../backend-logic/scripts/applyLegalMigration.mjs';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const draft=fs.readFileSync(new URL('../../../../backend-logic/scripts/sql/2026-09-08_media_cache_cutover.sql',import.meta.url),'utf8');
const source=draft.slice(draft.indexOf('CREATE FUNCTION public.media_cache_runtime_ready_v1()')).replace(/COMMIT;\s*$/,'');
if(!source.startsWith('CREATE FUNCTION'))throw Error('missing_capability');
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new (require('pg').Client)({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
try{await db.connect();const receipt=await applyMigration(db,{id:'isolated:repair:cache-capability',source,expectedHash:createHash('sha256').update(source).digest('hex')});
 const ready=(await db.query('SELECT media_cache_runtime_ready_v1() ready')).rows[0].ready;if(!ready)throw Error('capability_failed');
 await db.query('SET ROLE anon');let denied=false;try{await db.query('SELECT media_cache_runtime_ready_v1()');}catch(e){denied=e.code==='42501';}await db.query('RESET ROLE');if(!denied)throw Error('unexpected_anon_permission');
 fs.writeFileSync(new URL('../public-cache-capability-rehearsal.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),receipt,ready,anonDenied:denied},null,2)+'\n');process.stdout.write('PASS isolated atomic capability and role denial\n');
}finally{await db.end();}
