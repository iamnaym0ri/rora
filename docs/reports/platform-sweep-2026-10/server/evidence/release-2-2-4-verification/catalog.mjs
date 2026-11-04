// Verification only: dedicated audit identity, no privileged fallback, every query recorded.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { withReadOnly } from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const base=new URL('.',import.meta.url);
const prior=JSON.parse(fs.readFileSync(new URL('../release-2-2-4-application/apply/catalog-after.json',base)));
const queries={...prior.queries,
 audit_functions:"SELECT p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='sweep_audit' ORDER BY 1",
 audit_countables:"SELECT * FROM sweep_audit.countable_columns ORDER BY 1,2"
};
const raw=await withReadOnly(async q=>{const out={};for(const [k,sql] of Object.entries(queries))out[k]=await q(k,sql);return out;});
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const checks=Object.keys(prior.queries).map(k=>({name:k,count:raw.result[k].rows?.length,sha256:hash(raw.result[k].rows),matchesReceipt:raw.result[k].ok&&hash(raw.result[k].rows)===hash(prior.facts[k])}));
const out={at:new Date().toISOString(),identity:raw.identity,sessionRole:raw.sessionRole,readOnly:raw.readOnly,queries,checks,function:raw.result.function.rows?.[0],pass:raw.sessionRole==='rora_audit_ro'&&raw.readOnly==='on'&&checks.every(c=>c.matchesReceipt)};
fs.writeFileSync(new URL('catalog.json',base),JSON.stringify(out,null,2)+'\n');
fs.writeFileSync(new URL('audit-capabilities.json',base),JSON.stringify({queries:{audit_functions:queries.audit_functions,audit_countables:queries.audit_countables},functions:raw.result.audit_functions,countables:raw.result.audit_countables},null,2)+'\n');
console.log(JSON.stringify(out,null,2));
if(!out.pass)process.exitCode=1;
