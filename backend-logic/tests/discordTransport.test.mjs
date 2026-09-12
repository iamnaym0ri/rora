// Actual installed Passport strategy; only Discord's HTTPS transport is captured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Strategy } from 'passport-discord-auth';
import { OAuthStateStore } from '../roraArch/contracts/oauthStateStore.js';
const session=()=>({user:{id:42},oauthIntent:{intent:'connect'},save:cb=>cb()});
const run=(strategy,req)=>new Promise(resolve=>{
 strategy.redirect=url=>resolve({url});strategy.success=user=>resolve({user});
 strategy.fail=info=>resolve({failed:info});strategy.error=error=>resolve({error});
 strategy.authenticate({headers:{host:'fixture.invalid'},connection:{encrypted:true},...req});
});
test('Discord authorization URL, code exchange and replay use the installed strategy and expiring account-bound state',async()=>{
 const store=new OAuthStateStore('discord');let exchanges=0;
 const strategy=new Strategy({clientId:'fixture',clientSecret:'fixture-secret',callbackUrl:'https://fixture.invalid/callback',store,state:true,scope:['identify','email'],fetchScope:false},(_a,_r,profile,done)=>done(null,{id:profile.id}));
 strategy._oauth2.getOAuthAccessToken=(_code,params,done)=>{exchanges++;assert.equal(params.redirect_uri,'https://fixture.invalid/callback');done(null,'fixture-access','fixture-refresh',{});};
 strategy.userProfile=(_token,done)=>done(null,{id:'111111111111111111'});
 const s=session();const started=await run(strategy,{session:s,query:{}});const url=new URL(started.url);
 assert.equal(url.hostname,'discord.com');assert.equal(url.searchParams.get('scope'),'identify email');assert.equal(url.searchParams.get('response_type'),'code');
 const state=url.searchParams.get('state');assert.match(state,/^[a-f0-9]{64}$/);
 const result=await run(strategy,{session:s,query:{code:'fixture-code',state}});assert.equal(result.user.id,'111111111111111111');
 assert.ok((await run(strategy,{session:s,query:{code:'fixture-code',state}})).failed);assert.equal(exchanges,1);
 const changed=session();const second=new URL((await run(strategy,{session:changed,query:{}})).url).searchParams.get('state');changed.user.id=7;
 assert.ok((await run(strategy,{session:changed,query:{code:'another-code',state:second}})).failed);assert.equal(exchanges,1);
});
test('cancelled provider attempt is consumed by the callback wrapper before any later code exchange',async()=>{
 const store=new OAuthStateStore('discord'),s=session(),req={session:s};
 const state=await new Promise((resolve,reject)=>store.store(req,(e,value)=>e?reject(e):resolve(value)));
 const verify=()=>new Promise(resolve=>store.verify(req,state,(_e,ok)=>resolve(ok)));
 assert.equal(await verify(),true);assert.equal(await verify(),false);
});
