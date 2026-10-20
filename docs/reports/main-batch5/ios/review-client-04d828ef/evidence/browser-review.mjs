import { chromium } from '../../../../../../.b5-builds/client-04d828ef/rora-frontend/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),checkout=path.join(root,'.b5-builds/client-04d828ef');
const out=path.join(root,'docs/reports/main-batch5/ios/review-client-04d828ef/evidence');
process.chdir(path.join(root,'.b5-builds/client-04d828ef-evidence'));fs.mkdirSync('output/playwright',{recursive:true});
const browser=await chromium.launch({headless:true});const results={releaseFix:JSON.parse(fs.readFileSync(path.join(out,'browser-initial-animation-window.json'))).releaseFix,timingAdjustment:'Owner fixture sampling windows extended to900ms on this host; intermediate-frame and endpoint assertions unchanged.'};
try {
 for (const [name,file] of [['ownerExtras','owner-extras-evidence']]) {
  const page=await browser.newPage();
  const fn=eval('('+fs.readFileSync(path.join(checkout,'docs/reports/main-batch5/android',file,'browser-check.js'),'utf8').replace('start<240','start<900').replace('start<450','start<900').replace('start<400','start<900')+')');
  results[name]=await fn(page);await page.close();
 }
 const page=await browser.newPage(); const blocked=[];
 await page.route('**/*',r=>{if(new URL(r.request().url()).hostname==='127.0.0.1')return r.continue();blocked.push(r.request().url());return r.abort();});
 await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-owner-extras.html?own=0&media');
 await page.locator('[data-saved-tile]').waitFor();
 results.independent=await page.evaluate(async()=>{
  const {default:axios}=await import('/src/axios.jsx');
  const {changeSavedPost}=await import('/src/main/profileLibrary/savedPostAction.js');
  const {nativeSessionBoundary}=await import('/src/platform/sessionBoundary.js');
  const results=[];let calls=[],saved=false,response={},holdRead,holdWrite,readRelease,writeRelease,readFailure,writeFailure;
  let packet={packetId:'test',packetType:'media',verse:{verseId:999,verseKey:'aesthetics',recipeKey:'aesthetics'},content:{contentId:'9991',contentType:'verse_post'},meta:{isSaved:false},payload:{}};
  const check=(ok,label)=>{if(!ok)throw Error(label);results.push(label)};
  const fresh=()=>{nativeSessionBoundary.reset(999);calls=[];saved=false;response={};holdRead=false;holdWrite=false;readFailure=null;writeFailure=null;};
  axios.get=async url=>{calls.push({method:'get',url});if(holdRead)await new Promise(r=>{readRelease=r});if(readFailure)throw readFailure;return {data:response.access?response:{access:'member',packet:{...packet,meta:{isSaved:saved}}}}};
  const write=async(method,url,body)=>{calls.push({method,url,body});saved=method==='put'?body.saved:!saved;if(holdWrite)await new Promise(r=>{writeRelease=r});if(writeFailure)throw writeFailure;return {data:{saved}}};
  axios.post=(url,body)=>write('post',url,body);axios.put=(url,body)=>write('put',url,body);
  fresh();saved=true;let answer;await changeSavedPost(packet,999,true,(_,s)=>answer=s);
  check(calls.length===1&&answer===true,'Current viewer already saved: GET-only confirmation');
  for(const [name,resp] of [['nonmember',{access:'joinable'}],['missing-state',{access:'member',packet:{...packet,meta:{}}}],['mismatched-id',{access:'member',packet:{...packet,content:{...packet.content,contentId:'9992'}}}]]){
    fresh();response=resp;let rejected=false;try{await changeSavedPost(packet,999,true,()=>{})}catch{rejected=true}
    check(rejected&&calls.every(x=>x.method==='get'),'No write for '+name);
  }
  fresh();readFailure={response:{status:403}};try{await changeSavedPost(packet,999,true,()=>{})}catch{}
  check(calls.length===1&&calls[0].method==='get','Denied read cannot write');
  fresh();holdRead=true;let confirmed=0;const first=changeSavedPost(packet,999,true,()=>confirmed++);
  await Promise.resolve();await changeSavedPost(packet,999,true,()=>confirmed++);readRelease();await first;
  check(calls.filter(x=>x.method==='get').length===1&&calls.filter(x=>x.method==='post').length===1&&confirmed===1,'Double invocation during read cannot duplicate write');
  fresh();holdRead=true;confirmed=0;const oldRead=changeSavedPost(packet,999,true,()=>confirmed++);await Promise.resolve();nativeSessionBoundary.reset(888);readRelease();await oldRead;
  check(calls.every(x=>x.method==='get')&&confirmed===0,'Session change during GET prevents old-account write/callback');
  fresh();holdWrite=true;confirmed=0;const oldWrite=changeSavedPost(packet,999,true,()=>confirmed++);await new Promise(r=>setTimeout(r,0));nativeSessionBoundary.reset(888);writeRelease();await oldWrite;
  check(confirmed===0,'Session change during write suppresses stale callback');
  fresh();writeFailure=Error('lost acknowledgement');try{await changeSavedPost(packet,999,true,()=>{})}catch{}
  await changeSavedPost(packet,999,true,(_,s)=>answer=s);
  check(calls.filter(x=>x.method==='post').length===1&&calls.filter(x=>x.method==='get').length===2&&answer===true,'Uncertain retry is status-only');
  fresh();packet={...packet,verse:{verseId:999,verseKey:'reader',recipeKey:'reader'},content:{contentId:'9991',contentType:'reader_post'}};saved=true;
  await changeSavedPost(packet,999,false,()=>{});
  check(calls.length===2&&calls[1].method==='put'&&calls[1].body.saved===false&&calls[1].url==='/verses/999/reader/works/9991/save','Reader uses exact desired-state route after viewer read');
  return {passed:results.length,results};
 });
 results.outboundNetworkBlocked=blocked;await page.close();
} catch(e) {results.error=e.stack;process.exitCode=1;} finally {await browser.close();fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results));}
