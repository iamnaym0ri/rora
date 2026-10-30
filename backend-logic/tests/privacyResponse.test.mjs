import {expect,test} from 'vitest';
import {mkdtemp,readFile,stat,rm,mkdir,symlink,chmod} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {assessmentTemplate,preparePrivacyResponse,writeRestrictedCandidates,encryptPrivacyResponse,decryptPrivacyResponse,expirePrivacyDeliveryCopy,privateCaseDirectory} from '../shared/privacyResponse.js';
import {expirePreparedDeliveries} from '../scripts/expirePrivacyDeliveries.mjs';
const now=new Date('2026-09-07T12:00:00Z'),expiresAt='2026-09-08T12:00:00Z';
const bundle={taskId:'task',userId:42,candidates:[{kind:'note',key:'1',hash:'current',record:{body:'PRIVATE REPORTER AND USER TEXT',author:'OTHER PERSON'}}]};
function reviewed(){const a=assessmentTemplate(bundle);return {...a,state:'reviewed',identityReviewReference:'private:identity',thirdPartyReviewReference:'private:other-person-review',assessmentReference:'private:decision',responseText:'Here is your reviewed information. Reply for reconsideration.',records:[{...a.records[0],decision:'redact',basisReference:'private:field-review',disclosureText:'Information about the requester only.'}]};}
test('requires a fresh decision on every candidate and identity/third-party review',()=>{
 for(const assessment of [assessmentTemplate(bundle),{...reviewed(),thirdPartyReviewReference:''},{...reviewed(),records:[]},{...reviewed(),records:[{...reviewed().records[0],hash:'stale'}]}])expect(()=>preparePrivacyResponse(bundle,assessment,{now,expiresAt})).toThrow();
 expect(JSON.stringify(preparePrivacyResponse(bundle,reviewed(),{now,expiresAt}))).not.toContain('OTHER PERSON');
});
test('encrypts reviewed information, keeps key separate, detects tampering, and expires delivery copies',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'rora-privacy-fixture-'));
 try{
  await writeRestrictedCandidates(dir,bundle);const response=preparePrivacyResponse(bundle,reviewed(),{now,expiresAt});
  const receipt=await encryptPrivacyResponse(dir,response);expect(receipt.state).toBe('prepared_not_sent');
  const bytes=await readFile(path.join(dir,'response.encrypted.json'),'utf8'),key=await readFile(path.join(dir,'response.key'),'utf8');
  expect(bytes).not.toContain('requester');expect(bytes).not.toContain(key.trim());
  expect((await stat(path.join(dir,'response.key'))).mode&0o077).toBe(0);
  const artifact=JSON.parse(bytes);expect(decryptPrivacyResponse(artifact,key)).toEqual(response);
  expect(()=>decryptPrivacyResponse({...artifact,tag:Buffer.alloc(16).toString('base64')},key)).toThrow();
  expect(await expirePrivacyDeliveryCopy(dir,{now})).toEqual({expired:false});
  expect(await expirePrivacyDeliveryCopy(dir,{now:new Date(expiresAt)})).toEqual({expired:true});
  await expect(readFile(path.join(dir,'response.key'))).rejects.toMatchObject({code:'ENOENT'});
  expect(JSON.parse(await readFile(path.join(dir,'candidates.json'),'utf8')).state).toBe('restricted_unreviewed');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('refuses a shared directory, symlink and excessive retention',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'rora-privacy-path-'));
 try{
  // chmod after mkdir: mkdir's mode is masked by the process umask (0077 on hardened hosts), so a "shared" directory needs an explicit mode.
  await mkdir(path.join(dir,'shared'));await chmod(path.join(dir,'shared'),0o755);await expect(privateCaseDirectory(path.join(dir,'shared'))).rejects.toThrow('permissions');
  await symlink(dir,path.join(dir,'linked'));await expect(privateCaseDirectory(path.join(dir,'linked'))).rejects.toThrow('symlink');
  expect(()=>preparePrivacyResponse(bundle,reviewed(),{now,expiresAt:'2030-01-01'})).toThrow('expiry');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('scheduled expiry removes only expired delivery copies and rejects linked cases',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'rora-privacy-expiry-'));
 try{
  const expired=path.join(dir,'expired'),live=path.join(dir,'live');
  await writeRestrictedCandidates(expired,bundle);
  await encryptPrivacyResponse(expired,preparePrivacyResponse(bundle,reviewed(),{now:new Date('2000-01-01'),expiresAt:'2000-01-02'}));
  await encryptPrivacyResponse(live,preparePrivacyResponse(bundle,reviewed(),{expiresAt:new Date(Date.now()+86400000).toISOString()}));
  await symlink(live,path.join(dir,'linked'));
  expect(await expirePreparedDeliveries(dir)).toEqual({examined:2,expired:1,skipped:1,failed:0});
  await expect(readFile(path.join(expired,'response.key'))).rejects.toMatchObject({code:'ENOENT'});
  expect(await readFile(path.join(live,'response.key'),'utf8')).toBeTruthy();
  expect(await readFile(path.join(expired,'candidates.json'),'utf8')).toContain('restricted_unreviewed');
 }finally{await rm(dir,{recursive:true,force:true});}
});
