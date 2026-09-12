import test from 'node:test';
import assert from 'node:assert/strict';
import { OAuthStateStore } from '../roraArch/contracts/oauthStateStore.js';
const store=new OAuthStateStore('discord');
const req=()=>({session:{user:{id:1},oauthIntent:{intent:'connect'},save:cb=>cb()}});
const start=r=>new Promise((resolve,reject)=>store.store(r,(e,state)=>e?reject(e):resolve(state)));
const verify=(r,s)=>new Promise((resolve,reject)=>store.verify(r,s,(e,ok)=>e?reject(e):resolve(ok)));
test('fresh state is unpredictable, consumed and persisted before callback; replay fails',async()=>{
  const r=req(),state=await start(r);assert.match(state,/^[a-f0-9]{64}$/);
  assert.notEqual(await start(req()),state);assert.equal(await verify(r,state),true);assert.equal(await verify(r,state),false);
});
test('wrong, missing, expired or different-account state fails',async()=>{
  for(const variant of ['wrong','missing','expired','account']) {
    const r=req(),state=await start(r);
    if(variant==='expired')r.session[store.key].expiresAt=Date.now()-1;
    if(variant==='account')r.session.user.id=2;
    assert.equal(await verify(r,variant==='wrong'?'wrong':variant==='missing'?undefined:state),false,variant);
  }
});
test('session persistence failure prevents successful authorization',async()=>{
  const r=req();r.session.save=cb=>cb(new Error('fixture_store_failure'));
  await assert.rejects(start(r),/fixture_store_failure/);
  const r2=req(),state=await start(r2);r2.session.save=r.session.save;
  await assert.rejects(verify(r2,state),/fixture_store_failure/);
});
