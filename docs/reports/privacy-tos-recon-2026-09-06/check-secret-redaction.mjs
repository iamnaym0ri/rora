// Compare known configured secret values in memory; save names/counts only, never values.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const out=path.dirname(new URL(import.meta.url).pathname);
const require=createRequire(path.join(process.cwd(),'backend-logic/package.json'));
const env=require('dotenv').parse(fs.readFileSync('backend-logic/.env'));
const candidates=Object.entries(env).filter(([k,v])=>/SECRET|TOKEN|PASSWORD|DATABASE_URL|REDIS_URL|API_KEY/i.test(k)&&String(v).length>=16);
const hits=[];
for(const name of fs.readdirSync(out)){
 const file=path.join(out,name);if(!fs.statSync(file).isFile())continue;
 const content=fs.readFileSync(file,'utf8');
 for(const[key,value]of candidates)if(content.includes(value))hits.push({file:name,credential_variable_name:key});
}
const result={observed_at_utc:new Date().toISOString(),passed:hits.length===0,configured_secret_values_compared:candidates.length,hits,scope:'Known backend env secret/credential values checked in memory; no values emitted. This complements personal-email/JWT/hidden-URL scans.'};
fs.writeFileSync(path.join(out,'credential-redaction-check.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
if(hits.length)process.exitCode=1;
