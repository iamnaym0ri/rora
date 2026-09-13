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
test('the registered request-aware callback receives actual granted scopes and import failure remains optional',async()=>{
 process.env.DISCORD_CLIENT_ID='synthetic';process.env.DISCORD_CLIENT_SECRET='synthetic';process.env.NODE_ENV='production';
 const {default:passport}=await import('../roraArch/services/passportSetup.js');const strategy=passport._strategy('discord');assert.equal(strategy._passReqToCallback,true);assert.equal(strategy._verify.length,6);
 let scope='identify email';strategy._oauth2.getOAuthAccessToken=(_code,_params,done)=>done(null,'transient-access','transient-refresh',{scope});strategy.userProfile=(_token,done)=>done(null,{id:'111111111111111111',username:'fixture',discriminator:'0',email:'fixture@example.test',verified:true});
 const previousFetch=global.fetch;let requests=0;global.fetch=async()=>{requests++;throw Error('synthetic provider unavailable');};
 try{for(const importProfile of [false,true]){const s={user:{id:42},oauthIntent:{provider:'discord',intent:'connect',initiatingUserId:42,profileImport:importProfile},save:done=>done()};scope=importProfile?'identify email connections':'identify email';const start=new URL((await run(strategy,{session:s,query:{}})).url);const result=await run(strategy,{session:s,query:{code:'fixture',state:start.searchParams.get('state')}});assert.equal(result.user.provider,'discord');if(importProfile)assert.equal(result.user.connectorSnapshot.connectionsFetched,false);else assert.equal(result.user.connectorSnapshot,null);assert.equal(result.user.accessToken,undefined);}
 assert.equal(requests,1);
 }finally{global.fetch=previousFetch;}
});
