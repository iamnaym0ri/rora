import fs from 'node:fs';import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={functions:`SELECT p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition,md5(pg_get_functiondef(p.oid)) md5,p.prosecdef definer,p.proconfig config,p.proacl::text acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('apply_channel_hub_message_send_v2','media_safety_store_admission_v1','media_safety_record_envelope_v1','media_safety_admission_hold_v1') ORDER BY 1`};
const result=await withReadOnly(async q=>{const out={};for(const[k,s]of Object.entries(queries))out[k]=await q(k,s);return out;});
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||Object.values(result.result).some(r=>!r.ok))throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('send-catalog.json',import.meta.url),JSON.stringify({queries,...result},null,2)+'\n');process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,functions:result.result.functions.rowCount})+'\n');
