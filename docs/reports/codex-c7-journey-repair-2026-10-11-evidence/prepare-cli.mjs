import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {transform} from '../../../rora-frontend/node_modules/esbuild/lib/main.js';
const root=new URL('../../../rora-frontend/',import.meta.url);
let source=readFileSync(new URL('tests/visual/helpers.ts',root),'utf8').replace(/^import .*?;\r?\n/,'').replace(/\bexport /g,'');
const {code}=await transform(source,{loader:'ts',format:'esm'});
const output=new URL('output/playwright/journey/',root);mkdirSync(output,{recursive:true});
const rows=Array.from({length:45},(_,i)=>({messageId:`journey-${i+1}`,id:`journey-${i+1}`,threadId:'look-aesthetic-1',senderSubaccountId:i%2?9001:9101,senderDisplayName:i%2?'Self':'titsikisimps4y0u',text:`Journey message ${i+1}: ${'reading position '.repeat(i%5+1)}`,attachments:[],createdAt:new Date(Date.UTC(2026,9,11,12,i)).toISOString()}));
const script=`async(page)=>{
${code}
await page.setViewportSize({width:384,height:832});
await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin==='http://127.0.0.1:47831'?route.continue():route.abort()});
await page.routeWebSocket(/.*/,socket=>socket.close());
await mockAuthenticatedApi(page,{useDefaultTabletMessages:true,usePinnedWorkbenchFixture:true});
const rows=${JSON.stringify(rows)};
await page.route('**/rora/main/messages/look-into/thread**',route=>route.fulfill({json:{selfSubaccountId:9001,thread:{title:'Journey'},messages:rows,pagination:{nextCursor:null}}}));
await page.route('**/verses/dm/threads**',route=>route.fulfill({json:{threads:[{id:'look-aesthetic-1',isGroup:false,other:{id:9101,profiledata:{username:'titsikisimps4y0u',displayName:'titsikisimps4y0u',name:'Verse alias'}},unreadCount:0}]}}));
await page.route('**/verses/dm/messages**',async route=>{const u=new URL(route.request().url());await page.evaluate(q=>(window.__journeyRequests||=[]).push(q),{path:u.pathname,threadId:u.searchParams.get('threadId')});return route.fulfill({json:{messages:rows.map(r=>({...r,sender_subaccount_id:r.senderSubaccountId,body:r.text}))}})});
await page.goto('http://127.0.0.1:47831/main/messages');await page.waitForSelector('.main-messages-section.is-phone-messages');
return {ready:true,url:page.url(),fixtureThread:'look-aesthetic-1',peer:9101};
}`;
writeFileSync(new URL('install-fixture.js',output),script);
process.stdout.write('Prepared CLI fixture from existing helper; external requests blocked.\n');
