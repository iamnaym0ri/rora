// Release 2.2.13 passive public web verification (retarget of release-2-2-8-application/tools/web-verify228.mjs
// be79f8d4…, with 2.2.6's web-verify226.mjs L10 mode adapted to L11). No sign-in or mutation. Changes: R2.2.13's export
// and sha; the served-bundle markers are 2.2.13's client (2.2.12 call notice island `call-notice-island-body`; 2.2.10
// masonry `av-phone-masonry__column`), each absent from the live source; the Child Safety sentence on all three hosts;
// an `l11` mode for grant step 5.
//   node web-verify2213.mjs before -> baseline: associations, markers (expected absent), /child-safety (sentence absent)
//   node web-verify2213.mjs web    -> after the web deploy: identity, 6 association URLs, /privacy notices, markers,
//                                     /child-safety sentence on all 3 hosts
//   node web-verify2213.mjs l11    -> after L11: API catalog upcoming = r10 terms + r11 privacy with the same events;
//                                     /legal/upcoming?document=<r11> 200 with the new paragraph and changelog line;
//                                     /privacy's upcoming notice links r11 (all 3 hosts)
import fs from 'node:fs';import crypto from 'node:crypto';import {createRequire} from 'node:module';
import {BASE,save} from './db.mjs';
const SRC='/home/iamnaym0ri/rora-ps-release2213/src';
const R='c1e0562f607591bb36cc0bd63363f01a8894f86e',PROJECT='prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0',TEAM='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const mode=process.argv[2];if(!['before','web','l11'].includes(mode))throw Error('usage: before|web|l11');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const MARKERS=['call-notice-island-body','av-phone-masonry__column'];
const CONTROL='av-phone-composer__alert--error'; // present in the live (2.2.8 client) Aesthetic composer: proves the crawl reaches it
const SENTENCE='Material that matches known child sexual abuse material is reported to NCMEC automatically; other confirmed material is reported by a designated person.';
const R11='privacy:2026-11-10.r11:d28d9ff3fd6170fe',R10T='terms:2026-11-07.r10:061447ce159b0e4f';
const PARAGRAPH="A match with known child sexual abuse material is reported automatically through NCMEC's CyberTipline reporting service";
const CHANGELOG='10 November 2026: one correction to the version of 7 November 2026, with the same 2 December 2026 effective date.';
const require=createRequire('/home/iamnaym0ri/rora-ps-release22/wt/rora-frontend/package.json');
const out={at:new Date().toISOString(),mode,associations:[],bundles:[],pages:[]};
fs.mkdirSync(BASE+'/web',{recursive:true});
const norm=s=>s.replace(/\s+/g,' ').replace(/[‘’]/g,"'");
async function withBrowser(fn){const {chromium}=require('@playwright/test');const browser=await chromium.launch();try{return await fn(await browser.newPage({viewport:{width:1280,height:1000}}));}finally{await browser.close();}}
if(mode!=='l11'){
 for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
  const url=`https://${host}/.well-known/${file}`;const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});const bytes=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(bytes);json=true;}catch{}
  const wanted=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
  out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(bytes),expectedSha256:wanted,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(bytes)===wanted});
 }
 const ALL=[...MARKERS,CONTROL];
 for(const host of hosts){
  const origin=`https://${host}`;const html=await (await fetch(origin+'/',{signal:AbortSignal.timeout(30000)})).text();
  const seen=new Set(),queue=[...new Set((html.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g)||[]))];const found=Object.fromEntries(ALL.map(m=>[m,[]]));
  while(queue.length&&seen.size<400){const p=queue.shift();if(seen.has(p))continue;seen.add(p);
   const t=await (await fetch(origin+p,{signal:AbortSignal.timeout(30000)})).text();
   for(const m of ALL)if(t.includes(m))found[m].push(p);
   for(const q of (t.match(/(?:\/|\.\/|")assets\/[A-Za-z0-9._-]+\.(?:js|css)|(?<=["'`(,\s])\.?\/?[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.(?:js|css)(?=["'`)])/g)||[])){const name=q.replace(/^"/,'').split('/').pop();const path='/assets/'+name;if(!seen.has(path))queue.push(path);}
  }
  out.bundles.push({host,indexAssets:(html.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g)||[]),filesRead:seen.size,markers:Object.fromEntries(MARKERS.map(m=>[m,found[m].length>0])),control:found[CONTROL].length>0,markerFiles:found});
 }
 out.childSafety=await withBrowser(async page=>{const r=[];for(const host of hosts){const url=`https://${host}/child-safety`;const resp=await page.goto(url,{waitUntil:'networkidle',timeout:60000});
  // Corrected after the first web run: the page shows one section at a time (01 on load); the sentence is in section 03
  // "What we do about it", so it is opened as a reader would before the visible text is read (web/verification-first-check.json).
  // A service notice layer over the page is recorded (its text), never clicked through; the section click then fails.
  await page.waitForTimeout(1500);const layer=await page.locator('.rora-service-layer').evaluateAll(es=>es.map(e=>({cls:e.className,text:(e.innerText||'').replace(/\s+/g,' ').slice(0,160)})));
  // www.rorasocial.com (pre-existing, not this release): the API's CORS allowlist has no www origin, so the signed-out
  // /rora/main/me read is blocked and the app shows "Can't reach Rora". It is recorded above, then closed with its own
  // Close button as a reader can, before section 03 is opened.
  let closedLayer=false;if(layer.length){try{await page.locator('.rora-service-layer').getByRole('button',{name:/^Close$/}).first().click({timeout:10000});await page.waitForTimeout(1200);closedLayer=true;}catch{}}
  let clicked=true;try{await page.getByRole('button',{name:/What we do about it/}).first().click({timeout:10000});}catch{clicked=false;}
  await page.waitForTimeout(800);const body=norm(await page.locator('body').innerText());
  if(mode==='web')await page.screenshot({path:BASE+'/web/'+host+'-child-safety.png'});r.push({url,http:resp.status(),serviceLayer:layer,serviceLayerClosed:closedLayer,section03Opened:clicked,sentence:body.includes(norm(SENTENCE))});}return r;});
}
if(mode==='before'){
 out.pass=out.associations.length===6&&out.associations.every(x=>x.pass);
 out.baselineMarkersAbsent=out.bundles.every(b=>MARKERS.every(m=>!b.markers[m]));
 out.controlFound=out.bundles.every(b=>b.control);
 out.baselineSentenceAbsent=out.childSafety.every(c=>c.http===200&&!c.sentence);
 save('web/verify-before.json',out);
}else if(mode==='web'){
 const {token}=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const get=async p=>{const r=await fetch('https://api.vercel.com'+p+(p.includes('?')?'&':'?')+'teamId='+TEAM,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Vercel read HTTP '+r.status);return r.json();};
 const proj=await get('/v9/projects/'+PROJECT);const prodId=proj.targets?.production?.id;const d=await get('/v13/deployments/'+prodId);
 const al=[];for(const h of hosts){const a=await get('/v4/aliases/'+h);al.push({host:h,projectId:a.projectId,deploymentId:a.deploymentId});}
 out.identity={deploymentId:d.id,readyState:d.readyState,target:d.target,gitSource:{type:d.gitSource?.type,sha:d.gitSource?.sha,ref:d.gitSource?.ref},hosts:al};
 const w1=JSON.parse(fs.readFileSync(BASE+'/web/logs/W1-deployment.json','utf8'));
 out.identity.pass=d.id===w1.id&&d.readyState==='READY'&&d.target==='production'&&d.gitSource?.sha===R&&al.every(h=>h.projectId===PROJECT&&h.deploymentId===d.id);
 const catalog=JSON.parse(fs.readFileSync(SRC+'/shared/legal/catalog.json','utf8'));const notices=Object.values(catalog.interimNotices);
 for(const n of notices)if(hash(n.paragraphs.join('\n\n'))!==n.sha256)throw Error('catalog notice hash drift '+n.id);
 const expected=Object.fromEntries(notices.map(n=>[n.id,n.sha256]));const ids=notices.filter(n=>n.appliesTo.includes(catalog.current.privacy)).map(n=>n.id);out.currentPrivacyNotices=ids;
 await withBrowser(async page=>{for(const host of hosts){const url=`https://${host}/privacy`;const response=await page.goto(url,{waitUntil:'networkidle',timeout:60000});await page.locator('section.legal-section').first().waitFor({timeout:30000});
  const data=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const node=document.getElementById(id);return [id,node?[...node.querySelectorAll('.legal-prose p')].map(p=>p.textContent):null];})),ids);
  const res=Object.fromEntries(ids.map(id=>[id,{present:Array.isArray(data[id]),sha256:data[id]?hash(data[id].join('\n\n')):null,pass:!!data[id]&&hash(data[id].join('\n\n'))===expected[id]}]));
  await page.screenshot({path:BASE+'/web/'+host+'-privacy.png'});out.pages.push({url,http:response.status(),notices:res,pass:response.status()===200&&Object.values(res).every(x=>x.pass)});}});
 out.markersPass=out.bundles.every(b=>MARKERS.every(m=>b.markers[m]));
 out.childSafetyPass=out.childSafety.length===3&&out.childSafety.every(c=>c.http===200&&c.sentence);
 out.pass=out.identity.pass&&out.associations.length===6&&out.associations.every(x=>x.pass)&&out.pages.length===3&&out.pages.every(x=>x.pass)&&out.markersPass&&out.childSafetyPass;
 save('web/verification.json',out);
}else{
 const api=await (await fetch('https://api.rorasocial.com/rora/main/legal/catalog',{signal:AbortSignal.timeout(30000)})).json();const up=api.upcoming||{};
 out.apiUpcoming=up;
 out.apiUpcomingPass=up.terms===R10T&&up.privacy===R11&&up.path==='/legal/upcoming'&&up.noticeIntervalDays===31&&Date.parse(up.publishedAt)===Date.parse('2026-10-31T15:47:40Z')&&Date.parse(up.notifiedAt)===Date.parse('2026-10-31T15:49:18Z')&&up.effectiveDate==='2026-12-02';
 await withBrowser(async page=>{
  const url='https://rorasocial.com/legal/upcoming?document='+encodeURIComponent(R11);const resp=await page.goto(url,{waitUntil:'networkidle',timeout:60000});const body=norm(await page.locator('body').innerText());
  // Corrected after the first l11 run: the page shows one section at a time; the paragraph is in section 09 and the
  // changelog line in section 24, opened as a reader would (web/l11-verification-first-check.json).
  const open=async name=>{await page.getByRole('button',{name}).first().click({timeout:10000});await page.waitForTimeout(800);return norm(await page.locator('body').innerText());};
  const s09=await open(/Child safety: preservation and reports to NCMEC/);await page.screenshot({path:BASE+'/web/upcoming-r11-section09.png',fullPage:false});
  const s24=await open(/Changes in this version/);await page.screenshot({path:BASE+'/web/upcoming-r11-section24.png',fullPage:false});
  out.upcomingR11={url,http:resp.status(),version:/Version 2026-11-10\.r11\. Not in effect\./.test(body),paragraph:s09.includes(norm(PARAGRAPH)),changelog:s24.includes(norm(CHANGELOG))};
  out.upcomingR11.pass=out.upcomingR11.http===200&&out.upcomingR11.paragraph&&out.upcomingR11.changelog;
  for(const host of hosts){const u=`https://${host}/privacy`;const r=await page.goto(u,{waitUntil:'networkidle',timeout:60000});
   const hrefs=await page.locator('a[href*="/legal/upcoming?document="]').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
   const linksR11=hrefs.some(h=>decodeURIComponent(h).includes(R11));out.pages.push({url:u,http:r.status(),upcomingLinks:hrefs.map(h=>decodeURIComponent(h)),linksR11,pass:r.status()===200&&linksR11});}
 });
 out.pass=out.apiUpcomingPass&&out.upcomingR11.pass&&out.pages.length===3&&out.pages.every(p=>p.pass);
 save('web/l11-verification.json',out);
}
console.log(JSON.stringify({mode,pass:out.pass,identity:out.identity&&{id:out.identity.deploymentId,state:out.identity.readyState,sha:out.identity.gitSource.sha,hosts:out.identity.hosts.map(h=>h.deploymentId===out.identity.deploymentId),pass:out.identity.pass},associations:out.associations.map(a=>[a.host,a.file,a.pass]),bundles:out.bundles.map(b=>[b.host,b.filesRead,b.markers,'control',b.control]),childSafety:out.childSafety,baselineMarkersAbsent:out.baselineMarkersAbsent,baselineSentenceAbsent:out.baselineSentenceAbsent,pages:out.pages.map(p=>[p.url,p.http,p.pass,p.linksR11]),apiUpcomingPass:out.apiUpcomingPass,upcomingR11:out.upcomingR11},null,1));
if(!out.pass)process.exitCode=1;
