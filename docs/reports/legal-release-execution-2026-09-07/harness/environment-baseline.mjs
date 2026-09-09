import fs from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=new URL('../../../../',import.meta.url),out=new URL('../',import.meta.url);
const require=createRequire(new URL('backend-logic/package.json',root));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,statement_timeout:15000,application_name:'rora_legal_release_baseline'});
const result={observedAt:new Date().toISOString(),databaseTarget:{hostname:new URL(env.DATABASE_URL).hostname,database:new URL(env.DATABASE_URL).pathname.slice(1),connectionFingerprint:createHash('sha256').update(env.DATABASE_URL).digest('hex')},queries:{},gaps:[]};
const queries={
 identity:'SELECT current_database() database, current_user AS actor, version(), current_setting(\'server_version_num\') AS server_version_num',
 extensions:'SELECT extname,extversion FROM pg_extension ORDER BY 1',
 tables:`SELECT n.nspname schema,c.relname name,c.relkind kind,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth','storage','supabase_migrations') AND c.relkind IN ('r','p','v','m') ORDER BY 1,2`,
 legalRoutines:`SELECT p.proname,pg_get_function_identity_arguments(p.oid) args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE '%legal%' OR p.proname LIKE '%eligib%' OR p.proname LIKE '%account%purge%' OR p.proname LIKE '%birthday%') ORDER BY 1`,
 legalColumns:`SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('rora','account_deletion_requests','user_case_notes','privilege_audit_log','platform_audience_daily') ORDER BY table_name,ordinal_position`,
 audience:`SELECT count(*)::int rows,min(day) first_day,max(day) last_day,max(computed_at) last_computed,count(*) FILTER(WHERE activity_recorded)::int measured_days,count(*) FILTER(WHERE average_age IS NOT NULL)::int age_days FROM platform_audience_daily`,
 accountCounts:'SELECT count(*)::int accounts,count(birth_date)::int birthdays FROM rora',
 pendingDeletion:`SELECT status,count(*)::int count FROM account_deletion_requests GROUP BY 1`,
 audiencePrivileges:`SELECT r.rolname,c.relname,has_table_privilege(r.rolname,c.oid,'SELECT') can_select,has_table_privilege(r.rolname,c.oid,'INSERT') can_insert,has_table_privilege(r.rolname,c.oid,'UPDATE') can_update,has_table_privilege(r.rolname,c.oid,'DELETE') can_delete FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='platform_audience_daily' AND r.rolname IN ('anon','authenticated','service_role','authenticator')`,
 audiencePolicies:`SELECT * FROM pg_policies WHERE tablename='platform_audience_daily'`,
 buckets:'SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets ORDER BY id',
 roleMemberships:`SELECT parent.rolname role,child.rolname member FROM pg_auth_members m JOIN pg_roles parent ON parent.oid=m.roleid JOIN pg_roles child ON child.oid=m.member WHERE parent.rolname IN ('anon','authenticated','service_role','authenticator') OR child.rolname IN ('anon','authenticated','service_role','authenticator')`,
};
try {await db.connect();await db.query('BEGIN READ ONLY');for(const [name,sql] of Object.entries(queries)){await db.query('SAVEPOINT q');try{result.queries[name]=(await db.query(sql)).rows;}catch(e){result.gaps.push({query:name,code:e.code});await db.query('ROLLBACK TO SAVEPOINT q');}await db.query('RELEASE SAVEPOINT q');}await db.query('ROLLBACK');}catch(e){result.gaps.push({query:'connection',code:e.code||e.name});}finally{await db.end();}
fs.writeFileSync(new URL('database-baseline.json',out),JSON.stringify(result,null,2)+'\n');
const config=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8'}));
// Shape only first; never print/persist environment variable values.
fs.writeFileSync(new URL('railway-config-shape.json',out),JSON.stringify({keys:Object.keys(config),servicesType:typeof config.services,serviceKeys:config.services?Object.keys(config.services):[]},null,2)+'\n');
process.stdout.write(JSON.stringify({database:result.databaseTarget.hostname,version:result.queries.identity, audience:result.queries.audience,grants:result.queries.audiencePrivileges,gaps:result.gaps,railwayKeys:Object.keys(config)},null,2)+'\n');
