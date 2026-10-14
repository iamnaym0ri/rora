import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {webkit} from '/Users/josh/Projects/rora-ios-p8b/rora-frontend/node_modules/playwright/index.mjs';
const base=new URL('.',import.meta.url),fixture='/@fs'+new URL('componentFixture.jsx',base).pathname;
const setup=(0,eval)('('+await fs.readFile(new URL('setup.cjs',base),'utf8')+')');
const out={R:'718d27d625d889d4d29ff77396d7c0a43f892605',engine:'Isolated Playwright WebKit; no production or phone mutations',observations:{},requests:[]};
const browser=await webkit.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();
page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);
const settle=async locator=>locator.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
const clean=async()=>{await page.evaluate(async url=>(await import(url)).cleanup(),fixture);await page.waitForTimeout(50);};
try{
 await page.addInitScript(()=>localStorage.setItem('rora.main.recent-searches.v1:1001',JSON.stringify(['one','two','three','four','five'].map(query=>({query,mode:'users'})))));
 await setup(page);
 await page.getByRole('button',{name:'Open Search users',exact:true}).click();const search=page.locator('.main-mobile-search-sheet');await settle(search);
 out.observations.history=await search.evaluate(n=>({supplied:5,rendered:n.querySelectorAll('.main-recent-search-item').length,paddingBottom:getComputedStyle(n).paddingBottom,belowHandle:n.getBoundingClientRect().bottom-n.querySelector('.main-mobile-sheet-handle').getBoundingClientRect().bottom}));
 await search.getByRole('button',{name:'Close',exact:true}).click();await search.waitFor({state:'detached'});
 let responseMode='loading',release,friendCount=0;
 const held=new Promise(resolve=>release=resolve);
 const root={id:'root',postId:'fixture-work',userId:1001,text:'Isolated root excerpt',createdAt:'2026-10-14T12:00:00Z',editedAt:null,parentId:null,canManage:true,author:{subaccountId:'10',displayName:'Native persona',avatar:null},replies:[{id:'reply',postId:'fixture-work',userId:1002,text:'Isolated reply',createdAt:'2026-10-14T12:01:00Z',parentId:'root',canManage:false,author:{subaccountId:'11',displayName:'Reply persona',avatar:null}}]};
 const handler=async route=>{out.requests.push({method:route.request().method(),path:new URL(route.request().url()).pathname});assert.equal(route.request().method(),'GET');if(responseMode==='loading')await held;const rows=responseMode==='empty'?[]:[root];await route.fulfill({json:{threads:rows,interactions:rows,nextCursor:null,capabilities:{canComment:true,canReply:true}}});};
 await page.route('**/verses/20/**/works/fixture-work/discussion',handler);
 await page.route('**/rora/main/feed/posts/fixture-work/interactions',handler);
 await page.route('**/verses/20/recipeState',r=>r.fulfill({json:{recipe_state:{}}}));
 await page.evaluate(async url=>(await import(url)).comments('aesthetics'),fixture);
 const sheet=page.locator('.main-comments-sheet');await sheet.waitFor();await settle(sheet);
 out.observations.loading=await sheet.evaluate(n=>{const b=n.querySelector('.main-mobile-sheet-body'),s=b.querySelector('[role=status]:not(.rora-sr-only)');return{visibleText:s?.textContent,body:b.getBoundingClientRect().toJSON(),status:s?.getBoundingClientRect().toJSON(),spinner:!!b.querySelector('svg,.spinner')};});
 responseMode='empty';release();await sheet.locator('.main-comments-empty').waitFor();out.observations.emptyCentered=await sheet.locator('.main-comments-empty').evaluate(n=>getComputedStyle(n).placeItems==='center');await clean();
 responseMode='rows';out.observations.comments={};
 for(const recipe of ['aesthetics','reader','showcase_wall']){
  await page.evaluate(async ({url,recipe})=>(await import(url)).comments(recipe),{url:fixture,recipe});await sheet.waitFor();await sheet.getByText('Isolated root excerpt',{exact:true}).waitFor();await settle(sheet);
  const row=recipe==='reader'?sheet.locator('.rd-thread-content').first():recipe==='showcase_wall'?sheet.locator('.sw-cmt').first():sheet.locator('.main-media-comment-item').first();
  const result={replyInitiallyVisible:await sheet.getByText('Isolated reply',{exact:true}).isVisible(),toggleCount:await sheet.getByRole('button',{name:/^(View|Hide) \d*\s*repl/}).count()};
  await row.getByRole('button',{name:'Reply',exact:true}).click();result.replyBanner=await sheet.locator('.main-comments-replying').innerText();await sheet.getByRole('button',{name:'Cancel reply'}).click();
  await row.getByRole('button',{name:'Edit',exact:true}).click();
  result.edit=await row.evaluate(n=>{const t=n.querySelector('textarea'),buttons=[...n.querySelectorAll('button')];return{focused:document.activeElement===t,background:getComputedStyle(t).backgroundColor,replyVisible:buttons.some(b=>b.textContent.trim()==='Reply'),deleteVisible:buttons.some(b=>b.textContent.trim()==='Delete'),buttons:buttons.filter(b=>/Save|Cancel/.test(b.textContent)).map(b=>({label:b.textContent,color:getComputedStyle(b).color,height:b.getBoundingClientRect().height}))};});
  await row.getByRole('button',{name:'Cancel',exact:true}).click();result.cancelOriginal=await row.getByText('Isolated root excerpt',{exact:true}).isVisible();out.observations.comments[recipe]=result;await clean();
 }
 await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:friendCount},(_,i)=>({userId:2000+i,username:`friend${i}`,displayName:`Friend ${i}`}))}}));
 await page.route('**/rora/main/friends',r=>r.fulfill({json:{friends:[]}}));
 await page.route('**/rora/main/messages/threads',r=>r.fulfill({json:{threads:[]}}));
 out.observations.picker={};
 for(const count of [0,1,4,5]){
  friendCount=count;await page.evaluate(async url=>(await import(url)).share(),fixture);const card=page.locator('.main-share-sheet-card');await card.waitFor();await settle(card);
  if(count)await page.waitForFunction(count=>document.querySelectorAll('.main-share-sheet-friend').length===count,count);else await card.getByText('No friends available to share with.',{exact:true}).waitFor();
  out.observations.picker[count]=await card.evaluate(n=>{const list=n.querySelector('.main-share-sheet-friends');return{rows:list?.children.length||0,listHeight:list?.clientHeight||0,scrollHeight:list?.scrollHeight||0,overflow:list?getComputedStyle(list).overflowY:null,searchInputs:n.querySelectorAll('input').length};});await clean();
 }
 out.cleanup=await page.evaluate(()=>({dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length}));
 assert.equal(out.cleanup.dialogs,0);assert.equal(out.cleanup.inert,0);out.completed=true;
}catch(error){out.error=String(error);out.state=await page.evaluate(()=>({url:location.href,dialogs:[...document.querySelectorAll('[role=dialog]')].map(n=>n.className)})).catch(()=>null);process.exitCode=1;}
finally{await context.close();await browser.close();await fs.writeFile(new URL('webkit-observations.json',base),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({completed:out.completed,error:out.error,observations:out.observations,cleanup:out.cleanup})+'\n');}
