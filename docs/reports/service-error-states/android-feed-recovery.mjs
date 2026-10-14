import assert from 'node:assert/strict';
import {existsSync,writeFileSync} from 'node:fs';
import {Device,adb,sleep} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap,snapshot} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const file=process.argv[2]; assert.ok(file&&!existsSync(file));
const out={atUtc:new Date().toISOString(),requests:[]}, d=new Device(out), requests=new Map();
const safePath=path=>path.replace(/\/profile\/[^/]+/g,'/profile/<account>').replace(/(\/actions\/[^/]+\/)[^/]+/,'$1<operation>').replace(/\/media\/v1\/o\/.+/, '/media/v1/o/<opaque-media>');
try {
  assert.equal(adb('forward','--list').trim(),''); await d.connect();
  out.before=await snapshot(d); out.before.route=safePath(out.before.route);
  assert.equal(out.before.actions,0);
  assert.ok(await d.ev(`!document.querySelector('[contenteditable=true]:focus,textarea:focus,input:focus') && location.pathname.startsWith('/profile/')`));
  d.s.on(({method,params:p})=>{
    if(method==='Network.requestWillBeSent') {
      const u=new URL(p.request.url); if(u.origin!=='https://api.rorasocial.com')return;
      const row={atUtc:new Date().toISOString(),method:p.request.method,path:safePath(u.pathname)};
      requests.set(p.requestId,row);out.requests.push(row);
    }
    const row=requests.get(p?.requestId);if(!row)return;
    if(method==='Network.responseReceived')Object.assign(row,{status:p.response.status,requestId:p.response.headers['x-request-id'],railwayId:p.response.headers['x-railway-request-id']});
    if(method==='Network.loadingFailed')row.error=p.errorText;
  });
  await tap(d,`document.querySelector('.main-mobile-dock button[aria-label="Feed"]')`);
  const deadline=Date.now()+16000;while(Date.now()<deadline) {
    if(out.requests.some(r=>r.method==='GET'&&r.path==='/rora/main/feed/joined-verses'&&(r.status||r.error)))break;
    await sleep(200);
  }
  await sleep(500);
  out.ui=await d.ev(`(()=>({route:location.pathname,shell:!!document.querySelector('.main-shell-root'),packets:document.querySelectorAll('.main-feed-packet').length,articles:document.querySelectorAll('article').length,gate:!!document.querySelector('.legal-gate-overlay'),online:navigator.onLine}))()`);
  out.after=await snapshot(d);out.after.route=safePath(out.after.route);
  assert.deepEqual(out.before.drafts,out.after.drafts);assert.equal(out.after.actions,0);
  assert.ok(out.requests.some(r=>r.method==='GET'&&r.path==='/rora/main/feed/joined-verses'&&r.status===200));
  assert.ok(out.ui.shell&&!out.ui.gate&&out.ui.articles>0);
  out.result='PASS';
} catch(error) {out.error=String(error);process.exitCode=1;}
finally {d.close();adb('forward','--remove','tcp:9222');out.forwards=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({result:out.result,error:out.error,ui:out.ui,requests:out.requests}));}
