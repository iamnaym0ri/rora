import { unusableFileError } from '../../src/platform/mediaRefusal.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceFunction, stateStore, operationHarness} from './cpSourceHarness.mjs';
import {recoverResourceAddition} from '../../src/commands/resourceRecovery.js';
import {commandOutcome} from '../../src/commands/commandOutcome.js';
const fx=n=>JSON.parse(readFileSync(new URL(`../../../shared/contracts/verseCommandPanel/v1/fixtures/${n}.json`,import.meta.url)));
const err=f=>Object.assign(new Error('fixture'),{response:{status:f.status,data:f.body}});
const id='4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01';
const file=new File(['fixture'],'mood.png',{type:'image/png'});
const pending={operationId:id,keyed:true,action:'create',body:{resource_type:'image',title:'Moodboard'}};
const noop=()=>{};
const finish=r=>commandOutcome({response:{status:r.pending?202:200,data:r}});
for(const code of ['MEDIA_ADMISSION_UNAVAILABLE','MEDIA_ADMISSION_STATE_UNAVAILABLE','NEW_UNKNOWN_CODE']) test(`first ${code}: journal/File retained, no new-key upload`,async()=>{
  const operation=operationHarness(),f=fx('resources.create.admission-unavailable');f.body.code=code;
  const heldFile={current:null},store=stateStore();let sends=0;
  const write=sourceFunction('blocks/features/commandPanelResourcesSection.jsx','write',{operation,selectedId:null,commandOutcome});
  const create=sourceFunction('blocks/features/commandPanelResourcesSection.jsx','onCreate',{unusableFileError,operation,canCreate:true,busy:false,validateForm:()=>'',form:{title:'Moodboard',file,resourceType:'image'},mode:'file',setBusy:noop,setFormError:store.set('message'),setOperationNotice:noop,write,heldFile,verseId:71,commandOutcome,finishAddition:noop,
    verseResourcesClient:{uploadResource:async()=>{sends++;throw err(f)}}});
  await create({preventDefault:noop}); assert.ok(operation.current());assert.equal(heldFile.current.file,file);
  await create({preventDefault:noop});assert.equal(sends,1);
  if(code!=='NEW_UNKNOWN_CODE') assert.match(store.state.message,/confirm this upload/); else assert.match(store.state.message,/confirm/);
});
for(const retry of [false,true]) test(`not queued ${retry?'explicit retry':'read only'} preserves key/payload/File`,async()=>{
 let calls=[];const args={verseId:61,pending,heldFile:{operationId:id,file},retry,api:{getResourceOperation:async()=>{calls.push('get');return fx('resources.operation.not-queued').body},uploadResource:async(v,b,key)=>{calls.push({v,b,key});return fx('resources.create.replayed-requeued').body}}};
 const r=await recoverResourceAddition(args);assert.equal(r.state,retry?'settled':'retry');
 if(retry){assert.equal(calls[1].key,id);assert.equal(calls[1].b.file,file);assert.deepEqual(calls[1].b,{...pending.body,file});assert.match(finish(r.result).message,/^Uploaded\.$/)}else{assert.deepEqual(calls,['get']);assert.doesNotMatch(r.message,/Awaiting review/)}
});
test('not queued without bytes never resends, offers the existing stored resource',async()=>{
 const r=await recoverResourceAddition({verseId:61,pending,retry:true,api:{getResourceOperation:async()=>fx('resources.operation.not-queued').body}});
 assert.equal(r.state,'stored_no_file');assert.ok(r.resourceId);assert.match(r.message,/remove/);
});
for(const state of ['queued','decided','withdrawn','future'])test(`held admission ${state} is never plain saved`,async()=>{
 const f=fx('resources.operation.not-queued');f.body.operation.admission.state=state;f.body.operation.outcome={state:'completed'};
 const run=()=>recoverResourceAddition({verseId:61,pending,retry:true,api:{getResourceOperation:async()=>f.body}});
 if(state==='future')return assert.rejects(run);
 const r=await run(),shown=finish(r.result);assert.equal(r.state,'settled');
 assert.match(shown.message,({queued:/^Uploaded\.$/,decided:/not accepted/,withdrawn:/withdrawn/})[state]);
});
for(const unknown of [false,true])test(`settlement placement ${unknown?'unknown':'not attached'} passes full projection`,async()=>{
 const f=fx('resources.operation.committed-partial');if(unknown){f.body.operation.links=null;f.body.operation.outcome.notApplied=[];f.body.operation.outcome.unknown=['requested_placement_attached'];}
 f.body.operation.changedScopes=[{scopeType:'verse',scopeId:null}];
 const r=await recoverResourceAddition({verseId:61,pending:{...pending,body:{resource_type:'text'}},api:{getResourceOperation:async()=>f.body}});
 assert.deepEqual(r.result.outcome,f.body.operation.outcome);assert.equal(r.result.links,f.body.operation.links);assert.deepEqual(r.result.changedScopes,f.body.operation.changedScopes);
 assert.match(finish(r.result).message,unknown?/couldn’t confirm the placement/:/Placement not attached/);assert.equal(finish(r.result).outcomeState,'partial');
});
for(const code of ['MEDIA_ADMISSION_UNAVAILABLE','MEDIA_ADMISSION_STATE_UNAVAILABLE'])test(`retry ${code} remains recoverable`,async()=>{
 const f=fx('resources.create.admission-unavailable');f.body.code=code;
 await assert.rejects(()=>recoverResourceAddition({verseId:61,pending,heldFile:{operationId:id,file},retry:true,api:{getResourceOperation:async()=>fx('resources.operation.not-queued').body,uploadResource:async()=>{throw err(f)}}}),e=>{assert.equal(commandOutcome({error:e}).outcomeState,'uncertain');return true});
});
for(const status of [403,404])test(`read ${status} never resends`,async()=>{
 let sends=0;const r=await recoverResourceAddition({verseId:61,pending,retry:true,api:{getResourceOperation:async()=>{throw err({status,body:{code:'FORBIDDEN'}})},uploadResource:async()=>sends++}});
 assert.equal(r.state,status===403?'refused_permission':'inaccessible');assert.equal(sends,0);
});
for(const durable of [true,false])test(`403 actual page: draft ${durable?'durable before settlement':'failure retains journal'}`,async()=>{
 const operation=operationHarness();await operation.begin({...pending,body:{resource_type:'text',body:'Retain me'}});
 const store=stateStore(),order=[];
 const settle=operation.settle;operation.settle=async()=>{order.push('settle');return settle()};
 const check=sourceFunction('blocks/features/commandPanelResourcesSection.jsx','checkPending',{operation,busy:false,setBusy:noop,setRetryState:noop,verseId:61,heldFile:{current:null},recoverResourceAddition,commandOutcome,
 verseResourcesClient:{getResourceOperation:async()=>{throw err(fx('resources.operation.refused-permission'))}},
 draftRecovery:{persist:async body=>{order.push('persist');assert.equal(body.body,'Retain me');return durable}},setFormError:store.set('message'),setOperationNotice:store.set('notice'),setMode:noop,loadResources:async()=>order.push('refresh')});
 await check(true);assert.equal(!!operation.current(),!durable);
 if(durable){assert.deepEqual(order,['persist','settle','refresh']);assert.equal(store.state.notice.outcomeState,'refused_permission')}else assert.deepEqual(order,['persist']);
});

for(const durable of [true,false])test(`stored upload without File: draft ${durable?'durable before item opens':'failure retains operation'}`,async()=>{
 const operation=operationHarness();await operation.begin({...pending,resourceId:301});
 const store=stateStore(),order=[];const settle=operation.settle;
 operation.settle=async()=>{order.push('settle');return settle()};
 const open=sourceFunction('blocks/features/commandPanelResourcesSection.jsx','openStoredUpload',{operation,busy:false,
  draftRecovery:{persist:async body=>{order.push('persist');assert.deepEqual(body,pending.body);return durable}},
  setFormError:store.set('error'),setMode:noop,setForm:noop,newForm:()=>({}),setSelectedId:id=>order.push(`open:${id}`),setOperationNotice:store.set('notice'),setRetryState:noop});
 await open();assert.equal(!!operation.current(),!durable);
 if(durable){assert.deepEqual(order,['persist','settle','open:301']);assert.match(store.state.notice.message,/text is kept as a draft/)}else{assert.deepEqual(order,['persist']);assert.match(store.state.error,/could not be saved as a draft/)}
});

