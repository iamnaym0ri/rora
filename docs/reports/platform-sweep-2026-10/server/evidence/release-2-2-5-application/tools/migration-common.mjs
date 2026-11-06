import fs from 'node:fs';
import crypto from 'node:crypto';
import {BASE,ro} from './db.mjs';
export {BASE,ro};
export const SRC='/home/iamnaym0ri/rora-ps-release225/src';
export const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
export const manifest=JSON.parse(fs.readFileSync(SRC+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-assembly/migration-manifest.json')).migrations;
manifest.push({number:41,sql:{path:'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql',sha256:'49dc62b64fa67d3699821eb466f6289566598500b8bc5379b69f27751f673cf7'},rollback:{path:'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql',sha256:'7c3a5dd167328303084e3df86511dadc7d8b5093a46992a67926c7ba53f0eaaa'}});
export function source(n){const m=manifest.find(x=>x.number===n);if(!m)throw Error('migration number');for(const f of [m.sql,m.rollback])if(sha(fs.readFileSync(SRC+'/'+f.path))!==f.sha256)throw Error('migration hash mismatch');return fs.readFileSync(SRC+'/'+m.sql.path,'utf8');}
export function definitions(n){return [...source(n).matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)([\s\S]*?)AS\s+(\$\w*\$)([\s\S]*?)\3/gi)].map(m=>({name:m[1],header:m[2],body:m[4]}));}
export function patches(n){return [...source(n).matchAll(/DECLARE d text\s*:=\s*pg_get_functiondef\('([^']+)'::regprocedure\);[\s\S]*?IF md5\(d\)\s*=\s*'([a-f0-9]+)' THEN RETURN/g)].map(m=>({signature:m[1],md5:m[2]}));}
export const TABLES=['main_messages','dm_messages','verse_chat_messages','media_admissions','media_upload_stages','moderation_media_jobs','channel_hub_send_receipts','channel_hub_message_attachments','channel_hub_attachment_stages','verses','call_sessions','call_webhook_events','rora_posts','rora','provider_gif_clearances','verse_text_post_operations','account_deletion_verifications','account_deletion_requests','account_cleanup_steps','admin_record_controls','admin_retention_rules','user_case_notes','privilege_audit_log'];
export const QUERIES={
 relations:`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1`,
 columns:`SELECT c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname=ANY($1) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,
 constraints:`SELECT c.relname table_name,k.conname name,k.contype type,pg_get_constraintdef(k.oid) definition,k.convalidated validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1,2`,
 indexes:`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
 policies:`SELECT tablename table_name,policyname name,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
 triggers:`SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,
 functions:`SELECT p.oid::regprocedure::text signature,p.proname name,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,p.provolatile volatility,p.proconfig config,p.proacl::text acl,md5(pg_get_functiondef(p.oid)) md5,p.prosrc body,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,has_function_privilege('service_role',p.oid,'EXECUTE') service_role,has_function_privilege('rora_media_worker',p.oid,'EXECUTE') rora_media_worker FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1) ORDER BY 1`
};
export const FNAMES=[...new Set(manifest.flatMap(m=>[...definitions(m.number).map(f=>f.name),...patches(m.number).map(f=>f.signature.match(/public\.(\w+)/)[1])]))];
export async function snapshot(q){const out={};for(const [name,sql] of Object.entries(QUERIES))out[name]=await q(sql,[name==='functions'?FNAMES:TABLES]);return out;}
export function save(file,data){fs.writeFileSync(BASE+'/'+file,JSON.stringify(data,null,2)+'\n',{mode:0o600});}
