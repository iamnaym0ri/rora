// Authorized resource-permission probe. Only a fresh, empty synthetic prefix is
// purged; no cache rule, real object or deployment is changed. Not a byte test.
import fs from 'node:fs';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';
const raw=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}));
const service='6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const env=Object.fromEntries(Object.entries(raw.services[service].variables).map(([k,v])=>[k,typeof v==='string'?v:v?.value]));
const zone='d1343ab529fc97ee0f1281eca178a637';if(env.CLOUDFLARE_ZONE_ID!==zone||!env.CLOUDFLARE_PURGE_TOKEN)throw new Error('runtime_purge_not_configured');
const prefix='api.rorasocial.com/media/legal-permission-proof-'+crypto.randomUUID();
const r=await fetch('https://api.cloudflare.com/client/v4/zones/'+zone+'/purge_cache',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+env.CLOUDFLARE_PURGE_TOKEN,'content-type':'application/json'},body:JSON.stringify({prefixes:[prefix]})});const b=await r.json();
const report={observedAt:new Date().toISOString(),service,zone,status:r.status,accepted:r.ok&&b.success===true,errorCodes:(b.errors||[]).map(x=>x.code),purpose:'actual Cache Purge permission on a unique empty synthetic prefix',syntheticPrefix:prefix,realObjectMutations:0,configurationMutations:0,byteDenialProven:false,limitations:'No live fixture or effective rule proof; no removal obligation marked complete. Credential scope beyond this tested permission is not established.'};
fs.writeFileSync(new URL('../combined-media-purge-permission.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
