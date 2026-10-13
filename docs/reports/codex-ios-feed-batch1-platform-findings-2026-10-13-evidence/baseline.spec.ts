import { test, expect, type Page } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from '../../../rora-frontend/tests/visual/helpers';

async function prepare(page: Page) {
 await page.route('**/*', async route => {
  const u=new URL(route.request().url());
  if(u.origin==='http://127.0.0.1:4197' && !/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname)) return route.continue();
  if(u.protocol==='data:') return route.continue();
  return route.abort('blockedbyclient');
 });
 await page.routeWebSocket('**/*', ws=>ws.close());
 await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true});
 await page.goto('/main/feed');
 await waitForAppReady(page,'.main-feed-section.is-phone-feed');
}
const comments = (page: Page) => page.locator('.main-media-tile-comments.is-open');
async function openComments(page:Page) {
 await page.locator('.main-media-tile').first().getByRole('button',{name:/^\d+ comments?$/}).click({timeout:10000});
 await expect(comments(page)).toBeVisible();
 return comments(page).locator('textarea').first();
}
test('R7 reproduces composition Enter submission in actual React UI',async({page},info)=>{
 const posts:any[]=[];
 await prepare(page);
 await page.route('**/rora/main/feed/posts/*/interactions', r=>r.fulfill({json:{interactions:[]}}));
 await page.route('**/rora/main/feed/posts/*/interaction',async r=>{
  posts.push(r.request().postDataJSON());
  await r.fulfill({json:{comment:{id:'review-ime',text:'composition draft',userId:1001,username:'visual_user'}}});
 });
 const input=await openComments(page);
 await input.fill('composition draft');
 await input.dispatchEvent('compositionstart',{data:''});
 await input.dispatchEvent('keydown',{key:'Enter',code:'Enter',keyCode:229,isComposing:true,bubbles:true,cancelable:true});
 await expect.poll(()=>posts.length).toBe(1);
 await info.attach('observation',{body:JSON.stringify({defect:'IME_COMPOSITION_SUBMITS',posts,network:'All application endpoints mocked; no production traffic'}),contentType:'application/json'});
});
test('R7 reproduces late GET erasing accepted comment in actual React UI',async({page},info)=>{
 await prepare(page);
 let release!:()=>void;
 const hold=new Promise<void>(r=>release=r);
 let reads=0, posts=0;
 await page.route('**/rora/main/feed/posts/*/interactions',async r=>{reads++;await hold;await r.fulfill({json:{interactions:[]}});});
 await page.route('**/rora/main/feed/posts/*/interaction',async r=>{
  posts++; await r.fulfill({json:{comment:{id:'review-new',text:'accepted newer comment',userId:1001,username:'visual_user'}}});
 });
 const input=await openComments(page);
 await expect.poll(()=>reads).toBeGreaterThan(0);
 await input.fill('accepted newer comment');
 await input.press('Enter');
 await expect.poll(()=>posts).toBe(1);
 await expect(input).toHaveValue('');
 release();
 await expect(comments(page).getByText('No comments yet.',{exact:true})).toBeVisible();
 await expect(comments(page).getByText('accepted newer comment',{exact:true})).toHaveCount(0);
 await info.attach('observation',{body:JSON.stringify({defect:'LATE_GET_ERASES_ACCEPTED_COMMENT',posts,reads,submissionAcknowledgedByClearedDraft:true}),contentType:'application/json'});
});
test('R7 iPhone-sized search and inbox gesture targets and cancellation',async({page},info)=>{
 await prepare(page);
 await page.getByRole('button',{name:'Open Search users',exact:true}).click();
 const search=page.locator('.main-mobile-search-sheet');
 await expect(search).toBeVisible();
 const searchHandle=search.locator('.main-mobile-sheet-handle');
 const before=await searchHandle.evaluate(n=>({box:n.getBoundingClientRect().toJSON(),touchAction:getComputedStyle(n).touchAction}));
 await searchHandle.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:195,clientY:220}]});
 await searchHandle.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:195,clientY:180}]});
 await searchHandle.dispatchEvent('touchcancel',{touches:[]});
 await expect(search).not.toHaveClass(/is-closing/);
 await page.keyboard.press('Escape');
 await expect(search).toHaveCount(0);
 await page.getByRole('button',{name:'Open inbox',exact:true}).click();
 const inbox=page.locator('.main-inbox-overlay.is-mobile-sheet');
 await expect(inbox).toHaveClass(/is-visible/);
 const handle=inbox.locator('.main-inbox-mobile-swipe-handle');
 const metrics=await handle.evaluate(n=>({box:n.getBoundingClientRect().toJSON(),touchAction:getComputedStyle(n).touchAction}));
 expect(metrics.box.height).toBe(4);
 await handle.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:195,clientY:220}]});
 await handle.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:195,clientY:180}]});
 await handle.dispatchEvent('touchcancel',{touches:[]});
 await expect(inbox).toHaveClass(/is-visible/);
 await info.attach('observation',{body:JSON.stringify({searchHandle:before,inboxHandle:metrics,cancellation:'Both remain open after synthetic touchcancel; not trusted WKWebView gesture proof'}),contentType:'application/json'});
});
test('R7 nested search scroller upward drag closes outer sheet',async({page},info)=>{
 await prepare(page);
 await page.route('**/rora/main/users/search**',r=>r.fulfill({json:{users:Array.from({length:12},(_,i)=>({id:3000+i,username:`review${i}`,name:`Review ${i}`,profileVisibility:'public'}))}}));
 await page.getByRole('button',{name:'Open Search users',exact:true}).click();
 const sheet=page.locator('.main-mobile-search-sheet');
 await sheet.getByRole('textbox',{name:'Search users',exact:true}).fill('review');
 await expect(sheet.locator('.main-mobile-search-user-row')).toHaveCount(12);
 const results=sheet.locator('.main-mobile-search-results');
 const before=await results.evaluate(n=>{
  n.scrollTop=32;
  const parent=n.closest('.main-mobile-sheet-body')!;
  return {scrollTop:n.scrollTop,clientHeight:n.clientHeight,scrollHeight:n.scrollHeight,outerClientHeight:parent.clientHeight,outerScrollHeight:parent.scrollHeight};
 });
 expect(before.scrollHeight-before.clientHeight).toBeGreaterThan(before.scrollTop+100);
 await results.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:195,clientY:220}],bubbles:true});
 await results.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:195,clientY:100}],bubbles:true,cancelable:true});
 await results.dispatchEvent('touchend',{touches:[],changedTouches:[{identifier:1,clientX:195,clientY:100}],bubbles:true});
 await expect(sheet).toHaveCount(0);
 await info.attach('observation',{body:JSON.stringify({defect:'NESTED_SEARCH_SCROLL_DISMISSES_SHEET',before,after:'closed',input:'Synthetic touch sequence through actual native event listeners; not trusted physical scrolling'}),contentType:'application/json'});
});
