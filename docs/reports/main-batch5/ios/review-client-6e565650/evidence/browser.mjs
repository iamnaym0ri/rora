import { chromium } from '../../../../../../.b5-builds/client-6e565650/rora-frontend/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage();
await page.route('**/*',route=>{const u=new URL(route.request().url());if(['127.0.0.1','localhost'].includes(u.hostname)||['data:','blob:'].includes(u.protocol))return route.continue();return route.abort();});
const results=[];
try {for(const name of ['centre','engagement','layouts','access']){
const filename=name==='layouts'?'layout':name;
const code=fs.readFileSync('.b5-builds/client-6e565650/docs/reports/main-batch5/android/round2-candidate-evidence/b5r2-'+filename+'-check.js','utf8');
try {results.push({name,...await eval('('+code+')')(page)});}catch(error){results.push({name,error:error.stack});}
} }finally{await browser.close();fs.writeFileSync('docs/reports/main-batch5/ios/review-client-6e565650/evidence/browser.json',JSON.stringify(results,null,2));}
console.log(results.map(({name,pass,results,error})=>({name,pass,assertions:results?.length,error})));
