// Release 2.2.6 passive public web verification (retarget of release-2-2-5-application/tools/web-verify225.mjs).
// No sign-in or mutation. Expected notice texts come from the exact R2.2.6 catalog (shared/legal/catalog.json), not
// hard-coded: every interim notice that applies to the served document must render with its catalog sha256.
//   node web-verify226.mjs web   -> after the web deploy: 6 association URLs, /privacy on all three hosts
//   node web-verify226.mjs l10   -> after L10: API catalog upcoming = r10, /legal/upcoming r10 + its notices
import fs from 'node:fs';import crypto from 'node:crypto';import {createRequire} from 'node:module';
import {BASE,save} from './db.mjs';
const SRC='/home/iamnaym0ri/rora-ps-release226/src';
const mode=process.argv[2];if(!['web','l10'].includes(mode))throw Error('usage: web|l10');
const require=createRequire('/home/iamnaym0ri/rora-ps-release22/wt/rora-frontend/package.json');const {chromium}=require('@playwright/test');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const catalog=JSON.parse(fs.readFileSync(SRC+'/shared/legal/catalog.json','utf8'));
const notices=Object.values(catalog.interimNotices);
const forDoc=id=>notices.filter(n=>n.appliesTo.includes(id)).map(n=>n.id);
for(const n of notices)if(hash(n.paragraphs.join('\n\n'))!==n.sha256)throw Error('catalog notice hash drift '+n.id);
const expected=Object.fromEntries(notices.map(n=>[n.id,n.sha256]));
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const out={at:new Date().toISOString(),mode,current:catalog.current,upcoming:catalog.upcoming,associations:[],pages:[]};
fs.mkdirSync(BASE+'/web',{recursive:true});
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:1000}});
 async function check(url,ids,label,extra){const response=await page.goto(url,{waitUntil:'networkidle',timeout:60000});await page.locator('section.legal-section').first().waitFor({timeout:30000});
  const data=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const node=document.getElementById(id);return [id,node?[...node.querySelectorAll('.legal-prose p')].map(p=>p.textContent):null];})),ids);
  const res=Object.fromEntries(ids.map(id=>[id,{present:Array.isArray(data[id]),sha256:data[id]?hash(data[id].join('\n\n')):null,pass:!!data[id]&&hash(data[id].join('\n\n'))===expected[id]}]));
  const more=extra?await extra():{};
  await page.screenshot({path:BASE+'/web/'+label+'.png'});const rec={url,http:response.status(),notices:res,...more};rec.pass=response.status()===200&&Object.values(res).every(x=>x.pass)&&(more.pass!==false);out.pages.push(rec);
 }
 if(mode==='web'){
  for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
   const url=`https://${host}/.well-known/${file}`;const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});const bytes=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(bytes);json=true;}catch{}
   const wanted=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
   out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(bytes),expectedSha256:wanted,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(bytes)===wanted});
  }
  const ids=forDoc(catalog.current.privacy);out.currentPrivacyNotices=ids;
  for(const host of hosts)await check(`https://${host}/privacy`,ids,host+'-privacy');
  out.pass=out.associations.length===6&&out.associations.every(x=>x.pass)&&out.pages.length===3&&out.pages.every(x=>x.pass)&&['deletion-interim','cloudflare-edge-check'].every(i=>ids.includes(i));
  save('web/verification.json',out);
 }else{
  const api=await (await fetch('https://api.rorasocial.com/rora/main/legal/catalog',{signal:AbortSignal.timeout(30000)})).json();
  const up=api.upcoming||{};out.apiUpcoming={terms:up.terms?.id??up.termsId??up.terms??null,privacy:up.privacy?.id??up.privacyId??up.privacy??null,raw:JSON.stringify(up).slice(0,600)};
  out.apiUpcomingPass=up.terms==='terms:2026-11-07.r10:061447ce159b0e4f'&&up.privacy==='privacy:2026-11-07.r10:d9d31006a4682a3d'&&up.path==='/legal/upcoming'&&up.noticeIntervalDays===31
   &&new Date(up.publishedAt).toISOString()==='2026-10-31T15:47:40.000Z'&&new Date(up.notifiedAt).toISOString()==='2026-10-31T15:49:18.000Z'&&up.effectiveDate==='2026-12-02';
  await page.goto('https://rorasocial.com/legal/upcoming',{waitUntil:'networkidle',timeout:60000});
  const body=await page.locator('body').innerText();out.upcomingPage={takesEffect20261202:/take effect on 2026-12-02/.test(body)}; // landing: ISO date; the version and its changes are on the document pages
  await page.screenshot({path:BASE+'/web/upcoming-l10.png',fullPage:false});
  const links={};for(const kind of ['privacy','terms'])links[kind]=await page.locator(`a[href*="/legal/upcoming?document=${kind}"]`).first().getAttribute('href');
  out.upcomingLinks=links;
  await check(new URL(links.privacy,'https://rorasocial.com').href,forDoc(catalog.upcoming.privacy),'upcoming-privacy-r10',async()=>{const t=await page.locator('body').innerText();const r={version:/Version 2026-11-07\.r10\. Not in effect\./.test(t),changesInThisVersion:/Changes in this version/.test(t)};r.pass=r.version&&r.changesInThisVersion;return r;});
  await check(new URL(links.terms,'https://rorasocial.com').href,forDoc(catalog.upcoming.terms),'upcoming-terms-r10',async()=>{const t=await page.locator('body').innerText();const r={version:/Version 2026-11-07\.r10\. Not in effect\./.test(t)};r.pass=r.version;return r;});
  out.pass=out.apiUpcomingPass&&out.upcomingPage.takesEffect20261202&&out.pages.length===2&&out.pages.every(x=>x.pass);
  save('web/l10-verification.json',out);
 }
}finally{await browser.close();}
console.log(JSON.stringify({mode,pass:out.pass,associations:out.associations.map(a=>[a.host,a.file,a.pass]),pages:out.pages.map(p=>[p.url,p.http,Object.fromEntries(Object.entries(p.notices).map(([k,v])=>[k,v.pass])),p.pass]),apiUpcoming:out.apiUpcoming,apiUpcomingPass:out.apiUpcomingPass,upcomingPage:out.upcomingPage},null,1));
if(!out.pass)process.exitCode=1;
