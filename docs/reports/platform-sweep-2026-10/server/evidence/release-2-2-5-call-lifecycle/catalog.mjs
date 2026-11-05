import fs from 'node:fs';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={
 columns:`SELECT c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid IN ('public.call_sessions'::regclass,'public.call_participants'::regclass,'public.call_events'::regclass) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2`,
 constraints:`SELECT conrelid::regclass table_name,conname name,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid IN ('public.call_sessions'::regclass,'public.call_participants'::regclass,'public.call_events'::regclass) ORDER BY 1,2`,
 indexes:`SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' AND tablename IN ('call_sessions','call_participants','call_events') ORDER BY 1,2`,
 grants:`SELECT c.relname table_name,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END grantee,a.privilege_type FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid IN ('public.call_sessions'::regclass,'public.call_participants'::regclass,'public.call_events'::regclass) ORDER BY 1,2,3`,
 policies:`SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename IN ('call_sessions','call_participants','call_events') ORDER BY 1,2`
};
const result=await withReadOnly(async q=>{const out={};for(const [name,sql] of Object.entries(queries))out[name]=await q(name,sql);return out;});
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||Object.values(result.result).some(r=>!r.ok))throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify({queries,...result},null,2)+'\n');
process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,counts:Object.fromEntries(Object.entries(result.result).map(([k,v])=>[k,v.rowCount]))})+'\n');
