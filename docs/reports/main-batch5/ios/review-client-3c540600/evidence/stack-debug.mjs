import {chromium} from '../client-3c540600/rora-frontend/node_modules/@playwright/test/index.mjs';
import {writeFileSync} from 'node:fs';
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
await page.goto('http://127.0.0.1:5198/tests/fixtures/batch5-round3-overlays.html');
await page.locator('#focus').click();await page.locator('.main-feed-reader-overlay-footer button').filter({hasText:'Share'}).click();
const results=[];
for(const delay of [0,200,500]) {await page.waitForTimeout(delay);results.push(await page.evaluate(()=>{const a=document.querySelector('.main-share-sheet-overlay'),c=a.querySelector('.main-share-sheet-card'),r=c.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+25);return {at:performance.now(),r:r.toJSON(),cardInert:c.closest('[inert]')?.className,top:top?.outerHTML.slice(0,500),focus:document.activeElement?.outerHTML.slice(0,300),hit:a.contains(top)};}));}
console.log(JSON.stringify(results,null,2));writeFileSync(new URL('stack-debug.json',import.meta.url),JSON.stringify(results,null,2));await browser.close();
