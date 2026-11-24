import {test,expect} from 'vitest';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {runRiskPolicyOperation} from '../scripts/riskPolicyRelease.mjs';
test('policy preparation requires exact owner approval, preserves gates/history and refuses to restart established notice',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rora-policy-proof-'));try{
 const catalogFile=path.join(root,'catalog.json'),releaseFile=path.join(root,'release.json'),input=path.join(root,'input.json');
 fs.copyFileSync(new URL('../../shared/legal/catalog.json',import.meta.url),catalogFile);fs.copyFileSync(new URL('../../shared/legal/release.json',import.meta.url),releaseFile);fs.writeFileSync(releaseFile,JSON.stringify({...JSON.parse(fs.readFileSync(releaseFile)),activationAllowed:false},null,2)+'\n'); // unarmed fixture (release.json is armed since 2.2.19z.6): preparing a notice must never arm
 const original=fs.readFileSync(catalogFile,'utf8'),spec={approved:false,operator:'Joshua Nyamori',approvalReference:'synthetic:approval',privacy:'privacy:2026-09-12.r7:8724ced99a5003a0',operation:'prepare-notice'};const write=()=>fs.writeFileSync(input,JSON.stringify(spec),{mode:0o600});write();
 const queries=[];let notice={privacy_id:'privacy:2026-09-09.r6:6c07fc4c65bec7d8'};const db={query:async(sql)=>{queries.push(sql);return{rows:sql.includes('SELECT * FROM legal_upcoming_notice')?[notice]:[]};},end:async()=>{}};const deps={openDatabase:async()=>db,catalogFile,releaseFile};
 await expect(runRiskPolicyOperation(input,deps)).rejects.toThrow('approval');expect(queries).toEqual([]);
 spec.approved=true;write();expect((await runRiskPolicyOperation(input,deps)).state).toContain('owner_deploy');expect(fs.readFileSync(catalogFile,'utf8')).toBe(original);expect(JSON.parse(fs.readFileSync(releaseFile)).activationAllowed).toBe(false);
 notice={...notice,published_at:'2026-09-01T00:00:00Z'};await expect(runRiskPolicyOperation(input,deps)).rejects.toThrow('established_notice');
 spec.operation='prepare-selection';write();await expect(runRiskPolicyOperation(input,deps)).rejects.toThrow('established_matching_notice');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
