import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={
 functions:`SELECT p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition,md5(pg_get_functiondef(p.oid)) md5,p.prosecdef definer,p.proconfig config,p.proacl::text acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('media_safety_hub_attachment_hold_v1','apply_channel_hub_message_send','media_safety_resolve_items_v1','media_safety_admission_record_v1','media_safety_release_v1','media_safety_record_admission_v1','media_safety_admission_job_v1','media_safety_requirements_v1','media_safety_build_admission_v1') ORDER BY 1`,
 columns:`SELECT c.relname table_name,a.attname column_name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname IN ('channel_hub_message_attachments','channel_hub_send_receipts','verse_chat_messages') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,
 triggers:`SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal AND c.oid IN ('public.channel_hub_message_attachments'::regclass,'public.verse_chat_messages'::regclass) ORDER BY 1,2`};
const result=await withReadOnly(async q=>{const out={};for(const[name,sql]of Object.entries(queries))out[name]=await q(name,sql);return out;});
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||Object.values(result.result).some(r=>!r.ok))throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify({queries,...result},null,2)+'\n');
process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,counts:Object.fromEntries(Object.entries(result.result).map(([k,v])=>[k,v.rowCount]))})+'\n');
