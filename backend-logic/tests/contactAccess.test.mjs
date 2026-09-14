import { beforeEach, expect, test, vi } from 'vitest';
import {createHash} from 'node:crypto';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../moderationArch/privilege/privilegeAuditService.js',()=>({recordAuditEventRequired:vi.fn()}));
import {lookupTaskContact} from '../moderationArch/privilege/contactAccessService.js';
const taskId='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',actor={id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',tier:'admin'};
const input={actor,session:{id:'session'},taskId,userId:42,stepUpVerified:true};
let task,audit,reads;
const database={from(table){reads.push(table);const q={select:()=>q,eq:()=>q,limit:()=>q,ilike:()=>q,maybeSingle:async()=>({data:table==='legal_admin_tasks'?task:{id:42,username:'fixture',email:'fixture@example.test'},error:null})};return q;}};
beforeEach(()=>{task={id:taskId,actor_account_id:actor.id,purpose:'privacy_request',subject_user_id:42,identity_review_reference:'restricted:review',expires_at:'2030-01-01',closed_at:null};audit=vi.fn(async()=>({ok:true}));reads=[];});
const run=(changes={},options={})=>lookupTaskContact({...input,...changes},{database,audit,approved:true,now:new Date('2026-09-07'),...options});
test('moderator, stale verification and unapproved feature stop before reading a task',async()=>{
 for(const changes of [{actor:{...actor,tier:'mod'}},{stepUpVerified:false}])await expect(run(changes)).rejects.toMatchObject({status:403});
 await expect(run({},{approved:false})).rejects.toMatchObject({code:'contact_lookup_not_approved'});expect(reads).toEqual([]);
});
test('assignment, identity review, scope, closure and expiry are enforced before account lookup',async()=>{
 for(const changes of [{actor_account_id:'other'},{identity_review_reference:null},{subject_user_id:43},{closed_at:'2026-01-01'},{expires_at:'2026-01-01'},{purpose:'marketing'}]){
  const original={...task};Object.assign(task,changes);await expect(run()).rejects.toMatchObject({status:403});task=original;
 }expect(reads).not.toContain('rora');
});
test('audit failure withholds contact data; audit payload never includes an address',async()=>{
 audit.mockRejectedValueOnce(new Error('audit unavailable'));await expect(run()).rejects.toThrow('audit unavailable');expect(reads).not.toContain('rora');
 const result=await run();expect(result.id).toBe(42);expect(JSON.stringify(audit.mock.calls)).not.toContain('fixture@example.test');
});
test('exact email lookup must match the task and excludes simultaneous account-ID scope',async()=>{
 const email='fixture@example.test';task.lookup_email_hash=createHash('sha256').update(email).digest('hex');
 await expect(run({userId:null,email:'someone@example.test'})).rejects.toMatchObject({code:'task_scope_mismatch'});
 await expect(run({email})).rejects.toMatchObject({code:'invalid_contact_lookup'});
 expect((await run({userId:null,email})).id).toBe(42);
});
test('a sealed account is found through the keyed index, never the readable column, and its address is opened after authorization',async()=>{
 const {generateKeyMaterial,resetKeyringCache}=await import('../shared/protectedData.js');
 const saved={...process.env};
 Object.assign(process.env,{RORA_PROTECTED_FIELDS:'sealed',RORA_DATA_KEY_ACTIVE:'k1',RORA_DATA_KEY_K1:generateKeyMaterial(),RORA_INDEX_KEY_ACTIVE:'k1',RORA_INDEX_KEY_K1:generateKeyMaterial()});
 resetKeyringCache();
 try{
  const fields=await import('../roraArch/contracts/protectedFields.js');
  const email='sealed.person@example.test';
  const sealedRow={id:42,username:'fixture',email:null,...fields.emailColumns({id:42,email,mode:'sealed'})};
  const filters=[];
  const sealedDb={from(table){reads.push(table);const q={select:(cols)=>(filters.push(['select',cols]),q),eq:(...a)=>(filters.push(['eq',...a]),q),limit:()=>q,in:(...a)=>(filters.push(['in',...a]),q),ilike:(...a)=>(filters.push(['ilike',...a]),q),
   maybeSingle:async()=>{if(table==='legal_admin_tasks')return{data:task,error:null};const idx=filters.find((f)=>f[0]==='in');return{data:idx&&idx[2].includes(sealedRow.email_bidx)?sealedRow:null,error:null};}};return q;}};
  task.lookup_email_hash=fields.emailIndex(email);
  const result=await lookupTaskContact({...input,userId:null,email:'Sealed.Person@Example.test'},{database:sealedDb,audit,approved:true,now:new Date('2026-09-07')});
  expect(result).toEqual({id:42,username:'fixture',email});
  expect(filters.some((f)=>f[0]==='ilike')).toBe(false);
  expect(filters.find((f)=>f[0]==='in')[1]).toBe('email_bidx');
  expect(JSON.stringify(audit.mock.calls)).not.toContain(email);
  const miss=await lookupTaskContact({...input,userId:42},{database:{from(table){const q={select:()=>q,eq:()=>q,limit:()=>q,maybeSingle:async()=>({data:table==='legal_admin_tasks'?task:{...sealedRow,email_enc:'v1.email.k1.tampered'},error:null})};return q;}},audit,approved:true,now:new Date('2026-09-07')}).catch((e)=>e);
  expect(miss).toMatchObject({code:'contact_lookup_failed',status:503});
 }finally{
  for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];
  Object.assign(process.env,saved);resetKeyringCache();
 }
});
