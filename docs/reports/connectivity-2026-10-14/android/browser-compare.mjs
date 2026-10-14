import {execFileSync} from 'node:child_process';
import {existsSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const file=process.argv[2];assert.ok(file&&!existsSync(file));
const ADB='C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb=(...args)=>execFileSync(ADB,['-s','R5GL54K932P',...args],{encoding:'utf8',timeout:20000});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out={atUtc:new Date().toISOString(),target:'https://api.rorasocial.com/rora/main/me',method:'Existing Chrome normal browser, separate browser session; no credentials copied or entered. One read-only navigation.'};
let ws,port,id=0,targetId;const pending=new Map();
const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id,timer=setTimeout(()=>{pending.delete(key);reject(Error('CDP timeout '+method));},12000);pending.set(key,m=>{clearTimeout(timer);m.error?reject(Error('CDP failure '+method)):resolve(m.result)});ws.send(JSON.stringify({id:key,method,params}));});
try{
 assert.equal(adb('forward','--list').trim(),'');
 adb('shell','am','start','-W','-a','android.intent.action.VIEW','-d',out.target,'-p','com.android.chrome','--ez','create_new_tab','true');
 port=adb('forward','tcp:0','localabstract:chrome_devtools_remote').trim();
 const deadline=Date.now()+18000;let page;
 while(Date.now()<deadline){try{const pages=await(await fetch(`http://127.0.0.1:${port}/json`,{signal:AbortSignal.timeout(2000)})).json();page=pages.find(p=>p.type==='page'&&p.url===out.target);if(page)break;}catch{}await sleep(300);}
 assert.ok(page,'Browser target unavailable; do not inspect unrelated tabs');targetId=page.id;
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=()=>reject(Error('Browser socket failed'));});
 ws.onmessage=({data})=>{const m=JSON.parse(data),finish=pending.get(m.id);if(finish){pending.delete(m.id);finish(m);}};
 const get=()=>send('Runtime.evaluate',{expression:`(()=>{let body=null;try{const b=JSON.parse(document.querySelector('pre')?.innerText||document.body.innerText);body={code:b.code,message:b.message,dependency:b.dependency,retryable:b.retryable,retryAfterSeconds:b.retryAfterSeconds,requestId:b.requestId,accountPresent:!!b.user};}catch{}const nav=performance.getEntriesByType('navigation')[0];return {atUtc:new Date().toISOString(),url:location.origin+location.pathname,ready:document.readyState,online:navigator.onLine,body,status:nav?.responseStatus,protocol:nav?.nextHopProtocol};})()`,returnByValue:true});
 let result;while(Date.now()<deadline){result=(await get()).result.value;if(result.url===out.target&&(result.body||result.ready==='complete'))break;await sleep(200);}
 out.observation=result;out.result=result?.body?.code==='database_unavailable'?'SAME_DATABASE_UNAVAILABLE_IN_DEVICE_BROWSER':'OTHER_RESULT_SEE_OBSERVATION';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{
 if(ws&&targetId){try{await send('Page.close');out.diagnosticTabClosed=true;}catch{out.diagnosticTabClosed=false;}ws.close();}
 if(port){adb('forward','--remove',`tcp:${port}`);out.forwardRemoved=true;}
 adb('shell','am','start','-W','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');out.returnedToRora=true;
 out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
}
