import fs from 'node:fs/promises';
import path from 'node:path';
import { webkit } from '/Users/josh/Projects/rora-ios-p8b/rora-frontend/node_modules/playwright/index.mjs';
const evidence = path.dirname(new URL(import.meta.url).pathname);
const files = process.argv.slice(2);
const browser = await webkit.launch({headless:true});
try {
  for (const name of files) {
    const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    const page = await context.newPage();
    page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(10000);
    const started = Date.now();
    try {
      const fn = (0,eval)('('+await fs.readFile('/tmp/rora-service-correction-author/'+name,'utf8')+')');
      const result = await fn(page);
      await fs.writeFile(path.join(evidence,name+'.webkit.json'),JSON.stringify({source:'711d83d3468af38cde853708e17850172d9eaeef',engine:'Playwright WebKit; isolated fixtures',pass:true,elapsedMs:Date.now()-started,result},null,2)+'\n');
      console.log(JSON.stringify({name,pass:true,elapsedMs:Date.now()-started}));
    } catch(error) {
      const state = await page.evaluate(()=>({url:location.href,active:document.activeElement?.outerHTML?.slice(0,700),dialogs:[...document.querySelectorAll('[role=dialog]')].map(n=>({class:n.className,inert:!!n.closest('[inert]'),text:n.textContent.slice(0,500)}))})).catch(()=>null);
      await fs.writeFile(path.join(evidence,name+'.webkit.json'),JSON.stringify({source:'711d83d3468af38cde853708e17850172d9eaeef',engine:'Playwright WebKit; isolated fixtures',pass:false,error:String(error),state},null,2)+'\n');
      console.log(JSON.stringify({name,pass:false,error:String(error),state}));
      process.exitCode=1;
    } finally { await context.close(); }
  }
} finally {await browser.close();}
