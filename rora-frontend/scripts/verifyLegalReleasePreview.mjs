// Built canonical routes, entirely synthetic network; never submits real assent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const out=new URL(process.argv[2] || '../../docs/reports/legal-final-repair-2026-09-07/',import.meta.url);
const catalog=JSON.parse(fs.readFileSync(new URL('../../docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json',import.meta.url)));
const baseUrl=process.env.LEGAL_PREVIEW_BASE_URL || 'http://127.0.0.1:4176';
assert.equal(new URL(baseUrl).hostname,'127.0.0.1','Use a local review server only');
const browser=await chromium.launch({headless:true});
const results=[];
try {
 for(const [width,height] of [[320,740],[834,1112],[1440,1000]]) {
  const context=await browser.newContext({viewport:{width,height}});
  const page=await context.newPage();
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(['fetch','xhr'].includes(req.resourceType())) return route.fulfill({status:url.pathname.endsWith('/me')?401:200,json:{token:'synthetic',acceptedAll:false}});
   return url.hostname==='127.0.0.1'?route.continue():route.abort();
  });
  for(const kind of ['terms','privacy']) {
   const doc=catalog.documents[catalog.current[kind]];
   await page.goto(`${baseUrl}/${kind}`,{waitUntil:'networkidle'});
   assert.equal(await page.locator('h1').innerText(),doc.content.title);
   assert.equal(await page.locator('.legal-section').count(),doc.content.sections.length);
   for(const section of doc.content.sections) assert.deepEqual(await page.locator(`#${section.id} .legal-prose p`).allTextContents(),section.paragraphs);
   assert.match(await page.locator('.info-document-meta').innerText(),/no effective date/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const age=doc.content.sections[kind==='terms'?1:12];
   await page.goto(`${baseUrl}/${kind}#${age.id}`,{waitUntil:'networkidle'});
   assert.match(await page.locator(`#${age.id}`).innerText(),/self-declared/);
   if(width===1440) await page.getByRole('navigation',{name:`${doc.content.title} sections`,exact:true}).getByRole('button').first().click();
   const violations=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations;
   assert.deepEqual(violations.map(v=>({id:v.id,impact:v.impact})),[]);
   await page.screenshot({path:new URL(`${kind}-${width}.png`,out).pathname});
   results.push({kind,width,sections:doc.content.sections.length,exactCanonicalParagraphs:true,horizontalOverflow:false,axeViolations:0});
  }
  await page.goto(`${baseUrl}/contact`, {waitUntil:'networkidle'});
  const contact=await page.locator('.legal-section').evaluateAll(sections=>sections.map(section=>({
   title:section.querySelector('h2').textContent,
   paragraphs:[...section.querySelectorAll('.legal-prose p, .legal-prose li')].map(p=>p.textContent.trim()),
  })));
  assert.equal(contact.length,5);
  assert.match(contact.flatMap(s=>s.paragraphs).join(' '),/48 hours of receiving it/);
  assert.match(contact.flatMap(s=>s.paragraphs).join(' '),/missing or invalid birthday is not a finding/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations.map(v=>v.id),[]);
  if(width===1440)fs.writeFileSync(new URL('contact.md',out),'# Contact us\n\nPrepared source for the coordinated release; not a claim of publication or inbox verification.\n\n'+contact.map(s=>`## ${s.title}\n\n${s.paragraphs.join('\n\n')}`).join('\n\n')+'\n');
  results.push({kind:'contact',width,sections:5,horizontalOverflow:false,axeViolations:0});
  // New version records and captured provenance remain independently readable.
  await page.goto(`${baseUrl}/legal/history?document=${encodeURIComponent(catalog.current.terms)}`);
  assert.match(await page.locator('.info-document-meta').innerText(),/does not record/);
  assert.equal(await page.getByRole('button',{name:'Accept and Continue'}).count(),0);
  await context.close();
 }
 fs.writeFileSync(new URL('preview-checks.json',out),JSON.stringify({environment:'local built preview, synthetic API only',results},null,2)+'\n');
 process.stdout.write(`${results.length} built canonical desktop/tablet/phone checks passed\n`);
} finally { await browser.close(); }
