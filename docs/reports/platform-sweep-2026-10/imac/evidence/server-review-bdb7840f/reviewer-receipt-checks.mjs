// Independent API boundary checks: real candidate code, memory-only DB doubles.
// Run with loopback fixture environment and the exact archive's backend path as argv[2].
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { composerStageStatus, composerStageBinding } = await import(pathToFileURL(path.join(path.resolve(process.argv[2]), 'shared/composerStagedMedia.js')));
const sha = value => createHash('sha256').update(value).digest('hex');
const source = {name:'square.png',type:'image/png',size:20,sha256:sha('benign fixture bytes')};
let checks=0;
async function check(label, run) { await run(); checks++; process.stdout.write(`PASS ${label}\n`); }
function fixture(kind='verse_post', options={}) {
  const args={kind,userId:28,scope:{verseType:'aesthetics'},operationId:'12345678-1234-4234-8234-123456789abc',slot:0,source};
  const target=composerStageBinding(args);
  const row={id:'12345678-1234-4234-8234-123456789abd',request_key:target.key,object_id:'12345678-1234-4234-8234-123456789abe',bucket:'rora-media',object_key:`${target.folder}/square.png`,owner_user_id:28,authority:'owned',intended_audience:'owner',intended_use:`${kind}-media-v1:${sha(JSON.stringify([source.name,source.type,source.size,source.sha256]))}:image`,sha256:sha('stored bytes'),size_bytes:20,mime_type:'image/png',status:options.status||'stored',expires_at:new Date(Date.now()+600000).toISOString()};
  if(options.expired) row.expires_at='2020-01-01T00:00:00Z';
  if(options.badSource) row.intended_use='wrong-source';
  const calls=[];
  const hit={request_key:target.key,parent_table:options.parentTable||'rora_posts',parent_id:options.parentId||'123'};
  const db={
    rpc:async(name,args)=>{calls.push({name,args});return {data:options.noHit?[]:[hit],error:options.rpcError?{code:options.rpcError}:null};},
    from(table) {
      const chain={select(){return this;},eq(){return this;},async in(){return {data:[row],error:options.stageError?{code:'XX000'}:null};},async maybeSingle(){
        if(table==='rora_posts') return {data:{id:'123',user_id:options.otherOwner?30:28},error:options.postError?{code:'XX000'}:null};
        assert.equal(table,'moderation_subject_state');
        return {data:{visibility_state:'quarantined'},error:options.moderationError?{code:'XX000'}:null};
      }};return chain;
    }
  };
  return {calls,run:()=>composerStageStatus(args,{db})};
}
for(const kind of ['main_post','verse_post']) await check(`${kind}: exact author receipt, held state stays posted; RPC receives authenticated owner and one key`,async()=>{
  const f=fixture(kind);const out=await f.run();assert.deepEqual(out.consumer,{state:'post',post:{id:'123',state:'posted'}});
  assert.equal(f.calls[0].args.p_owner,28);assert.equal(f.calls[0].args.p_request_keys.length,1);
});
for(const [label,options] of [['stage',{stageError:true}],['consumer',{rpcError:'XX000'}],['post',{postError:true}],['moderation',{moderationError:true}]]) await check(`${label} read failure never says none`,async()=>{
  await assert.rejects(fixture('verse_post',options).run(),{code:'media_upload_transient'});
});
await check('another author parent is terminal unavailable with no canonical id disclosed',async()=>{
  assert.deepEqual((await fixture('verse_post',{otherOwner:true}).run()).consumer,{state:'post',post:{state:'unavailable'}});
});
for(const options of [{parentTable:'verse_chat_messages'},{parentId:'local:123'}]) await check(`unusable parent ${JSON.stringify(options)} is unknown, never none`,async()=>{
  assert.deepEqual((await fixture('verse_post',options).run()).consumer,{state:'unknown'});
});
await check('source identity conflict is refused before consumer access, even after expiry',async()=>{
  const f=fixture('verse_post',{expired:true,badSource:true});await assert.rejects(f.run(),{code:'media_upload_key_conflict'});assert.equal(f.calls.length,0);
});
await check('room status is unchanged and never calls the post receipt RPC',async()=>{
  const f=fixture('verse_room');assert.equal((await f.run()).consumer,undefined);assert.equal(f.calls.length,0);
});
await check('reserved stages never call the post receipt RPC',async()=>{
  const f=fixture('verse_post',{status:'reserved'});assert.equal((await f.run()).consumer,undefined);assert.equal(f.calls.length,0);
});
for(const rpcError of ['PGRST202','42883']) await check(`absent function ${rpcError} retains published reconciliation requirement`,async()=>{
  assert.deepEqual(await fixture('verse_post',{status:'published',rpcError}).run(),{state:'published',reconciliationRequired:true});
});
await check('expired consumed stage with a failed receipt read stays transient, not an expired/no-commit assertion',async()=>{
  await assert.rejects(fixture('verse_post',{expired:true,rpcError:'XX000'}).run(),{code:'media_upload_transient'});
});
process.stdout.write(JSON.stringify({pass:true,checks})+'\n');
