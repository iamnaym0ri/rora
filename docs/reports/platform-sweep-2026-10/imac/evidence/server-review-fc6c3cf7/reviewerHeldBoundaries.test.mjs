// Reviewer reproductions: synthetic text/ids, real gate/store and schemas.
// Passing DEFECT assertions reproduce a problem, not acceptance.
import express from 'express';
import request from 'supertest';
import {beforeEach, expect, test, vi} from 'vitest';
const state=vi.hoisted(()=>({memory:null}));
vi.mock('../shared/db.js',()=>({supabase:{from:(...a)=>state.memory.client.from(...a)}}));
vi.mock('../shared/logger.js',()=>({logger:{info:vi.fn(),warn:vi.fn(),error:vi.fn()}}));
const {createMemoryTables}=await import('./helpers/memoryTables.mjs');
const {screenTextBeforeWrite}=await import('../middlewares/textScreeningGate.js');
const {holdable,heldTarget}=await import('../moderationArch/textSafety/heldTextService.js');
const {sendStagedMessageSchema}=await import('../roraArch/schemas/sendMessageSchema.js');
const {verseChatMessageEditSchema}=await import('../verseArch/schemas/verseMessageMutationSchema.js');
const {commentEditSchema}=await import('../roraArch/schemas/commentMutationSchema.js');
const OP='11111111-2222-4333-8444-555555555555';
const HOLD='[sweep-test] zqxv-canary-hold';
function app(){
 const a=express(); a.use(express.json());
 a.use((req,res,next)=>{req.user={id:960001};next();});
 const written=vi.fn((req,res)=>res.status(201).json({written:true}));
 a.post('/messages/send',screenTextBeforeWrite('main_dm',['text'],{existingOperation:async()=>false}),written);
 a.post('/messages/send-staged',screenTextBeforeWrite('main_dm',['text']),written);
 a.patch('/chat/messages/:messageId',screenTextBeforeWrite('verse_chat',['content']),written);
 a.patch('/posts/:postId/comments/:commentId',screenTextBeforeWrite('verse_comment',['text']),written);
 return {a,written};
}
beforeEach(()=>{
 state.memory=createMemoryTables({held_texts:[]},{triggers:{held_texts:(r,t)=>t.held_texts.filter(x=>x.user_id===r.user_id&&x.surface===r.surface&&x.operation_key&&x.operation_key===r.operation_key).length>1?{code:'23505'}:null}});
});
test('DEFECT H1: same operation with different held text/target receives old success instead of conflict',async()=>{
 const {a}=app();
 const first=await request(a).post('/messages/send').set('Idempotency-Key',OP).send({threadId:2,text:HOLD});
 const changed=await request(a).post('/messages/send').set('Idempotency-Key',OP).send({threadId:999,text:HOLD+' changed'});
 expect(first.status).toBe(202); expect(changed.status).toBe(202);
 expect(changed.body.heldId).toBe(first.body.heldId);
 expect(changed.body.target.id).toBe('2');
 expect(state.memory.tables.held_texts).toHaveLength(1);
 expect(state.memory.tables.held_texts[0].request.body.threadId).toBe(2);
});
test('DEFECT H1: retry of the exact held request bypasses its receipt when screening later allows it',async()=>{
 const {a}=app();
 expect((await request(a).post('/messages/send').set('Idempotency-Key',OP).send({threadId:2,text:HOLD})).status).toBe(202);
 // A list revision can remove a term; the normal receipt is still absent.
 const b=express();b.use(express.json());b.use((req,res,next)=>{req.user={id:960001};next();});
 const written=vi.fn((req,res)=>res.status(201).json({written:true}));
 b.post('/messages/send',screenTextBeforeWrite('main_dm',['text'],{screen:()=>({decision:'allow'}),existingOperation:async()=>false}),written);
 const same=await request(b).post('/messages/send').set('Idempotency-Key',OP).send({threadId:2,text:HOLD});
 expect(same.status).toBe(201); expect(written).toHaveBeenCalledOnce();
 expect(state.memory.tables.held_texts[0].state).toBe('held');
});
test('DEFECT H1: changed ordinary text under held operation runs the write handler and leaves the held copy',async()=>{
 const {a,written}=app();
 await request(a).post('/messages/send').set('Idempotency-Key',OP).send({threadId:2,text:HOLD});
 const changed=await request(a).post('/messages/send').set('Idempotency-Key',OP).send({threadId:2,text:'[sweep-test] ordinary'});
 expect(changed.status).toBe(201); expect(written).toHaveBeenCalledOnce();
 expect(state.memory.tables.held_texts[0].state).toBe('held');
});
test('DEFECT H2: schema-valid staged attachment is accepted into a text-only hold',async()=>{
 const body=sendStagedMessageSchema.parse({threadId:2,text:HOLD,stagedAttachments:[{slot:0,source:{name:'shapes.png',type:'image/png',size:123,sha256:'a'.repeat(64)}}]});
 expect(holdable({body})).toBe(true);
 const {a,written}=app();
 const r=await request(a).post('/messages/send-staged').set('Idempotency-Key',OP).send(body);
 expect(r.status).toBe(202);expect(written).not.toHaveBeenCalled();
 expect(state.memory.tables.held_texts[0].request.body.stagedAttachments).toHaveLength(1);
});
test('DEFECT H3: real chat-edit schema and route lose the held target',async()=>{
 const body=verseChatMessageEditSchema.parse({verseType:'aesthetic',verseId:61,content:HOLD});
 const {a}=app(); const r=await request(a).patch('/chat/messages/77?verseType=aesthetic&verseId=61').send(body);
 expect(r.status).toBe(202);
 expect(r.body.target).toEqual({type:'verse_channel',id:null});
});
test('DEFECT H3: a Verse comment edit loses query-only runtime context from its stored request',async()=>{
 const body=commentEditSchema.parse({text:HOLD});
 const {a}=app(); const r=await request(a).patch('/posts/77/comments/88?verseType=custom&verseId=61').send(body);
 expect(r.status).toBe(202);
 expect(state.memory.tables.held_texts[0].request.query).toBeUndefined();
 expect(state.memory.tables.held_texts[0].request.body.verseId).toBeUndefined();
 expect(state.memory.tables.held_texts[0].request.params).toEqual({postId:'77',commentId:'88'});
});
test('DEFECT H3: predefined profile settings have no Verse target',()=>{
 expect(heldTarget('verse_profile',{method:'POST',params:{},body:{verseType:'aesthetic',path:'profile.bio',value:HOLD},user:{id:960001}}))
  .toEqual({type:'verse_profile',id:null});
});
