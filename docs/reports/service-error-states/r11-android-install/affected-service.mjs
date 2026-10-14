// Exact installed WebView; native taps. Fixture GETs use per-request in-memory
// Axios adapters. No global network override, real failed request, social write,
// journal change or service-store reset. Only fixture-owned notices are cleared.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {Device,adb,sleep} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap,snapshot} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const outpath=process.argv[2]; assert.ok(outpath&&!existsSync(outpath));
const asset=readFileSync('C:/rw/feedr11/rora-frontend/dist-mobile/assets/index-C01LpIeq.js','utf8');
const vendor=asset.match(/from"\.\/(vendor-[^"]+\.js)"/)?.[1];assert.ok(vendor);
assert.ok(asset.includes('b as ne')&&asset.includes('ne.interceptors.request.use'));
const out={atUtc:new Date().toISOString(),R:'718d27d625d889d4d29ff77396d7c0a43f892605',requests:[],fixture:'per-request local Axios adapter only'}, d=new Device(out), requests=new Map();
const path='/__rora_isolated_r11_service_read';
const safePath=p=>p.replace(/\/profile\/[^/]+/g,'/profile/<account>').replace(/(\/actions\/[^/]+\/)[^/]+/,'$1<operation>').replace(/\/media\/v1\/o\/.+/,'/media/v1/o/<opaque>');
const ui=()=>d.ev(`(()=>{const n=document.querySelector('.rora-service-dialog'),r=n?.getBoundingClientRect();return {dialogs:document.querySelectorAll('.rora-service-dialog').length,kind:n?.dataset.serviceKind,title:n?.querySelector('h2')?.textContent,body:n?.querySelector('p')?.textContent,xEyes:!!n?.querySelector('[data-service-icon="x-eyes"]'),focus:n?.contains(document.activeElement)||false,active:document.activeElement?.id||document.activeElement?.tagName,inert:document.querySelectorAll('[inert]').length,keyboard:window.__roraKeyboardCover||0,bodyLocked:document.body.style.overflow,buttons:[...n?.querySelectorAll('button')||[]].map(b=>({text:b.textContent,height:b.getBoundingClientRect().height})),rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null}})()`);
const closed=async()=>{assert.ok(await d.until(`!document.querySelector('.rora-service-dialog')`,3000));await sleep(80);return ui();};
try{
  assert.equal(adb('forward','--list').trim(),'');await d.connect();
  out.before=await snapshot(d);out.before.route=safePath(out.before.route);
  assert.equal(out.before.actions,0);assert.equal(out.before.keyboardCover,0);
  assert.equal(await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`),'/assets/index-C01LpIeq.js');
  assert.ok(await d.ev(`!document.querySelector('[aria-modal="true"],textarea:focus,input:focus,.rora-service-resume')`));
  d.s.on(({method,params:p})=>{
    if(method==='Network.requestWillBeSent'){
      const u=new URL(p.request.url);if(u.origin!=='https://api.rorasocial.com'&&!u.pathname.startsWith(path))return;
      const row={atUtc:new Date().toISOString(),method:p.request.method,path:safePath(u.pathname)};requests.set(p.requestId,row);out.requests.push(row);
    }
    const row=requests.get(p?.requestId);if(!row)return;
    if(method==='Network.responseReceived')Object.assign(row,{status:p.response.status,requestId:p.response.headers['x-request-id']});
    if(method==='Network.loadingFailed')row.error=p.errorText;
  });
  out.native=await d.ev(`(async()=>{const t=performance.now(),value=await Capacitor.nativePromise('RoraDevice','networkPathStatus',{});return {value,elapsedMs:performance.now()-t,platform:Capacitor.getPlatform(),origin:location.origin,online:navigator.onLine}})()`);
  assert.equal(typeof out.native.value.noNetworkPath,'boolean');assert.ok(out.native.elapsedMs<1000);assert.equal(out.native.platform,'android');
  out.fixtureSetup=await d.ev(`(async()=>{
    const api=(await import('/assets/${vendor}')).b;
    if(typeof api?.get!=='function')throw Error('Compiled Axios export mismatch');
    const host=document.createElement('div');host.id='r11-fixture-controls';host.style.cssText='position:fixed;top:85px;left:16px;z-index:9999;display:flex;gap:8px;background:#191819;padding:8px';
    const calls=[];const run=async kind=>{calls.push({kind,method:'get'});try{await api.get('${path}',{adapter:async config=>{const response={status:kind==='ok'?200:503,data:kind==='ok'?{}:{code:'database_unavailable'},headers:{},config};if(kind==='ok')return response;throw Object.assign(Error('Isolated fixture'),{config,...(kind==='service'?{response}:{code:'ECONNABORTED'})});}});}catch{}};
    for(const kind of ['service','uncertain']){const b=document.createElement('button');b.id='r11-'+kind;b.textContent='Fixture '+kind;b.style.cssText='min-height:44px;color:white;background:#333;padding:8px';b.onclick=()=>run(kind);host.append(b);}
    document.body.append(host);window.__r11ServiceFixture={calls,cleanup:async()=>{await run('ok');host.remove();delete window.__r11ServiceFixture;}};
    return {isolated:true,perRequestAdapter:true,globalAdapterUnchanged:true};
  })()`);
  await tap(d,`document.querySelector('#r11-service')`);
  assert.ok(await d.until(`document.querySelector('.rora-service-dialog')?.contains(document.activeElement)`,4000));
  out.service=await ui();assert.equal(out.service.kind,'service');assert.ok(out.service.xEyes);assert.ok(out.service.inert>0);assert.ok(out.service.buttons.every(b=>b.height>=44));
  const shot=await d.s.send('Page.captureScreenshot',{format:'png',clip:{...out.service.rect,scale:1}});
  if(shot.result?.data)writeFileSync(outpath.replace(/\.json$/,'.png'),Buffer.from(shot.result.data,'base64'));
  await tap(d,`[...document.querySelectorAll('.rora-service-dialog button')].find(b=>b.textContent==='Close')`);
  out.afterClose=await closed();assert.equal(out.afterClose.active,'r11-service');assert.equal(out.afterClose.inert,0);
  await tap(d,`document.querySelector('.rora-service-resume')`);
  assert.ok(await d.until(`document.querySelector('.rora-service-dialog')?.contains(document.activeElement)`,3000));
  await tap(d,`[...document.querySelectorAll('.rora-service-dialog button')].find(b=>b.textContent==='Try again')`);
  assert.ok(await d.until(`!document.querySelector('.rora-service-dialog,.rora-service-resume')`,12000));
  out.afterRetry=await ui();assert.equal(out.afterRetry.inert,0);
  assert.ok(out.requests.some(r=>r.path==='/health'&&r.method==='GET'&&r.status===200));
  await tap(d,`document.querySelector('#r11-uncertain')`);
  assert.ok(await d.until(`document.querySelector('.rora-service-dialog')?.contains(document.activeElement)`,4000));
  out.uncertain=await ui();assert.equal(out.uncertain.kind,'uncertain');
  adb('shell','input','keyevent','4');out.afterBack=await closed();assert.equal(out.afterBack.active,'r11-uncertain');
  out.fixtureCalls=await d.ev(`window.__r11ServiceFixture.calls`);
  assert.equal(out.fixtureCalls.length,2);assert.ok(out.fixtureCalls.every(x=>x.method==='get'));
  assert.equal(out.requests.filter(r=>r.path.startsWith(path)).length,0);
  out.result='PASS';
}catch(error){out.error=String(error);process.exitCode=1;}
finally{
  if(d.s){
    try{await d.ev(`window.__r11ServiceFixture?.cleanup()`);await sleep(300);out.after=await snapshot(d);out.after.route=safePath(out.after.route);out.cleanup=await ui();out.hooksRemoved=await d.ev(`!window.__r11ServiceFixture&&!document.querySelector('#r11-fixture-controls')`);assert.deepEqual(out.after.drafts,out.before.drafts);assert.equal(out.after.actions,out.before.actions);assert.ok(out.hooksRemoved);assert.equal(out.cleanup.inert,0);assert.equal(out.cleanup.dialogs,0);}catch(e){out.cleanupError=String(e);process.exitCode=1;out.result='FAIL';}
  }
  d.close();adb('forward','--remove','tcp:9222');out.forwards=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();
  writeFileSync(outpath,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
}
