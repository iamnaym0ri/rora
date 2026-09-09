// Targeted metadata recovery for an additive migration: no media or user-row scan.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const root=new URL('../../../../',import.meta.url),require=createRequire(new URL('backend-logic/package.json',root));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const target=new URL(env.DATABASE_URL);
if(target.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||target.pathname!=='/postgres')throw Error('unexpected_target');
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_cache_preparation_backup'});
const report={at:new Date().toISOString(),scope:'Current affected definitions and migration ledger; additive preparation only; not a production-data backup'};
try{
 await db.connect();await db.query("BEGIN READ ONLY; SET LOCAL statement_timeout='15s'");
 report.identity=(await db.query("SELECT current_database() database,current_user actor,current_setting('server_version') version")).rows[0];
 report.ledger=(await db.query('SELECT id,sha256,applied_at FROM rora_legal_migrations ORDER BY id LIMIT 100')).rows;
 if(report.ledger.length!==9)throw Error('unexpected_ledger_requires_review');
 for(const row of report.ledger){const bytes=fs.readFileSync(new URL('backend-logic/scripts/sql/'+row.id.split(':')[2],root));if(createHash('sha256').update(bytes).digest('hex')!==row.sha256)throw Error('applied_hash_changed');}
 report.functions=(await db.query("SELECT oid::regprocedure::text identity,pg_get_functiondef(oid) definition FROM pg_proc WHERE oid IN(to_regprocedure('public.authorize_owned_media(uuid,bigint)'),to_regprocedure('public.authorize_owned_media_v2(uuid,bigint)')) ORDER BY oid")).rows;
 if(report.functions.length!==2)throw Error('expected_current_authorizers');
 report.absent=(await db.query("SELECT to_regclass('public.media_storage_fences') fences,to_regclass('public.media_storage_references') references,to_regclass('public.media_object_cleanup') cleanup,to_regclass('public.media_cache_invalidation') invalidation")).rows[0];
 if(Object.values(report.absent).some(Boolean))throw Error('preparation_objects_already_present');
 report.indexes=(await db.query("SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='owned_media_objects' ORDER BY indexname")).rows;
 report.selected=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents LIMIT 1')).rows[0];
 await db.query('COMMIT');
 const directory='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909';
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 const file=directory+'/production-cache-preparation-before.json';
 fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 process.stdout.write(JSON.stringify({at:report.at,scope:report.scope,applied:report.ledger.length,affectedDefinitions:report.functions.length,privateBackup:file})+'\n');
}finally{await db.end();}
