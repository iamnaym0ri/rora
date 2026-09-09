// SELECT-only operational/configuration evidence; no message/content/account rows.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(path.join(process.cwd(),'backend-logic/package.json'));
const env=require('dotenv').parse(fs.readFileSync('backend-logic/.env'));
const client=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,statement_timeout:15000,application_name:'rora_privacy_recon_readonly'});
const out=path.dirname(new URL(import.meta.url).pathname);
const data={observed_at_utc:new Date().toISOString(),queries:{},gaps:[]};
const queries={
 policy_configuration: `SELECT key,value FROM public.system_settings WHERE key IN ('signup_mode','email_sender_mode','waitlist_url','calls_enabled','moderation_enabled') ORDER BY key`,
 routing: `SELECT r.revision_seq,r.status,r.activated_at,x.workload,x.call_role,x.provider_id,x.model_policy_key,x.enabled FROM public.intelligence_routing_revisions r JOIN public.intelligence_routing_rules x ON x.revision_id=r.id WHERE r.status='active' ORDER BY x.workload,x.call_role`,
 actual_ai_destinations: `SELECT workload,call_role,provider,model,outcome,count(*)::int AS attempts,max(ended_at) AS latest_ended_at FROM public.intelligence_calls GROUP BY workload,call_role,provider,model,outcome ORDER BY workload,call_role,provider,model,outcome`,
 worker_execution: `SELECT process_key,outcome,count(*)::int AS retained_runs,max(finished_at) AS latest_finish,max(cadence_seconds) AS cadence_seconds FROM public.platform_process_runs GROUP BY process_key,outcome ORDER BY process_key,outcome`,
 migration_copies: `SELECT schemaname,relname,n_live_tup AS estimated_live_rows FROM pg_stat_user_tables WHERE schemaname='migration_backup' ORDER BY relname`,
 backlog_summary: `SELECT 'pending_signups_expired' AS category,count(*)::int AS count FROM pending_signups WHERE expires_at<now() UNION ALL SELECT 'verification_codes_expired',count(*)::int FROM email_verification_codes WHERE expires_at<now() UNION ALL SELECT 'deletion_pending_due',count(*)::int FROM account_deletion_requests WHERE status='pending' AND purge_after<now() UNION ALL SELECT 'intelligence_calls_past_retain_until',count(*)::int FROM intelligence_calls WHERE retain_until<now()`,
 recipe_kinds: `SELECT recipe_key,count(*)::int AS instances FROM verse_recipe_instances GROUP BY recipe_key ORDER BY recipe_key`,
 lifecycle_definitions: `SELECT n.nspname AS schema,p.proname AS name,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('rora_delete_user_dependents','purge_user_mod_records','begin_account_verse_dormancy','restore_account_verse_dormancy','finalize_deleted_owner_verses','delete_owned_verse_post_v1','authorize_channel_hub_attachment_cleanup','self_verse_reclaim_expired_jobs') ORDER BY p.proname`,
 auth_expiry_defaults: `SELECT table_name,column_name,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('pending_signups','email_verification_codes') AND column_name IN ('created_at','expires_at','attempts') ORDER BY table_name,column_name`,
};
try{
 await client.connect();await client.query('BEGIN READ ONLY');
 for(const [name,query] of Object.entries(queries)){
  await client.query('SAVEPOINT audit_item');
  try{data.queries[name]=(await client.query(query)).rows;}catch(e){data.gaps.push({query:name,code:e.code});await client.query('ROLLBACK TO SAVEPOINT audit_item');}
  await client.query('RELEASE SAVEPOINT audit_item');
 }
 await client.query('ROLLBACK');
}catch(e){data.gaps.push({query:'connection',code:e.code||e.name});}finally{await client.end();}
fs.writeFileSync(path.join(out,'runtime-facts.json'),JSON.stringify(data,null,2)+'\n');
process.stdout.write(JSON.stringify({counts:Object.fromEntries(Object.entries(data.queries).map(([k,v])=>[k,v.length])),gaps:data.gaps})+'\n');
