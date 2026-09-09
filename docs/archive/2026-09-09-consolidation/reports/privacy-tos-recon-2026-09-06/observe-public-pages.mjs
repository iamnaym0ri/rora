// Fresh anonymous browser; blocks non-read HTTP requests. Saves no tokens/HAR.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.join(process.cwd(), 'rora-frontend/package.json'));
const { chromium } = require('@playwright/test');
const out = path.dirname(new URL(import.meta.url).pathname);
const sanitize=text=>text.replace(/[\w.+-]+@(?:gmail|outlook|hotmail|yahoo)\.com/gi,'[historical personal-domain public contact redacted]');
const browser = await chromium.launch({headless:true});
const result = {observed_at_utc:new Date().toISOString(),method:'fresh anonymous isolated browser, GET/HEAD/OPTIONS only; no forms submitted',pages:[]};
for (const [label,url,policy] of [
 ['production-terms','https://rorasocial.com/terms',true],
 ['production-privacy','https://rorasocial.com/privacy',true],
 ['local-terms','http://localhost:5173/terms',true],
 ['local-privacy','http://localhost:5173/privacy',true],
 ['production-landing','https://landing.rorasocial.com',false],
 ['local-landing','http://localhost:4177/',false],
 ['public-waitlist','https://join.rorasocial.com',false],
]) {
 const context=await browser.newContext();
 const page=await context.newPage();
 const row={label,url,requests:[],errors:[]};
 await context.route('**/*',async route=>{if(!['GET','HEAD','OPTIONS'].includes(route.request().method()))return route.abort();return route.continue();});
 page.on('request',req=>{try{const u=new URL(req.url()); if(['http:','https:'].includes(u.protocol)) row.requests.push({host:u.hostname,method:req.method(),resource_type:req.resourceType(),query_field_names:[...new Set(u.searchParams.keys())]});}catch{}});
 page.on('pageerror',err=>row.errors.push({type:err.name}));
 try{
   const res=await page.goto(url,{waitUntil:'networkidle',timeout:30000});
   row.status=res?.status();row.final_url=page.url();
   row.title=await page.title();
   if(policy){
     const text=await page.evaluate(()=>{
       const sections=[...document.querySelectorAll('.legal-section')];
       if(sections.length)return sections.map(s=>[s.querySelector('h2')?.textContent,...[...s.querySelectorAll('.legal-prose p,.legal-prose li')].map(p=>p.textContent.replace(/\s+/g,' ').trim())].join('\n')).join('\n\n');
       return document.body.innerText;
     });
     fs.writeFileSync(path.join(out,label+'.txt'),sanitize(text)+'\n');
     row.policy_snapshot=label+'.txt';
   }else{
     fs.writeFileSync(path.join(out,label+'.txt'),sanitize(await page.locator('body').innerText())+'\n');
     row.public_snapshot=label+'.txt';
     row.public_links=await page.locator('a[href]').evaluateAll(els=>els.map(e=>({label:e.textContent.trim(),href:e.getAttribute('href')})).filter(e=>/terms|privacy|contact|join|register|login|waitlist/i.test(e.href)));
   }
   row.cookies=(await context.cookies()).map(({name,domain,path,expires,httpOnly,secure,sameSite})=>({name,domain,path,expires,httpOnly,secure,sameSite}));
   row.storage_keys=await page.evaluate(()=>({localStorage:Object.keys(localStorage),sessionStorage:Object.keys(sessionStorage)}));
 }catch(error){row.failure={type:error.name};}
 row.requests=[...new Map(row.requests.map(x=>[JSON.stringify(x),x])).values()];
 result.pages.push(row);await context.close();
}
await browser.close();
fs.writeFileSync(path.join(out,'browser-observations.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result.pages.map(p=>({label:p.label,status:p.status,request_destinations:[...new Set(p.requests.map(r=>r.host))],failure:p.failure,policy_snapshot:p.policy_snapshot})))+'\n');
