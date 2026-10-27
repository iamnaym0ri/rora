import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(path.resolve('.b6-builds/cp02-round-4c74528c/rora-frontend/node_modules/@playwright/test/index.mjs')).href);
const root=path.resolve('.b6-builds/cp02-round-artifacts/fixture.app/public');
const server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p==='/')p='/index.html';const data=await readFile(path.join(root,p));res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(4198,'127.0.0.1',r));
let browser;
try{
browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:414,height:896}});const blocked=[];
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4198/')?r.continue():(blocked.push(r.request().url()),r.abort()));
await page.goto('http://127.0.0.1:4198/?page=role&variant=unknown');await page.getByLabel('Role name',{exact:true}).fill('Community helper');await page.getByRole('button',{name:'Save',exact:true}).click();
await page.locator('[data-role=control-surface-error]').waitFor();
const before={text:await page.locator('[data-role=control-surface-error]').innerText(),disabled:await page.getByRole('button',{name:'Save',exact:true}).isDisabled(),requests:await page.evaluate(()=>window.__CP02_FIXTURE__.requests.length)};
await page.getByLabel('Role name',{exact:true}).fill('Community helper x');await page.getByLabel('Role name',{exact:true}).fill('Community helper');
const afterEdit={disabled:await page.getByRole('button',{name:'Save',exact:true}).isDisabled(),errors:await page.locator('[data-role=control-surface-error]').count()};
await page.getByRole('button',{name:'Save',exact:true}).click();
const requests=await page.evaluate(()=>window.__CP02_FIXTURE__.requests);
await page.screenshot({path:'.b6-builds/cp02-round-artifacts/unknown-negative.png'});
const report={evidence:'I/browser fixture; no physical input or database proof',source:'4c74528cf5d9b8c6e1ac0395f2f84d4ea7a89986',before,afterEdit,requests,samePayload:JSON.stringify(requests[0].body)===JSON.stringify(requests[1].body),externalRequests:blocked};
await writeFile('.b6-builds/cp02-round-artifacts/unknown-negative.json',JSON.stringify(report,null,2));process.stdout.write(JSON.stringify(report)+'\n');
}finally{await browser?.close();server.close()}
