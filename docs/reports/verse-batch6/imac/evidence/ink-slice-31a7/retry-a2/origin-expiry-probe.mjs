// Isolated exact-source probe. No browser/device storage or network touched.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const commit='31a7b2f3cc27b0d4e2c753d8d82aa286717763b8';
const path='rora-frontend/src/main/utils/deepLinkReturn.js';
const source=execFileSync('git',['show',`${commit}:${path}`],{encoding:'utf8'});
const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const realNow=Date.now;let now=1_800_000_000_000;Date.now=()=>now;
try {
 const origin=module.buildDeepLinkOrigin({pathname:'/main/verses',state:{tab:'joined'}},{scrollY:220,scrollOwner:'verseHub',accountId:1001});
 const cases=[];
 for(const elapsed of [0,9*60_000,10*60_000,10*60_000+1,28*60_000]){
  now=origin.createdAt+elapsed;
  const state=module.deepLinkRestoreState(origin);
  cases.push({elapsedMs:elapsed,restore:state,retainsExpectedScroll:state?.[module.DEEP_LINK_RESTORE_STATE_KEY]?.scrollY===220});
 }
 assert.deepEqual(cases.map(x=>x.retainsExpectedScroll),[true,true,true,false,false]);
 assert.equal(cases[0].restore[module.DEEP_LINK_RESTORE_STATE_KEY].accountId,'1001');
 assert.equal(cases[3].restore,null);
 console.log(JSON.stringify({commit,path,method:'isolated clock boundary against exact source; confirmed defect, not a passing product regression',expected:'An active Verse visit retains its own account-bound Main origin beyond ten minutes',cases},null,2));
} finally {Date.now=realNow;}
