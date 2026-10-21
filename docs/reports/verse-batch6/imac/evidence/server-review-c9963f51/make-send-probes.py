from pathlib import Path
import sys
p=Path(sys.argv[1]);raw=(p/'backend-logic/tests/msgMediaSafetySend.test.mjs').read_text().split('describe("F-MW2')[0]
a=raw.index('vi.mock("../shared/mediaUpload.js"');b=raw.index("vi.mock('../roraArch/services/mainMessageAttachments.js'",a)
raw=raw[:a]+'''vi.mock("../shared/supabaseAdmin.js",()=>({supabaseAdmin:{
 rpc:async(name)=>{h.effects.push(`stage-rpc:${name}`);return name==='account_is_hidden'?{data:false,error:null}:{data:null,error:new Error('unexpected stage write')};},
 storage:{getBucket:async()=>{throw new Error('unexpected bucket read');},from:()=>{throw new Error('unexpected storage access');}}
}}));
'''+raw[b:]
raw=raw.replace('updateThread: async () => ({}),', 'updateThread: async args => { h.mutations.push(args); return {}; },')
raw=raw.replace("'../","'../backend-logic/").replace('"../','"../backend-logic/')
raw+='''
it('reviewer real Main DM inline refusal keeps B5 receipt-aware definite fields',async()=>{
 const r=res();await messaging.sendMessage(req({body:{threadId:2,text:'isolated'},files:[{...png}]}),r);
 expect(r.statusCode).toBe(400);expect(r.body.code).toBe('invalid_media_bytes');expect(r.body.reason).toBe('content_inspection');
 expect(r.body.definite).toBe(true);expect(r.body.operation).toEqual({state:'not_committed'});
 expect(h.inserted).toHaveLength(0);expect(h.dbInserts).toHaveLength(0);expect(h.dispatched).toBe(0);
 process.stdout.write(JSON.stringify({surface:'Main DM inline',status:r.statusCode,body:r.body})+'\\n');
});
it('reviewer real Look Into inline refusal keeps its existing body without receipt fields',async()=>{
 const lookInto=await import('../backend-logic/roraArch/services/lookIntoService.js');const r=res();
 await lookInto.sendLookIntoMessage(req({key:null,body:{verseKey:'aesthetic_club',verseId:9,threadId:'t-1',text:'isolated'},files:[{...png}]}),r);
 expect(r.statusCode).toBe(400);expect(r.body.code).toBe('invalid_media_bytes');expect(r.body.reason).toBe('content_inspection');
 expect(r.body.error).toBe(r.body.message);expect(r.body.definite).toBeUndefined();expect(r.body.operation).toBeUndefined();
 expect(h.dbInserts).toHaveLength(0);expect(h.dispatched).toBe(0);expect(r.headers['Retry-After']).toBeUndefined();
 process.stdout.write(JSON.stringify({surface:'Look Into inline',status:r.statusCode,body:r.body})+'\\n');
});
it('reviewer real group update avatar refusal is typed',async()=>{
 const r=res();await messaging.updateGroup(req({params:{threadId:77},body:{title:'Renamed fixture'},file:{...png}}),r);
 expect(r.statusCode).toBe(400);expect(r.body.code).toBe('invalid_media_bytes');expect(r.body.reason).toBe('content_inspection');
 expect(h.slotAdmissions).toHaveLength(0);expect(r.headers['Retry-After']).toBeUndefined();expect(h.mutations).toEqual([{threadId:'77',title:'Renamed fixture'}]);
 process.stdout.write(JSON.stringify({surface:'group avatar update',status:r.statusCode,body:r.body,metadataWrites:h.mutations})+'\\n');
});
'''
(p/'review-probes/send-review.test.mjs').write_text(raw)
