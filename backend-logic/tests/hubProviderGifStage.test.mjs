import {test,afterEach} from 'vitest';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import {createChannelHubAttachmentService} from '../verseArch/channelHub/attachments/attachmentService.js';
import {channelHubProviderGifStageRequestSchema as schema} from '../verseArch/channelHub/attachments/attachmentSchemas.js';
import {makeAttachmentModel} from '../verseArch/channelHub/attachments/attachmentModel.js';
import {createAttachmentStageHandler} from '../verseArch/channelHub/attachments/attachmentHandler.js';
import {fetchVerifiedProviderGif} from '../shared/externalMediaImport.js';
import {__setKnownContentStageForTests} from '../mediaArch/knownContent/admissionStage.js';
import {mediaError} from '../shared/mediaErrors.js';
import {PrivateAttachmentStorageError} from '../verseArch/channelHub/attachments/privateAttachmentStorage.js';
const bytes=await sharp({create:{width:3,height:3,channels:3,background:'#4477aa'}}).gif().toBuffer();
const hash=b=>createHash('sha256').update(b).digest('hex');
const gif={type:'gif',provider:'giphy',providerId:'fixture1',url:'https://media.giphy.com/media/fixture1/giphy.gif',previewUrl:null,width:null,height:null};
const action='11111111-1111-4111-8111-111111111111',stageId='22222222-2222-4222-8222-222222222222';
const request=()=>({version:1,actionKey:action,roomId:7,channelId:9,ordinal:0,gif:{...gif}});
const ordinary=()=>{const{gif,...rest}=request();return rest;};
afterEach(()=>__setKnownContentStageForTests(null));
function fixture(opts={}) {
 const calls=[];let stage,stored;
 const mark=name=>calls.push(name);
 __setKnownContentStageForTests({admit:async p=>{mark('L1');assert.deepEqual(p.bytes,bytes);if(opts.l1Error)throw opts.l1Error;return opts.known??{scanned:true,providers:['arachnid_shield']};}});
 const model={
  async readProviderStage(p){mark('read');if(opts.readError)throw opts.readError;if(stage?.proof?.requestHash && p.requestHash!==stage.proof.requestHash)throw{code:'R4B01'};return stage&&['verified','committed'].includes(stage.status)?{...stage,replayed:true,...(opts.badReceipt?{stageId:'broken'}:{})}:null;},
  async allocateStage(p){mark('ordinaryAllocate');stage={...p,stageId,status:'initiated',expiresAt:new Date(Date.now()+86400000).toISOString(),replayed:false};return stage;},
  async allocateProviderStage(p){mark('providerAllocate');if(opts.allocateError)throw opts.allocateError;if(stage){assert.deepEqual(p.proof,stage.proof);return{...stage,replayed:true};}stage={...p,stageId,status:'initiated',expiresAt:new Date(Date.now()+86400000).toISOString(),replayed:false};return stage;},
  async markUploaded(){mark('uploaded');stage.status='uploaded';return stage;},
  async markVerified(){mark('verified');stage.status='verified';if(opts.verifyLost){opts.verifyLost=false;throw Error('lost verification response');}return stage;},
  async recordFailure(p){mark(p.terminal?'terminal':'retry');if(p.terminal)stage.status='failed';return stage;},
 };
 const storage={async upload(p){mark('upload');stored??=Buffer.from(p.bytes);if(opts.uploadLost)throw Error('lost upload response');},async download(){mark('download');if(opts.downloadError)throw opts.downloadError;return opts.wrongBytes??stored;},async remove(){mark('remove');}};
 const service=createChannelHubAttachmentService({model,storage,
  resolveAuthority:async()=>{mark('authority');if(opts.denied)throw{code:'R4A02'};return{senderSubaccount:{id:88},channel:{recipe_instance_id:'instance'}};},
  getActiveRecipeInstance:async()=>{mark('recipe');return{id:opts.recipeMismatch?'other':'instance',status:'active',recipe_key:'channel_hub'};},
  fetchGif:async descriptor=>{mark('fetch');if(opts.unbranded)return{buffer:bytes,mimetype:'image/gif',originalname:'giphy.gif',provider:'giphy',providerId:'fixture1',verifiedProvider:true};return fetchVerifiedProviderGif(descriptor,{resolveGif:async()=>({id:'fixture1',url:gif.url}),fetchAsset:async()=>({status:200,arrayBuffer:async()=>bytes})});},
  enqueuePrescreen:async()=>mark('L2'),scanParts:async()=>mark('parts'),
 });
 const run=(body=request())=>service.stageProviderGif({actorUserId:5,pathVerseId:41,request:body});
 return{service,model,run,calls,stage:()=>stage,stored:()=>stored};
}
process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET='rora-channel-private';
test('JSON schema accepts actual client envelope, nullable dimensions, id alias; rejects caller proof/URLs and alias conflicts',()=>{
 assert.deepEqual(schema.parse(request()),request());const alias=request();alias.gif.id='fixture1';delete alias.gif.providerId;assert.deepEqual(schema.parse(alias),request());
 for(const p of [{...request(),providerGifL1:true},{...request(),gif:{...gif,verifiedProvider:true}},{...request(),gif:{...gif,id:'other'}},{...request(),gif:{...gif,provider:'tenor'}},{...request(),gif:{...gif,url:'not a URL'}}])assert.equal(schema.safeParse(p).success,false);
});
test('fresh provider staging authorizes/read-first, L1 original before storage, immutable bytes-bound proof and no L2',async()=>{
 const f=fixture(),r=await f.run();assert.equal(r.status,'verified');assert.equal(r.stageId,stageId);
 assert.deepEqual(f.calls,['authority','recipe','read','fetch','authority','recipe','L1','providerAllocate','upload','download','uploaded','verified']);
 assert.deepEqual(f.stage().proof,{v:1,requestHash:hash(JSON.stringify(gif)),provider:'giphy',providerId:'fixture1',sourceSha256:hash(bytes),sha256:hash(f.stored()),mimeType:f.stage().mimeType,sizeBytes:f.stored().length,matchers:'v1:arachnid_shield'});
 assert.equal(JSON.stringify(r).includes('provider'),false);assert.equal(JSON.stringify(r).includes('storage'),false);assert.equal(JSON.stringify(r).includes(hash(bytes)),false);
});
test('verified and committed lost-response retries return existing safe receipt without fetch/L1/storage',async()=>{
 const f=fixture();await f.run();for(const state of ['verified','committed']){f.stage().status=state;f.calls.length=0;const r=await f.run();assert.equal(r.replayed,true);assert.equal(r.stageId,stageId);assert.deepEqual(f.calls,['authority','recipe','read']);}
});
test('legacy ID alias and reordered JSON normalize to the same descriptor receipt; actual edits conflict',async()=>{
 const f=fixture();await f.run();f.calls.length=0;const alias=request();delete alias.gif.providerId;alias.gif.id='fixture1';
 assert.equal((await f.run(alias)).replayed,true);assert.deepEqual(f.calls,['authority','recipe','read']);
 await assert.rejects(f.run({...request(),gif:{...gif,width:10}}),e=>e.code==='CHANNEL_HUB_ATTACHMENT_ACTION_CONFLICT');
 assert.equal(f.calls.includes('fetch'),false);
});
test('unknown read, conflict, denied authority and recipe mismatch never reach provider or storage',async()=>{
 for(const opts of [{readError:Error('unknown')},{readError:{code:'R4B01'}},{readError:{code:'R4B04'}},{denied:true},{recipeMismatch:true}]){const f=fixture(opts);await assert.rejects(f.run());assert.equal(f.calls.includes('fetch'),false);assert.equal(f.calls.includes('upload'),false);}
});
test('invalid request fails before read; malformed completed receipt remains unknown/retryable with no fetch',async()=>{
 const opts={},f=fixture(opts);await assert.rejects(f.run({...request(),extra:true}),e=>e.httpStatus===400);assert.deepEqual(f.calls,[]);
 await f.run();opts.badReceipt=true;f.calls.length=0;
 await assert.rejects(f.run(),e=>e.httpStatus===503 && e.retryable);assert.deepEqual(f.calls,['authority','recipe','read']);
});
test('arbitrary hosts, wrong provider ID and unbranded file cannot get provider allocation',async()=>{
 const arbitrary=fixture();await assert.rejects(arbitrary.run({...request(),gif:{...gif,url:'https://example.invalid/file.gif'}}),e=>e.code==='external_media_unverified');assert.equal(arbitrary.calls.includes('fetch'),false);
 for(const opts of [{unbranded:true},{}]){const f=fixture(opts);await assert.rejects(f.run({...request(),gif:{...gif,providerId:opts.unbranded?'fixture1':'different'}}),e=>e.code==='external_media_unverified');assert.equal(f.calls.includes('providerAllocate'),false);}
});
test('L1 blocked/refused/unavailable and incomplete matcher proof fail before allocation/storage',async()=>{
 for(const opts of [{l1Error:{knownContent:'blocked'}},{l1Error:{knownContent:'refused',code:'invalid_media_bytes',status:400}},{l1Error:Error('offline')},{known:{scanned:false,providers:[]}},{known:{scanned:true,providers:[]}}]){const f=fixture(opts);await assert.rejects(f.run());assert.equal(f.calls.includes('upload'),false);assert.equal(f.calls.includes('providerAllocate'),false);}
});
test('ordinary caller file and forged flags retain existing L2 path and no provider proof',async()=>{
 const f=fixture();await f.service.stage({actorUserId:5,pathVerseId:41,request:ordinary(),file:{buffer:bytes,mimetype:'image/gif',originalname:'giphy.gif',provider:'giphy',providerId:'fixture1',verifiedProvider:true}});assert.equal(f.calls.includes('ordinaryAllocate'),true);assert.equal(f.calls.includes('L2'),true);assert.equal(f.stage().proof,undefined);
});
test('allocation outage stores nothing; ambiguous upload is verified at one key',async()=>{
 const fail=fixture({allocateError:Error('offline')});await assert.rejects(fail.run());assert.equal(fail.calls.includes('upload'),false);
 const f=fixture({uploadLost:true});await f.run();const key=f.stage().objectKey;await f.run();assert.equal(f.calls.filter(x=>x==='upload').length,1);assert.equal(f.stage().objectKey,key);
});
test('lost verification response is recovered by receipt read without refetch or reupload',async()=>{
 const f=fixture({verifyLost:true});await assert.rejects(f.run());f.calls.length=0;assert.equal((await f.run()).stageId,stageId);assert.deepEqual(f.calls,['authority','recipe','read']);
});
test('storage read outage preserves identity; byte mismatch records terminal cleanup',async()=>{
 const opts={downloadError:new PrivateAttachmentStorageError('PRIVATE_STORAGE_DOWNLOAD_FAILED')},f=fixture(opts);await assert.rejects(f.run(),e=>e.retryable===true);const key=f.stage().objectKey;delete opts.downloadError;await f.run();assert.equal(f.stage().objectKey,key);assert.equal(f.calls.includes('remove'),false);
 const bad=fixture({wrongBytes:Buffer.from('%PDF-1.7')});await assert.rejects(bad.run());assert.equal(bad.calls.includes('terminal'),true);assert.equal(bad.calls.includes('remove'),true);assert.equal(bad.calls.includes('verified'),false);
});
test('handler dispatches JSON provider service and preserves existing error/receipt envelope',async()=>{
 let got;const service={stageProviderGif:async p=>{got=p;return{replayed:true};},stage:()=>assert.fail('ordinary handler called')};
 const response={status(n){this.code=n;return this;},json(p){this.body=p;return this;}};
 const handler=createAttachmentStageHandler({service,providerGif:true});await handler({user:{id:5},params:{id:'41'},body:request()},response);assert.equal(response.code,200);assert.equal(got.actorUserId,5);assert.deepEqual(got.request,request());
 await handler({params:{id:41},body:request()},response);assert.equal(response.code,401);
 const refusal=createAttachmentStageHandler({service:{stageProviderGif:async()=>{throw mediaError('external_media_unverified');}},providerGif:true}); // service maps typed error; handler's unknown edge stays fail-closed
 await refusal({user:{id:5}},response);assert.equal(response.code,503);
});
test('model maps JSONB stage and exact RPC arguments; missing response does not fabricate receipt',async()=>{
 const calls=[];const model=makeAttachmentModel({rpc:async(name,args)=>{calls.push({name,args});return{data:{id:stageId,status:'verified',actor_user_id:5,verse_id:41,room_id:7,channel_id:9,ordinal:0,action_id:action,replayed:true}};}});
 const p={stageId,actorUserId:5,verseId:41,roomId:7,channelId:9,senderSubaccountId:88,actionKey:action,ordinal:0,requestHash:'c'.repeat(64),proof:{...gif}};
 const r=await model.readProviderStage(p);assert.equal(r.stageId,stageId);assert.equal(r.status,'verified');assert.deepEqual(calls[0],{name:'read_hub_provider_gif_stage_v1',args:{p_actor_user_id:5,p_verse_id:41,p_room_id:7,p_channel_id:9,p_sender_subaccount_id:88,p_action_id:action,p_ordinal:0,p_request_hash:'c'.repeat(64)}});
 await model.allocateProviderStage(p);assert.deepEqual(calls[1].args.p_proof,p.proof);assert.equal(calls[1].name,'allocate_hub_provider_gif_stage_v1');
 const empty=makeAttachmentModel({rpc:async()=>({data:null})});assert.equal(await empty.readProviderStage(p),null);
});
test('JSON route is registered with existing auth, rate, validation and runtime authority middleware',async()=>{
 const routes=readFileSync(new URL('../verseArch/channelHub/attachments/attachmentRoutes.js',import.meta.url),'utf8');
 assert.match(routes,/CHANNEL_HUB_PROVIDER_GIF_STAGE_ROUTE,\s*requireAuth,\s*attachmentRateLimit\(\{ prefix: "vchat-attachment-stage", limit: 20 \}\),\s*validate\(channelHubProviderGifStageRequestSchema\),\s*attachVerseRuntimeContext,\s*stageChannelHubProviderGif/);
});
