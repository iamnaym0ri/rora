import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={functions:`SELECT p.oid::regprocedure::text signature,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,p.proconfig config,p.proacl::text acl,md5(pg_get_functiondef(p.oid)) md5,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('media_safety_apply_automated_decision_v1','media_safety_assessment_releasable_v1','media_safety_release_v1','media_safety_result_complete_v1','media_safety_result_capabilities_v1','media_safety_required_v1','media_safety_result_digests_v1') ORDER BY 1`};
const result=await withReadOnly(async q=>{const out={};for(const [name,sql] of Object.entries(queries))out[name]=await q(name,sql);return out;});
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||Object.values(result.result).some(r=>!r.ok))throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify({queries,...result},null,2)+'\n');
process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,functions:result.result.functions.rowCount})+'\n');
