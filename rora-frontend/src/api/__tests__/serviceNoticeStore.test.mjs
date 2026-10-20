import test from 'node:test';
import assert from 'node:assert/strict';
import { createServiceNoticeStore } from '../serviceNoticeStore.js';
import { classifyServiceError } from '../serviceError.js';
import { servicePresentation } from '../servicePresentation.js';
import { readerErrorMessage } from '../../blocks/features/reader/readerRuntimeModel.js';
const service = classifyServiceError({response:{status:503,data:{code:'database_unavailable'}}});
const deferred = () => { let resolve; const promise = new Promise(r => {resolve=r;}); return {promise,resolve}; };
const failure = (s,path='/read',method='get') => { const t=s.begin({path,method});s.fail(t,service);return t; };

test('server responses outrank offline hints; auth/permission/validation/limit stay distinct',()=>{
  for(const status of [500,502,503,504]) {
    const d=classifyServiceError({response:{status,data:{code:'database_unavailable'}}},{online:false,confirmedOffline:true});
    assert.equal(servicePresentation(d).kind,'service');
  }
  for(const status of [400,401,403,409,422,429,440]) assert.equal(servicePresentation(classifyServiceError({response:{status,data:{code:'database_unavailable'}}})),null);
});
test('native/browser flag alone, DNS and unqualified WK errors stay uncertain',()=>{
  for(const code of ['ERR_NETWORK','NSURLErrorNotConnectedToInternet','ENOTFOUND','ECONNABORTED']) {
    const error={code,message:'Network failure',config:{method:'post'}};
    for(const hints of [{online:false},{nativeOffline:true},{}]) assert.equal(servicePresentation(classifyServiceError(error,hints)).kind,'uncertain');
    assert.equal(servicePresentation(classifyServiceError(error,{confirmedOffline:true})).kind,'offline');
  }
});
test('Reader uses the central service/uncertain copy and preserves permission denials',()=>{
  assert.equal(readerErrorMessage({response:{status:503,data:{code:'database_unavailable'}}}),'Rora is temporarily unavailable');
  assert.equal(readerErrorMessage({code:'ERR_NETWORK'}),'Can’t reach Rora');
  assert.equal(readerErrorMessage({response:{status:403,data:{}}}),'You do not have permission to do that here.');
});
test('cancellation and suspended requests never become outage notices',()=>{
  assert.equal(classifyServiceError({code:'ERR_CANCELED'},{confirmedOffline:true}).notify,false);
  assert.equal(classifyServiceError({code:'ECONNABORTED'},{suspended:true,confirmedOffline:true}).notify,false);
});
test('simultaneous failures form one incident; Close survives subsequent failures',()=>{
  const s=createServiceNoticeStore();failure(s,'/feed');failure(s,'/friends');s.dismiss();failure(s,'/feed');
  assert.equal(s.getSnapshot().failures.length,2);assert.equal(s.getSnapshot().dismissed,true);
  s.succeed(s.begin({path:'/feed'}));
  assert.equal(s.getSnapshot().dismissed,true);
  s.succeed(s.begin({path:'/friends'}));
  assert.equal(s.getSnapshot().dismissed,false);
  failure(s,'/feed');assert.equal(s.getSnapshot().failures.length,1);
  assert.equal(s.getSnapshot().dismissed,false);
});
test('Close does not execute reads or settle pending work; page change permits a fresh incident',()=>{
  const s=createServiceNoticeStore();let reads=0;
  s.registerRead('/feed',()=>{reads++;});
  failure(s,'/feed');failure(s,'/send','post');
  const pending=s.getSnapshot().failures;
  s.dismiss();assert.deepEqual(s.getSnapshot().failures,pending);assert.equal(reads,0);
  s.reset();failure(s,'/feed');
  assert.equal(s.getSnapshot().dismissed,false);assert.equal(s.getSnapshot().failures.length,1);
});
test('unrelated or older success cannot dismiss a failed read',()=>{
  const s=createServiceNoticeStore(),old=s.begin({path:'/feed'});failure(s,'/feed');
  s.succeed(old);s.succeed(s.begin({path:'/presence'}));assert.equal(s.getSnapshot().failures.length,1);
  s.succeed(s.begin({path:'/feed'}));assert.equal(s.getSnapshot().failures.length,0);
});
test('late failure after a newer matching success is ignored',()=>{
  const s=createServiceNoticeStore(),old=s.begin({path:'/feed'});s.succeed(s.begin({path:'/feed'}));s.fail(old,service);
  assert.equal(s.getSnapshot().failures.length,0);
});
test('query-specific unknown reads do not clear each other',()=>{
  const s=createServiceNoticeStore(),a=s.begin({path:'/search',query:'a'});s.fail(a,service);
  s.succeed(s.begin({path:'/search',query:'b'}));assert.equal(s.getSnapshot().failures.length,1);
});
test('retry uses current read owner and clears only its own successful completion',async()=>{
  const s=createServiceNoticeStore();let reads=0,checks=0;
  s.registerRead('/feed',async()=>{reads++;s.succeed(s.begin({path:'/feed'}));});
  failure(s,'/feed');await s.retry(async()=>{checks++;});
  assert.equal(reads,1);assert.equal(checks,0);assert.equal(s.getSnapshot().failures.length,0);
});
test('action failures can invoke only connection check; no captured mutation replay',async()=>{
  const s=createServiceNoticeStore();let forbidden=0,checks=0;
  s.registerRead('/comment',()=>{forbidden++;});
  for(const method of ['post','put','patch','delete'])failure(s,'/comment',method);
  await s.retry(async()=>{checks++;});assert.equal(forbidden,0);assert.equal(checks,1);assert.equal(s.getSnapshot().failures.length,0);
});
test('failed connection check preserves incident and Close; no automatic retry loop',async()=>{
  const s=createServiceNoticeStore();failure(s,'/send','post');s.dismiss();let checks=0;
  await s.retry(async()=>{checks++;throw Error('unreachable');});
  assert.equal(checks,1);assert.equal(s.getSnapshot().failures.length,1);assert.equal(s.getSnapshot().dismissed,true);assert.equal(s.getSnapshot().busy,false);
});
test('connection check cannot clear a newer action failure',async()=>{
  const s=createServiceNoticeStore(),d=deferred();failure(s,'/send','post');
  const task=s.retry(()=>d.promise);await Promise.resolve();failure(s,'/send','post');d.resolve();await task;
  assert.equal(s.getSnapshot().failures.length,1);
});
test('failed safe check updates current evidence without reviving dismissed or newer failures',async()=>{
  const s=createServiceNoticeStore(),t=s.begin({path:'/send',method:'post'});
  s.fail(t,classifyServiceError({code:'ERR_NETWORK'}));s.dismiss();
  await s.retry(async()=>{throw {roraServiceError:service};});
  assert.equal(servicePresentation(s.getSnapshot().failures[0].details).kind,'service');
  assert.equal(s.getSnapshot().dismissed,true);
  const d=deferred(),task=s.retry(()=>d.promise.then(()=>{throw {roraServiceError:service};}));
  await Promise.resolve();const next=s.begin({path:'/send',method:'post'});
  s.fail(next,classifyServiceError({code:'ERR_NETWORK'}));d.resolve();await task;
  assert.equal(servicePresentation(s.getSnapshot().failures[0].details).kind,'uncertain');
});
test('retry coalesces repeated taps and concurrent events',async()=>{
  const s=createServiceNoticeStore(),d=deferred();let checks=0;failure(s,'/send','post');
  const a=s.retry(()=>{checks++;return d.promise;}),b=s.retry(()=>{checks++;});
  assert.equal(a,b);d.resolve();await a;assert.equal(checks,1);
});
test('unmounted and replaced owners cannot be retried or publish late results',async()=>{
  const s=createServiceNoticeStore();let calls=0;
  const off=s.registerRead('/feed',()=>{calls++;});const t=failure(s,'/feed');off();
  s.registerRead('/feed',()=>{calls++;});s.fail(t,service);await s.retry(()=>{calls++;});
  assert.equal(calls,0);assert.equal(s.getSnapshot().failures.length,0);
});
test('session reset retires outstanding checks and old failures',async()=>{
  const s=createServiceNoticeStore(),d=deferred();const old=failure(s,'/send','post');
  const task=s.retry(()=>d.promise);await Promise.resolve();s.reset();failure(s,'/feed');
  s.fail(old,service);d.resolve();await task;assert.equal(s.getSnapshot().failures.length,1);assert.equal(s.getSnapshot().failures[0].ticket.path,'/feed');
});
test('successful health check never certifies a still-failing owned authority',async()=>{
  const s=createServiceNoticeStore();s.registerRead('/legal',async()=>{failure(s,'/legal');});
  failure(s,'/legal');failure(s,'/send','post');await s.retry(async()=>{});
  assert.equal(s.getSnapshot().failures.length,1);assert.equal(s.getSnapshot().failures[0].ticket.path,'/legal');
});
test('same-ID receipt retires only its action notice and late failure, never another operation',()=>{
  const s=createServiceNoticeStore();
  const a=s.begin({path:'/send',method:'post',operationKey:'a'}),b=s.begin({path:'/send',method:'post',operationKey:'b'});
  s.fail(a,service);s.fail(b,service);
  s.receipt(s.begin({path:'/rora/main/actions/main_message/a'}),'a');s.fail(a,service);
  assert.equal(s.getSnapshot().failures.length,1);assert.equal(s.getSnapshot().failures[0].ticket.operationKey,'b');
});
