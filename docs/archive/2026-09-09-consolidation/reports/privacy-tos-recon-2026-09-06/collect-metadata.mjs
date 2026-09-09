// Read-only audit collector. Never imports application bootstrap or reads user rows.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd();
const require = createRequire(path.join(root, 'backend-logic/package.json'));
const dotenv = require('dotenv');
const { Client } = require('pg');
const env = dotenv.parse(fs.readFileSync(path.join(root, 'backend-logic/.env')));
const out = path.dirname(new URL(import.meta.url).pathname);
const result = { observed_at_utc: new Date().toISOString(), environment: 'database selected by existing backend .env; identity corroborated with deployment reports, not independently provider-certified', queries: {}, gaps: [] };
const client = new Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10000, statement_timeout: 15000, application_name: 'rora_privacy_recon_readonly' });
const queries = {
  tables: `SELECT n.nspname AS schema,c.relname AS name,c.relkind AS kind,c.relrowsecurity AS rls,c.relforcerowsecurity AS force_rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p','v','m','f') ORDER BY 1,2`,
  columns: `SELECT table_schema,table_name,column_name,ordinal_position,data_type,udt_name,is_nullable FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2,4`,
  foreign_keys: `SELECT n.nspname AS schema,c.relname AS table_name,con.conname,pg_get_constraintdef(con.oid) AS definition FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE con.contype='f' AND n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY 1,2,3`,
  policies: `SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies ORDER BY 1,2,3`,
  triggers: `SELECT n.nspname AS schema,c.relname AS table_name,t.tgname,t.tgenabled,p.proname AS function_name FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid WHERE NOT t.tgisinternal AND n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY 1,2,3`,
  routines: `SELECT n.nspname AS schema,p.proname AS name,pg_get_function_identity_arguments(p.oid) AS arguments,p.prosecdef AS security_definer FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','auth','storage') ORDER BY 1,2,3`,
  buckets: `SELECT id,name,public,file_size_limit,allowed_mime_types FROM storage.buckets ORDER BY id`,
  extensions: `SELECT extname FROM pg_extension ORDER BY extname`,
  publications: `SELECT pubname,schemaname,tablename FROM pg_publication_tables ORDER BY 1,2,3`,
};
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  result.read_only = (await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only;
  for (const [name, query] of Object.entries(queries)) {
    await client.query('SAVEPOINT audit_query');
    try { result.queries[name] = (await client.query(query)).rows; }
    catch (error) { result.gaps.push({ query: name, code: error.code || 'unknown' }); await client.query('ROLLBACK TO SAVEPOINT audit_query'); }
    await client.query('RELEASE SAVEPOINT audit_query');
  }
  if (result.queries.extensions?.some(row => row.extname === 'pg_cron')) {
    // Exclude cron command text: it may contain secrets or private endpoints.
    result.queries.cron = (await client.query('SELECT jobid,jobname,schedule,active FROM cron.job ORDER BY jobid')).rows;
    result.queries.cron_runs = (await client.query("SELECT jobid,status,count(*)::int AS runs,max(end_time) AS latest_end FROM cron.job_run_details GROUP BY jobid,status ORDER BY jobid,status")).rows;
  }
  await client.query('ROLLBACK');
} catch (error) { result.gaps.push({ query: 'connection', code: error.code || error.name }); }
finally { await client.end().catch(() => {}); }
fs.writeFileSync(path.join(out, 'database-metadata.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ read_only: result.read_only, counts: Object.fromEntries(Object.entries(result.queries).map(([k,v]) => [k,v.length])), gaps: result.gaps }) + '\n');
