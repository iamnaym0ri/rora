// Scan only the newly built serving trees, not datasets or the recovery snapshot.
import fs from 'node:fs/promises';import path from 'node:path';import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const root=path.resolve(new URL('../../../../',import.meta.url).pathname);
const local=require('dotenv').parse(await fs.readFile('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const raw=JSON.parse(await fs.readFile('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/runtime-config.json'));
const entries=Object.entries(local);
for(const s of Object.values(raw.services))for(const [k,v] of Object.entries(s.variables||{}))entries.push([k,typeof v==='string'?v:v?.value]);
const secrets=[...new Set(entries.filter(([k,v])=>/SECRET|TOKEN|PASSWORD|SERVICE_ROLE|API_KEY/.test(k)&&typeof v==='string'&&v.length>=20).map(([,v])=>v))];
let scanned=0,bytes=0;const failures=[];
for(const folder of [path.join(root,'rora-frontend/dist'),path.join(root,'backend-logic/priv-portal-dist'),'/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/backend-artifact']){
 const pending=[folder];
 while(pending.length){
  const directory=pending.pop();
  for(const e of await fs.readdir(directory,{withFileTypes:true})){
   const file=path.join(directory,e.name),relative=path.relative(folder,file);
   if(e.isSymbolicLink()){failures.push({file:relative,reason:'unexpected_symlink'});continue;}
   if(e.isDirectory()){if(['node_modules','uploads'].includes(e.name)){
     if((await fs.readdir(file)).length)failures.push({file:relative,reason:'unexpected_runtime_payload'});
    }else pending.push(file);continue;}
   if(/^\.env|\.env$|\.dump$|\.pem$|\.key$/.test(e.name)){failures.push({file:relative,reason:'sensitive_file_type'});continue;}
   if(!/\.(?:js|mjs|cjs|json|html|css|md|txt|yaml|yml)$/.test(e.name))continue;
   const text=await fs.readFile(file,'utf8');scanned++;bytes+=Buffer.byteLength(text);
   if(secrets.some(secret=>text.includes(secret)))failures.push({file:relative,reason:'configured_secret_match'});
  }
 }
}
const report={at:new Date().toISOString(),scope:'New frontend/admin/backend serving trees; exact configured secrets and sensitive-file exclusions; no whole-snapshot scan',textFiles:scanned,textBytes:bytes,failures};
await fs.writeFile(new URL('../public-cache-artifact-secret-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify({textFiles:scanned,textBytes:bytes,failures:failures.length})+'\n');
if(failures.length)process.exitCode=1;
