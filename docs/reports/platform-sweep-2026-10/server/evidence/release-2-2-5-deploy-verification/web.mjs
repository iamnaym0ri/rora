// Public, signed-out GET/render checks only. No account or social actions.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../../../../rora-frontend/package.json',import.meta.url));
const {chromium}=require('@playwright/test');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const files={'assetlinks.json':'d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171','apple-app-site-association':'ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2'};
const expected={'backups-interim':'4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7','safety-checks-interim':'254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170','provider-gifs-privacy':'99748377b4dd74c0f971f2c79e133c1b0bdb77bad743eaed79a02bd02ee493a3'};
const out={at:new Date().toISOString(),associations:[],privacy:[],notes:['Signed-out ephemeral browser; hashes/counts only; no screenshots or content storage.']};
for(const host of hosts)for(const [file,wanted] of Object.entries(files)){
 const url=`https://${host}/.well-known/${file}`;
 const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)}),bytes=Buffer.from(await r.arrayBuffer());
 let validJson=false;try{JSON.parse(bytes);validJson=true}catch{}
 const type=r.headers.get('content-type'),location=r.headers.get('location'),sha256=hash(bytes);
 out.associations.push({url,http:r.status,type,location,sha256,expectedSha256:wanted,pass:r.status===200&&!location&&/^application\/json\b/.test(type||'')&&validJson&&sha256===wanted});
}
const browser=await chromium.launch();
try{
 const context=await browser.newContext({viewport:{width:1280,height:1000},serviceWorkers:'block'});
 // A passive visitor: reject non-read requests rather than permitting analytics writes.
 const blocked=[];
 await context.route('**/*',route=>{const r=route.request();if(['GET','HEAD','OPTIONS'].includes(r.method()))return route.continue();blocked.push({method:r.method(),path:new URL(r.url()).pathname});return route.abort();});
 for(const host of hosts){
  const page=await context.newPage();const failures=[];page.on('response',r=>{if(r.status()>=400)failures.push({path:new URL(r.url()).pathname,status:r.status()})});const url=`https://${host}/privacy`;
  const r=await page.goto(url,{waitUntil:'networkidle',timeout:45000});
  await page.locator('#provider-gifs-privacy .legal-prose p').first().waitFor({state:'attached',timeout:15000});
  const overlays=[];
  if(await page.locator('.rora-service-dialog').isVisible()){overlays.push(await page.locator('.rora-service-dialog').getAttribute('data-service-kind'));await page.getByRole('button',{name:'Close',exact:true}).click();}
  const visible={};for(const id of Object.keys(expected)){
   await page.locator('.legal-section-rail button[aria-controls="'+id+'"]').click();
   await page.locator('#'+id+' .legal-prose p').first().waitFor({state:'visible',timeout:5000});
   visible[id]=await page.locator('#'+id+' .legal-prose p').first().isVisible();
  }
  const data=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const s=document.getElementById(id);return[id,s?[...s.querySelectorAll('.legal-prose p')].map(p=>p.textContent):null]})),Object.keys(expected));
  const notices=Object.fromEntries(Object.entries(expected).map(([id,want])=>[id,{visible:visible[id],paragraphs:data[id]?.length||0,sha256:data[id]?hash(data[id].join('\n\n')):null,pass:visible[id]&&!!data[id]&&hash(data[id].join('\n\n'))===want}]));
  out.privacy.push({url,http:r.status(),blockedRequests:[...blocked],failures,overlaysDismissed:overlays,notices,scripts:await page.locator('script[src]').evaluateAll(nodes=>nodes.map(n=>new URL(n.src).pathname)),pass:r.status()===200&&Object.values(notices).every(x=>x.pass)});
  await page.close();
 }
 await context.close();
}finally{await browser.close()}
out.pass=out.associations.length===6&&out.associations.every(x=>x.pass)&&out.privacy.length===3&&out.privacy.every(x=>x.pass);
fs.writeFileSync(new URL('web.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify({pass:out.pass,associations:out.associations.map(x=>({url:x.url,pass:x.pass})),privacy:out.privacy.map(x=>({url:x.url,pass:x.pass}))})+'\n');
if(!out.pass)process.exitCode=1;
