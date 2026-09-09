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
