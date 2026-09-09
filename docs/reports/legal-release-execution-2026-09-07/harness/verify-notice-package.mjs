import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=new URL('../../../../',import.meta.url);
const require=createRequire(new URL('rora-frontend/package.json',root));
const {chromium}=require('playwright'), {default:AxeBuilder}=require('@axe-core/playwright');
const dir=new URL('docs/reports/legal-completion-2026-09-06/refinement/release/notice-package/',root);
const catalog=JSON.parse(await fs.readFile(new URL('../catalog.next.json',dir)));
const server=createServer(async(req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
 if(!['index.html','terms.html','privacy.html','notice.css'].includes(name)){res.writeHead(404);res.end();return;}
 const body=await fs.readFile(new URL(name,dir));
 res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css':'text/html','Cache-Control':'no-store'});res.end(body);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true}),results=[];
try {
 for(const [width,height] of [[320,740],[834,1112],[1440,1000]]) {
  const context=await browser.newContext({viewport:{width,height}}),page=await context.newPage();
  const unexpected=[];await page.route('**/*',route=>{
   const request=route.request();
   if(new URL(request.url()).origin!==base||['fetch','xhr','script'].includes(request.resourceType())){unexpected.push(request.resourceType());return route.abort();}
   return route.continue();
  });
  for(const kind of ['index','terms','privacy']) {
   await page.goto(`${base}/${kind}.html`,{waitUntil:'networkidle'});
   assert.equal(await page.locator('script,form,input').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const tops=await page.locator('header a').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
   assert.equal(new Set(tops).size,1);
   if(kind!=='index') {
    const doc=catalog.documents[catalog.current[kind]];
    assert.equal(await page.locator('section').count(),doc.content.sections.length);
    for(const section of doc.content.sections) assert.deepEqual(await page.locator(`#${section.id} p`).allTextContents(),section.paragraphs);
    assert.match(await page.locator('.meta').innerText(),/not yet announced/);
    await page.locator('.rail a').last().click();
    assert.equal(await page.locator('header').evaluate(n=>n.getBoundingClientRect().top),0);
   }
   assert.deepEqual((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations.map(v=>v.id),[]);
   results.push({kind,width,exactBody:kind!=='index',noHorizontalOverflow:true,headerSingleLine:true,axeViolations:0});
  }
  assert.deepEqual(unexpected,[]);await context.close();
 }
 await fs.writeFile(new URL('docs/reports/legal-release-execution-2026-09-07/public-cache-notice-proof.json',root),JSON.stringify({observedAt:new Date().toISOString(),scope:'local static upcoming readers; no publication, backend or external mail',results,noAppOrProviderRequests:true},null,2)+'\n');
 process.stdout.write(`${results.length} static notice/exact-body checks passed\n`);
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
