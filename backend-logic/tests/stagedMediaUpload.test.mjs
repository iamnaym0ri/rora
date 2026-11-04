// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
import sharp from 'sharp';
const validPng=await sharp({create:{width:2,height:2,channels:3,background:'red'}}).png().toBuffer();
const otherPng=await sharp({create:{width:2,height:2,channels:3,background:'blue'}}).png().toBuffer();
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'synthetic-no-network';
const { stageMediaUpload, cleanupStagedMediaUploads } = await import('../shared/stagedMediaUpload.js');
const file = { buffer: validPng, originalname: 'proof.png', mimetype: 'image/png', roraUploadAttempt: 'retry-12345:image:1' };
function fixture() {
  let stage, stored, uploads = 0, registrations = 0;
  const state = { failReserve: false, failFinish: false, lostResponse: false };
  const client = {
    storage: { getBucket: async()=>({data:{public:false}}), from:()=>({
      upload: async(key,bytes)=>{ uploads++; if (stored) return {error:new Error('already exists')};stored=Buffer.from(bytes);return state.lostResponse?{error:new Error('lost response')}:{error:null}; },
      download:async()=>({data:new Blob([stored])}),
    }) },
    rpc: async(name,args)=>{
      if(name==='reserve_media_upload_v1'){
        if(state.failReserve)return {error:new Error('injected registration failure')};
        if(!stage){registrations++;stage={id:'stage',object_id:'object',object_key:args.p_key,status:'reserved'};}
        return {data:{...stage}};
      }
      if(name==='finish_media_upload_v1') {if(state.failFinish)return {error:new Error('injected completion failure')};stage.status='stored';return {error:null};}
      throw new Error('unexpected RPC');
    },
  };
  return {client,state,counts:()=>({uploads,registrations}),bytes:()=>stored};
}
const args = {file,bucket:'rora-media',folder:'shell/posts/7',ownerId:7};
test('registration failure cannot report success or upload untracked bytes',async()=>{
  const {client,state,counts}=fixture();state.failReserve=true;
  // Typed (media safety §4.1): a registry failure is transient and retryable.
  await assert.rejects(stageMediaUpload(args,client),e=>e.code==='media_upload_transient'&&e.status===503);
  assert.deepEqual(counts(),{uploads:0,registrations:0});
  state.failReserve=false;await stageMediaUpload(args,client);assert.deepEqual(counts(),{uploads:1,registrations:1});
});
test('lost storage response verifies exact bytes; failed completion retries one object',async()=>{
  const {client,state,counts}=fixture();state.lostResponse=true;state.failFinish=true;
  await assert.rejects(stageMediaUpload(args,client),e=>e.code==='media_upload_transient'&&e.status===503);
  state.failFinish=false;
  const result=await stageMediaUpload(args,client);assert.equal(result.mediaId,'object');assert.equal(counts().registrations,1);
  const before=counts().uploads;await stageMediaUpload(args,client);assert.equal(counts().uploads,before);
});
test('conflicting preexisting bytes are never overwritten or published',async()=>{
  const {client}=fixture();await stageMediaUpload(args,client);
  client.rpc=async()=>({data:{id:'stage',status:'reserved',object_key:'same'}});
  // The key already holds other bytes: a permanent conflict (409), not a retry.
  await assert.rejects(stageMediaUpload({...args,file:{...file,buffer:otherPng}},client),e=>e.code==='media_upload_key_conflict'&&e.status===409);
});
test('cleanup stays retryable when removal fails',async()=>{
  const calls=[];const db={rpc:async(name)=>{calls.push(name);return {data:[{id:'stage',bucket:'rora-media',object_key:'pending'}]};}};
  const result=await cleanupStagedMediaUploads({db,remove:async()=>{throw new Error('offline');}});
  assert.equal(result.completed,0);assert.deepEqual(calls,['prune_provider_gif_clearances_v1','claim_expired_media_uploads_v1']);
});
test('provider metadata cleanup failure cannot stop existing stage cleanup',async()=>{
  let claimed=false;
  const db={rpc:async name=>{if(name==='prune_provider_gif_clearances_v1')throw Error('missing schema');claimed=true;return {data:[]};}};
  assert.deepEqual(await cleanupStagedMediaUploads({db}),{claimed:0,completed:0});assert.equal(claimed,true);
});
