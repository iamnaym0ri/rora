import { chromium } from '../client-3c540600/rora-frontend/node_modules/@playwright/test/index.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const root=new URL('../client-3c540600/docs/reports/main-batch5/android/',import.meta.url);
const browser=await chromium.launch({headless:true});
const suites=['round3-cards-evidence/browser-check.js','round3-overlays-evidence/browser-check.js','round3-contracts-evidence/browser-check.js','round3-contracts-evidence/overlay-check.js','round3-final-evidence/larger-layout-check.js','round3-final-evidence/browser-check.js','round3-final-evidence/motion-check.js'];
const results=[];
for(const suite of suites){
 const context=await browser.newContext();const page=await context.newPage();
 await context.route('**/*',route=>{const u=new URL(route.request().url()); return ['127.0.0.1','localhost'].includes(u.hostname)||u.protocol==='data:'?route.continue():route.abort();});
 try {const run=eval('('+readFileSync(new URL(suite,root),'utf8').replaceAll('127.0.0.1:5197','127.0.0.1:5198')+')');const result=await run(page);results.push({suite,...result});console.log(suite,result.passed??result);}
 catch(e){results.push({suite,error:e.stack});console.log(suite,'FAIL',e.message);}
 await context.close();
 writeFileSync(new URL('browser-results.json',import.meta.url),JSON.stringify(results,null,2));
}
await browser.close();
