import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { loadConfig } from '@capacitor/cli/dist/config.js';
import mobileConfig from '../../../vite.mobile.config.mjs';
import { chromium } from '@playwright/test';
const html=await fs.readFile('index.html','utf8');
const config=await mobileConfig({mode:'native-trial',command:'serve'});
const plugin=config.plugins.flat(Infinity).find(p=>p.name==='rora-bundled-mobile-assets');
const appHtml=plugin.transformIndexHtml(html);
const viewport=content=>content.match(/<meta name="viewport" content="([^"]+)"/)[1];
const native=await loadConfig();
assert.equal(native.app.extConfig.zoomEnabled,false);
assert.equal(native.app.extConfig.android?.zoomEnabled,undefined);
assert.equal(native.app.extConfig.ios?.zoomEnabled,undefined);
assert.equal(viewport(html),'width=device-width, initial-scale=1.0');
assert.match(viewport(appHtml),/minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover/);
const browser=await chromium.launch();
const results=[];
try {
 for(const [name,meta] of [['website-control',viewport(html)],['bundled-app',viewport(appHtml)]]){
  const context=await browser.newContext({viewport:{width:384,height:832},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const fixture=`<meta name="viewport" content="${meta}"><style>body{margin:0;font:16px sans-serif}main{height:1800px;padding:20px}button{height:44px}p{max-width:300px}</style><main><button onclick="this.textContent='Activated'">Safe control</button><input aria-label="Local typing check" placeholder="Type here"><p>Local viewport verification. Normal scrolling and activation remain available.</p></main>`;
  await page.route("**/*",route=>route.request().url()==="http://127.0.0.1:4186/zoom-fixture"?route.fulfill({contentType:"text/html",body:fixture}):route.abort());
  await page.goto("http://127.0.0.1:4186/zoom-fixture");
  await page.waitForTimeout(150);
  const cdp=await context.newCDPSession(page);
  const before=await page.evaluate(()=>({scale:visualViewport.scale,scrollY}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:160,y:300},{id:2,x:220,y:300}]});
  for(let i=1;i<=10;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:160-i*5,y:300},{id:2,x:220+i*5,y:300}]}); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(150);
  const after=await page.evaluate(()=>({scale:visualViewport.scale,scrollY}));
  if(name==='website-control') assert(after.scale>1.2,JSON.stringify(after)); else{
   assert(Math.abs(after.scale-1)<.01,JSON.stringify(after));
   await page.touchscreen.tap(190,140);await page.waitForTimeout(80);await page.touchscreen.tap(190,140);await page.waitForTimeout(150);
   after.doubleTapScale=await page.evaluate(()=>visualViewport.scale);assert(Math.abs(after.doubleTapScale-1)<.01);
   await page.getByRole('button',{name:'Safe control'}).tap();assert.equal(await page.locator('button').innerText(),'Activated');
   const field=page.getByRole('textbox',{name:'Local typing check'}); await field.tap(); await page.keyboard.type('local probe'); assert.equal(await field.inputValue(),'local probe'); assert.equal(await field.evaluate(e=>document.activeElement===e),true); assert(Math.abs(await page.evaluate(()=>visualViewport.scale)-1)<.01); await page.keyboard.press('Tab');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:190,y:600}]});
   for(let i=1;i<=10;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:190,y:600-i*25}]}); await page.waitForTimeout(30); }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(150);
   assert(await page.evaluate(()=>scrollY)>100);
  }
  results.push({name,viewport:meta,before,after,final:await page.evaluate(()=>({scale:visualViewport.scale,scrollY,control:document.querySelector('button').textContent}))});
  await context.close();
 }
}finally{await browser.close();}
assert.equal(await fs.readFile('index.html','utf8'),html);
const receipt={atUtc:new Date().toISOString(),scope:'Actual Vite mobile HTML transform and Capacitor config loader; isolated Chromium mobile viewport gesture model, not installed/native acceptance',nativeConfig:{zoomEnabled:native.app.extConfig.zoomEnabled,platformOverrides:false},websiteUnchanged:true,results};
await fs.writeFile('output/playwright/c7-consolidation/zoom-keyboard-verification.json',JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify(receipt,null,2)+'\n');
