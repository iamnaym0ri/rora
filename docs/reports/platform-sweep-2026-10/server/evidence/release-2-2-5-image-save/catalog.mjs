import fs from 'node:fs';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={
 columns:`SELECT a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='public.verses'::regclass AND a.attname IN ('verse_id','owner_user_id','status','visibility','is_predefined','allow_image_save','content_policy_revision') AND NOT a.attisdropped ORDER BY 1`,
 constraints:`SELECT conname name,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid='public.verses'::regclass AND contype='c' ORDER BY 1`,
 grants:`SELECT coalesce(r.rolname,'PUBLIC') grantee,a.privilege_type FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a LEFT JOIN pg_roles r ON r.oid=a.grantee WHERE c.oid='public.verses'::regclass ORDER BY 1,2`,
 policies:`SELECT policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename='verses' ORDER BY 1`,
 functions:`SELECT p.proname name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='set_verse_content_policy_v1'`,
 table:`SELECT relname name,relrowsecurity rls,relforcerowsecurity force_rls FROM pg_class WHERE oid='public.verses'::regclass`
};
const result=await withReadOnly(async q=>{const out={};for(const [name,sql] of Object.entries(queries))out[name]=await q(name,sql);return out;});
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||Object.values(result.result).some(r=>!r.ok))throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify({queries,...result},null,2)+'\n');
process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,counts:Object.fromEntries(Object.entries(result.result).map(([k,v])=>[k,v.rowCount]))})+'\n');
