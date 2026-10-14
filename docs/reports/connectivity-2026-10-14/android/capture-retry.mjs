import assert from 'node:assert/strict';
import {existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Device,adb,sleep} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap,snapshot} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';

const file=process.argv[2];assert.ok(file&&!existsSync(file));
const out={atUtc:new Date().toISOString(),action:'One native tap on existing account-state Retry; no login/logout or synthetic social action',requests:[],errors:[]},d=new Device(out),map=new Map(),tasks=[];
const safeHeaders=headers=>Object.fromEntries(Object.entries(headers||{}).filter(([k])=>['date','server','content-type','x-request-id','x-correlation-id','x-railway-request-id','cf-ray','access-control-allow-origin','access-control-allow-credentials','origin','x-rora-client','retry-after'].includes(k.toLowerCase())).map(([k,v])=>[k.toLowerCase(),v]));
const safeMessage=value=>typeof value==='string'&&value.length<240&&!/password|secret|token|postgres|redis|bearer|https?:|@|eyJ/i.test(value)?value:undefined;
const ui=()=>d.ev(`(()=>({atUtc:new Date().toISOString(),route:location.pathname,origin:location.origin,online:navigator.onLine,visibility:document.visibilityState,gate:document.querySelector('.rora-account-state')?.dataset,title:document.querySelector('#account-state-title')?.textContent,body:document.querySelector('.rora-account-state .legal-gate-copy')?.textContent,shell:!!document.querySelector('.main-shell-root'),retry:!!document.querySelector('.rora-account-state .legal-gate-accept-btn'),entry:[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')}))()`);
try{
 assert.equal(adb('forward','--list').trim(),'');await d.connect();await d.s.send('Runtime.enable');
 d.s.on(e=>{const p=e.params||{};
  if(e.method==='Network.requestWillBeSent'){
   const u=new URL(p.request.url);if(!u.hostname.endsWith('rorasocial.com'))return;
   const r={atUtc:new Date().toISOString(),origin:u.origin,path:u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/,'$1<operation>'),method:p.request.method,requestHeaders:safeHeaders(p.request.headers),type:p.type};map.set(p.requestId,r);out.requests.push(r);
  }
  const r=map.get(p.requestId);
  if(r&&e.method==='Network.requestWillBeSentExtraInfo')r.cookieAdmission=(p.associatedCookies||[]).map(c=>({name:c.cookie?.name,blockedReasons:c.blockedReasons}));
  if(r&&e.method==='Network.responseReceivedExtraInfo')Object.assign(r,{wireStatus:p.statusCode,wireHeaders:safeHeaders(p.headers),blockedResponseCookies:(p.blockedCookies||[]).map(c=>({blockedReasons:c.blockedReasons}))});
  if(r&&e.method==='Network.responseReceived'){const s=p.response.securityDetails;Object.assign(r,{status:p.response.status,responseHeaders:safeHeaders(p.response.headers),protocol:p.response.protocol,securityState:p.response.securityState,tls:s?{protocol:s.protocol,issuer:s.issuer,validFrom:s.validFrom,validTo:s.validTo}:null});}
  if(r&&e.method==='Network.loadingFailed')Object.assign(r,{failedAtUtc:new Date().toISOString(),nativeError:p.errorText,blockedReason:p.blockedReason,cors:p.corsErrorStatus,cancelled:p.canceled});
  if(r&&e.method==='Network.loadingFinished'){
   r.completedAtUtc=new Date().toISOString();r.bytes=p.encodedDataLength;
   if(r.path==='/rora/main/me'&&r.method==='GET')tasks.push((async()=>{try{const result=await d.s.send('Network.getResponseBody',{requestId:p.requestId});const body=JSON.parse(result.result?.body||'null');r.body={keys:Object.keys(body||{}),code:safeMessage(body?.code),message:safeMessage(body?.message),error:safeMessage(body?.error),accountId:body?.user?.id??null};}catch{r.bodyUnavailable=true;}})());
  }
  if(e.method==='Runtime.exceptionThrown')out.errors.push({kind:'runtime-exception',text:p.exceptionDetails.text});
 });
 out.before=await snapshot(d);out.uiBefore=await ui();
 assert.equal(out.before.actions,0,'Pending operations present: inspect before retrying account state');
 assert.ok(out.uiBefore.retry,'No visible account-state Retry; inspect current surface rather than invent navigation');
 const cookie=await d.s.send('Network.getCookies',{urls:['https://api.rorasocial.com/rora/main/me']});
 out.sessionBefore=(cookie.result?.cookies||[]).filter(c=>c.name==='connect.sid').map(c=>({domain:c.domain,path:c.path,httpOnly:c.httpOnly,secure:c.secure,sameSite:c.sameSite,expires:c.expires,sha256:createHash('sha256').update(c.value).digest('hex')}));
 await tap(d,`document.querySelector('.rora-account-state .legal-gate-accept-btn')`);
 const deadline=Date.now()+16000;while(Date.now()<deadline){if(out.requests.some(r=>r.path==='/rora/main/me'&&r.method==='GET'&&(r.completedAtUtc||r.nativeError)))break;await sleep(200);}
 await sleep(700);await Promise.allSettled(tasks);out.uiAfter=await ui();out.after=await snapshot(d);
 assert.deepEqual(out.before.drafts,out.after.drafts);assert.equal(out.after.actions,0);
 const final=await d.s.send('Network.getCookies',{urls:['https://api.rorasocial.com/rora/main/me']});out.sessionAfter=(final.result?.cookies||[]).filter(c=>c.name==='connect.sid').map(c=>({domain:c.domain,sha256:createHash('sha256').update(c.value).digest('hex')}));
 assert.ok(out.requests.some(r=>r.path==='/rora/main/me'&&r.method==='GET'&&(r.completedAtUtc||r.nativeError)),'No complete GET outcome; do not infer availability from OPTIONS');
 out.result=out.requests.some(r=>r.path==='/rora/main/me'&&r.method==='GET'&&r.status===200)?'AUTH_REQUEST_RECOVERED_CHECK_USER_PATH':'FAILURE_CAPTURED';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{d.close();adb('forward','--remove','tcp:9222');out.forwardList=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({result:out.result,error:out.error,before:out.uiBefore,after:out.uiAfter,requests:out.requests})+'\n');}
