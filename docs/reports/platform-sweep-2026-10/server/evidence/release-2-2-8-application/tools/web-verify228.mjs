// Release 2.2.8 passive public web verification (retarget of release-2-2-7-application/tools/web-verify227.mjs
// 37a769ac…). No sign-in or mutation. Changes: R2.2.8's export and sha; the served-bundle markers are 2.2.8's client
// (498 the curated credit: `curated-post-credit`, `seed_curation_v1`; 497 the recovery notice:
// `av-phone-composer__alert--recovery`), each absent from the live 2.2.7 source; crawled from each host's index.html (bounded).
//   node web-verify228.mjs before   -> baseline on the live web: associations, bundle markers (expected absent)
//   node web-verify228.mjs web      -> after the web deploy: identity, 6 association URLs, /privacy on all 3 hosts, markers
import fs from 'node:fs';import crypto from 'node:crypto';import {createRequire} from 'node:module';
import {BASE,save} from './db.mjs';
const SRC='/home/iamnaym0ri/rora-ps-release228/src';
const R='dd94c0f1dc834523c0decbea4075178ecac20318',PROJECT='prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0',TEAM='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const mode=process.argv[2];if(!['before','web'].includes(mode))throw Error('usage: before|web');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const MARKERS=['curated-post-credit','seed_curation_v1','av-phone-composer__alert--recovery'];
const out={at:new Date().toISOString(),mode,associations:[],bundles:[],pages:[]};
fs.mkdirSync(BASE+'/web',{recursive:true});
// Associations: 200 application/json, no redirect, exact R source bytes (unchanged since live)
for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
 const url=`https://${host}/.well-known/${file}`;const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});const bytes=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(bytes);json=true;}catch{}
 const wanted=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
 out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(bytes),expectedSha256:wanted,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(bytes)===wanted});
}
// Bundle crawl: index.html -> its /assets/* -> /assets/* named inside those (bounded to 400 files per host)
for(const host of hosts){
 const origin=`https://${host}`;const html=await (await fetch(origin+'/',{signal:AbortSignal.timeout(30000)})).text();
 const seen=new Set(),queue=[...new Set((html.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g)||[]))];const found=Object.fromEntries(MARKERS.map(m=>[m,[]]));
 while(queue.length&&seen.size<400){const p=queue.shift();if(seen.has(p))continue;seen.add(p);
  const t=await (await fetch(origin+p,{signal:AbortSignal.timeout(30000)})).text();
  for(const m of MARKERS)if(t.includes(m))found[m].push(p);
  for(const q of (t.match(/(?:\/|\.\/|")assets\/[A-Za-z0-9._-]+\.(?:js|css)|(?<=["'`(,\s])\.?\/?[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.(?:js|css)(?=["'`)])/g)||[])){const name=q.replace(/^"/,'').split('/').pop();const path='/assets/'+name;if(!seen.has(path))queue.push(path);}
 }
 out.bundles.push({host,indexAssets:(html.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g)||[]),filesRead:seen.size,markers:Object.fromEntries(MARKERS.map(m=>[m,found[m].length>0])),markerFiles:found});
}
if(mode==='before'){
 out.pass=out.associations.length===6&&out.associations.every(x=>x.pass);
 out.baselineMarkersAbsent=out.bundles.every(b=>MARKERS.every(m=>!b.markers[m]));
 save('web/verify-before.json',out);
}else{
 const {token}=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const get=async p=>{const r=await fetch('https://api.vercel.com'+p+(p.includes('?')?'&':'?')+'teamId='+TEAM,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Vercel read HTTP '+r.status);return r.json();};
 const proj=await get('/v9/projects/'+PROJECT);const prodId=proj.targets?.production?.id;const d=await get('/v13/deployments/'+prodId);
 const al=[];for(const h of hosts){const a=await get('/v4/aliases/'+h);al.push({host:h,projectId:a.projectId,deploymentId:a.deploymentId});}
 out.identity={deploymentId:d.id,readyState:d.readyState,target:d.target,gitSource:{type:d.gitSource?.type,sha:d.gitSource?.sha,ref:d.gitSource?.ref},hosts:al};
 const w1=JSON.parse(fs.readFileSync(BASE+'/web/logs/W1-deployment.json','utf8'));
 out.identity.pass=d.id===w1.id&&d.readyState==='READY'&&d.target==='production'&&d.gitSource?.sha===R&&al.every(h=>h.projectId===PROJECT&&h.deploymentId===d.id);
 // /privacy on all three hosts: every interim notice for the current privacy document renders with its catalog sha256 (unchanged catalog)
 const require=createRequire('/home/iamnaym0ri/rora-ps-release22/wt/rora-frontend/package.json');const {chromium}=require('@playwright/test');
 const catalog=JSON.parse(fs.readFileSync(SRC+'/shared/legal/catalog.json','utf8'));const notices=Object.values(catalog.interimNotices);
 for(const n of notices)if(hash(n.paragraphs.join('\n\n'))!==n.sha256)throw Error('catalog notice hash drift '+n.id);
 const expected=Object.fromEntries(notices.map(n=>[n.id,n.sha256]));const ids=notices.filter(n=>n.appliesTo.includes(catalog.current.privacy)).map(n=>n.id);out.currentPrivacyNotices=ids;
 const browser=await chromium.launch();
 try{const page=await browser.newPage({viewport:{width:1280,height:1000}});
  for(const host of hosts){const url=`https://${host}/privacy`;const response=await page.goto(url,{waitUntil:'networkidle',timeout:60000});await page.locator('section.legal-section').first().waitFor({timeout:30000});
   const data=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const node=document.getElementById(id);return [id,node?[...node.querySelectorAll('.legal-prose p')].map(p=>p.textContent):null];})),ids);
   const res=Object.fromEntries(ids.map(id=>[id,{present:Array.isArray(data[id]),sha256:data[id]?hash(data[id].join('\n\n')):null,pass:!!data[id]&&hash(data[id].join('\n\n'))===expected[id]}]));
   await page.screenshot({path:BASE+'/web/'+host+'-privacy.png'});out.pages.push({url,http:response.status(),notices:res,pass:response.status()===200&&Object.values(res).every(x=>x.pass)});}
 }finally{await browser.close();}
 out.markersPass=out.bundles.every(b=>MARKERS.every(m=>b.markers[m]));
 out.pass=out.identity.pass&&out.associations.length===6&&out.associations.every(x=>x.pass)&&out.pages.length===3&&out.pages.every(x=>x.pass)&&out.markersPass;
 save('web/verification.json',out);
}
console.log(JSON.stringify({mode,pass:out.pass,identity:out.identity&&{id:out.identity.deploymentId,state:out.identity.readyState,sha:out.identity.gitSource.sha,hosts:out.identity.hosts.map(h=>h.deploymentId===out.identity.deploymentId),pass:out.identity.pass},associations:out.associations.map(a=>[a.host,a.file,a.pass]),bundles:out.bundles.map(b=>[b.host,b.filesRead,b.markers]),baselineMarkersAbsent:out.baselineMarkersAbsent,pages:out.pages.map(p=>[p.url,p.http,p.pass])},null,1));
if(!out.pass)process.exitCode=1;
