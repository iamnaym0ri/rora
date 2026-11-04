import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const query="SELECT p.oid::regprocedure::text signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('media_safety_provider_object_v1','media_safety_provider_objects_v1','media_safety_object_identity_v1','media_safety_provider_result_valid_v1','media_safety_provider_required_v1') ORDER BY 1";
const result=await withReadOnly(async q=>({helpers:await q('helpers',query)}));
if(result.sessionRole!=='rora_audit_ro'||result.readOnly!=='on'||!result.result.helpers.ok)throw Error('read-only catalog unavailable');
fs.writeFileSync(new URL('helper-catalog.json',import.meta.url),JSON.stringify({query,...result},null,2)+'\n');
process.stdout.write(JSON.stringify({role:result.sessionRole,readOnly:result.readOnly,helperCount:result.result.helpers.rowCount})+'\n');
