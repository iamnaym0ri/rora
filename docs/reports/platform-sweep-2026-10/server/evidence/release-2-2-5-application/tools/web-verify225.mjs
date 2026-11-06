// Passive public web verification only. No sign-in or mutation.
import fs from 'node:fs';import crypto from 'node:crypto';import {createRequire} from 'node:module';
import {BASE,SRC,save} from './migration-common.mjs';
const require=createRequire('/home/iamnaym0ri/rora-ps-release22/wt/rora-frontend/package.json');const {chromium}=require('@playwright/test');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const expected={'backups-interim':'4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7','safety-checks-interim':'254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170','provider-gifs-privacy':'99748377b4dd74c0f971f2c79e133c1b0bdb77bad743eaed79a02bd02ee493a3','provider-gifs-terms':'4489965aba535a2444f76e9c2e654ee3f132e8c40c97b0465cdb67ccecbaa8c7'};
const out={at:new Date().toISOString(),associations:[],pages:[]};
for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
 const url=`https://${host}/.well-known/${file}`;const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});const bytes=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(bytes);json=true;}catch{}
 const wanted=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
 out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(bytes),expectedSha256:wanted,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(bytes)===wanted});
}
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:1000}});
 async function check(url,ids,label){const response=await page.goto(url,{waitUntil:'networkidle',timeout:60000});await page.locator('section.legal-section').first().waitFor({timeout:30000});
  const data=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const node=document.getElementById(id);return [id,node?[...node.querySelectorAll('.legal-prose p')].map(p=>p.textContent):null];})),ids);
  const notices=Object.fromEntries(ids.map(id=>[id,{present:Array.isArray(data[id]),sha256:data[id]?hash(data[id].join('\n\n')):null,pass:!!data[id]&&hash(data[id].join('\n\n'))===expected[id]}]));
  await page.screenshot({path:BASE+'/web/'+label+'.png'});out.pages.push({url,http:response.status(),notices,pass:response.status()===200&&Object.values(notices).every(x=>x.pass)});
 }
 for(const host of hosts)await check(`https://${host}/privacy`,['backups-interim','safety-checks-interim','provider-gifs-privacy'],host+'-privacy');
 await page.goto('https://rorasocial.com/legal/upcoming',{waitUntil:'networkidle',timeout:60000});
 const links={};for(const kind of ['privacy','terms'])links[kind]=await page.locator(`a[href*="/legal/upcoming?document=${kind}"]`).first().getAttribute('href');
 await check(new URL(links.privacy,'https://rorasocial.com').href,['backups-interim','provider-gifs-privacy'],'upcoming-privacy');
 await check(new URL(links.terms,'https://rorasocial.com').href,['provider-gifs-terms'],'upcoming-terms');
}finally{await browser.close();}
out.pass=out.associations.length===6&&out.associations.every(x=>x.pass)&&out.pages.length===5&&out.pages.every(x=>x.pass);save('web/verification.json',out);console.log(JSON.stringify(out));if(!out.pass)process.exitCode=1;
