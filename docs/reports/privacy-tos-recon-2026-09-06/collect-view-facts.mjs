// Metadata only; no rows from the source view are selected.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(path.join(process.cwd(),'backend-logic/package.json'));
const env=require('dotenv').parse(fs.readFileSync('backend-logic/.env'));
const client=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,statement_timeout:15000,application_name:'rora_privacy_recon_view_metadata'});
const out=path.dirname(new URL(import.meta.url).pathname);
const result={observed_at_utc:new Date().toISOString(),method:'Explicit read-only transaction; view definitions and constraints only',queries:{},gaps:[]};
try{
 await client.connect();await client.query('BEGIN READ ONLY');
 result.queries.builder_source_view=(await client.query("SELECT schemaname,viewname,definition FROM pg_views WHERE schemaname='public' AND viewname='verse_builder_feature_sources'")).rows;
 result.queries.birth_constraints=(await client.query("SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='public.rora'::regclass AND pg_get_constraintdef(oid) ILIKE '%birth%'")).rows;
 await client.query('ROLLBACK');
}catch(e){result.gaps.push({code:e.code||e.name});}finally{await client.end();}
fs.writeFileSync(path.join(out,'view-facts.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
