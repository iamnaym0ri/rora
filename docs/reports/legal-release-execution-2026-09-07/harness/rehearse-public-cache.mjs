// Full production schema, synthetic inventory only. Never loads an env file.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {applyMigration,controlsFiles,transitionFiles,transitionPostlude} from '../../../../backend-logic/scripts/applyLegalMigration.mjs';
const root=new URL('../../../../',import.meta.url),require=createRequire(new URL('backend-logic/package.json',root));
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new (require('pg').Client)({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const sha=b=>createHash('sha256').update(b).digest('hex');
let report={observedAt:new Date().toISOString(),environment:'isolated full schema; synthetic inventory',baseline:[],transitions:[],amendments:[]};
const read=name=>fs.readFileSync(new URL('backend-logic/scripts/sql/'+name,root),'utf8');
async function apply(file,phase,section){const source=read(file);const r=await applyMigration(db,{id:`2026-09-07:${phase}:${file}`,source,expectedHash:sha(source)});report[section].push(r);process.stdout.write('PASS '+file+'\n');}
try{
 await db.connect();await db.query('SET max_parallel_workers_per_gather=0; SET max_parallel_maintenance_workers=0');
 if(process.argv.includes('--resume-cutover')) {report=JSON.parse(fs.readFileSync(new URL('../public-cache-migration-rehearsal.json',import.meta.url)));delete report.error;report.resumedCutover=(report.resumedCutover||0)+1;} else {
 for(const file of ['2026-09-07_legal_release_prepare.sql',...controlsFiles.slice(0,5)]) await apply(file,file.includes('release_prepare')?'prepare':'controls','baseline');
 await db.query("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(99001,'mediafixture','Fixture','mediafixture@example.test','hash','2000-01-01'); INSERT INTO verses(verse_id,owner_user_id,status,visibility,is_predefined,slug,compiled_payload) VALUES(99001,99001,'active','public',true,'mediafixture','{}'); INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype) VALUES(99001,99001,99001,'aesthetics'); INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,status,role) VALUES(99001,99001,99001,'active','owner');");
 await db.query("INSERT INTO storage.buckets(id,name,public) VALUES('rora-media','rora-media',true),('rora-resource-private','rora-resource-private',false),('channel-hub-attachments','channel-hub-attachments',false);");
 await db.query("INSERT INTO storage.objects(bucket_id,name) SELECT 'rora-media','synthetic-owner/'||n||'.png' FROM generate_series(1,133)n; INSERT INTO owned_media_objects(bucket,object_key,owner_user_id,provenance,legacy_urls) SELECT 'rora-media','synthetic-owner/'||n||'.png',99001,'historical-server-path-and-authored-row:2026-09-07',ARRAY['https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/synthetic-owner/'||n||'.png'] FROM generate_series(1,133)n;");
 await db.query("INSERT INTO storage.objects(bucket_id,name) SELECT 'rora-media','aesthetic-seeds/aesthetics/synthetic/pos/'||n||'.jpg' FROM generate_series(1,298)n; INSERT INTO storage.objects(bucket_id,name) SELECT 'rora-media','verses/synthetic/displayImages/'||n||'.jpg' FROM generate_series(1,9)n;");
 const inventory=read('2026-09-08_owned_media_historical_inventory.sql');
 const keyExpression=inventory.match(/AND o\.name = ([\s\S]+?)\nON CONFLICT/)?.[1];
 const key=[...(keyExpression||'').matchAll(/'([^']+)'/g)].map(m=>m[1]).join('');assert.ok(key,'exact external DM inventory fixture');
 await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('rora-media',$1)",[key]);
 const thread=(await db.query("INSERT INTO dm_threads(verse_type,created_by_subaccount_id) VALUES('aesthetics',99001) RETURNING id")).rows[0].id;
 await db.query("INSERT INTO dm_messages(thread_id,sender_subaccount_id,media_url) VALUES($1,99001,$2)",[thread,'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/'+key]);
 await db.query("INSERT INTO storage.objects(bucket_id,name) SELECT 'rora-media','unreferenced/synthetic-'||n||'.png' FROM generate_series(1,5)n; INSERT INTO storage.objects(bucket_id,name) VALUES('rora-media','.emptyFolderPlaceholder'),('rora-media','placeholder/.emptyFolderPlaceholder'); INSERT INTO storage.objects(bucket_id,name) SELECT 'rora-resource-private','synthetic/'||n FROM generate_series(1,4)n; INSERT INTO storage.objects(bucket_id,name) SELECT 'channel-hub-attachments','synthetic/'||n FROM generate_series(1,8)n;");
 await db.query(inventory); // Isolated synthetic reconstruction, not a production replay.
 assert.equal((await db.query('SELECT count(*)::int n FROM owned_media_objects')).rows[0].n,441);
 assert.equal((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0].n,460);
 report.externalInventory={sha256:sha(inventory),registered:441,storageObjects:460,ledgerEntry:false};
 for(const file of ['2026-09-08_legal_media_integration.sql','2026-09-08_legal_media_legacy_context.sql','2026-09-08_legal_media_historical_alias.sql'])await apply(file,'controls','amendments');
 await apply('2026-09-08_media_cache_preparation.sql','controls','amendments');
 for(const file of [...transitionFiles,...transitionPostlude.filter(f=>f==='2026-09-07_legal_admin_transition.sql')])await apply(file,'transition','transitions');
 await apply('2026-09-08_legal_media_invalidation.sql','transition','amendments');
 await apply('2026-09-08_legal_media_transition_postlude.sql','transition','amendments');
 }
 await apply('2026-09-08_media_cache_cutover.sql','transition','amendments');
 assert.equal((await db.query("SELECT count(*)::int n FROM owned_media_objects o WHERE audience='independent' AND EXISTS(SELECT 1 FROM authorize_owned_media(o.id,NULL))")).rows[0].n,0);
 assert.equal((await db.query("SELECT count(*)::int n FROM owned_media_objects WHERE provenance LIKE '%dm-attachment%' AND cardinality(legacy_urls)=1")).rows[0].n,1);
 report.result='Full dependency sequence including public-cache preparation and final cutover applied to synthetic schema; independent review denial and DM bindings retained';
}catch(e){report.error={code:e.code||'rehearsal_failed',message:e.message};throw e;}finally{await db.end();fs.writeFileSync(new URL('../public-cache-migration-rehearsal.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
