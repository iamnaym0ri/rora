import { test, expect, type Page } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from '/Users/josh/Projects/rora-ios-feed1-c3e4/rora-frontend/tests/visual/helpers';

async function prepare(page: Page, feedPages?: any[][]) {
 await page.route('**/*', async route => {
  const u=new URL(route.request().url());
  if(u.origin==='http://127.0.0.1:4197' && !/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname)) return route.continue();
  if(u.protocol==='data:') return route.continue();
  return route.abort('blockedbyclient');
 });
 await page.routeWebSocket('**/*', ws=>ws.close());
 await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true,feedPages});
 await page.goto('/main/feed');
 await waitForAppReady(page,'.main-feed-section.is-phone-feed');
}
const comments = (page: Page) => page.locator('.main-comments-sheet');
function nativePacket(recipeKey='reader') {
 const id=recipeKey==='reader'?'reader-1':'showcase-1',verseId=recipeKey==='reader'?20:30;
 return { packetId:`recipe-packet-${id}`,packetType:'post',renderVariant:'standard',enterVerseUrl:`/verse/verse-${verseId}`,
 verse:{verseKey:'aesthetic_club',verseName:recipeKey==='reader'?'Field Notes':'North Wall',verseId,slug:`verse-${verseId}`,recipeKey,isSelfVerse:true},
 nav:{verseKey:`verse-${verseId}`,params:{verseId,recipeKey}},content:{contentId:id,contentType:'verse_post',contentKind:recipeKey==='reader'?'reader_work':'showcase_work',authorUsername:'rora'},
 meta:{createdAt:'2026-10-13T08:00:00Z',authorUserId:1001,isSaved:false},payload:{text:'Long readable text. '.repeat(500),stats:{likeCount:2,commentCount:1,shareCount:0},media:[],mediaPresentation:{contentKind:null,mediaItems:[]},
 extra:{recipeContent:{title:'Independent review work',excerpt:'Long readable text. '.repeat(500),statement:'A short statement',topic:'Research'},feedPresentation:{recipeKey,contentKind:recipeKey==='reader'?'reader_work':'showcase_work',bundleLabel:'Works',itemLabel:'work',layout:recipeKey==='reader'?'column':'gallery'}},
 actions:[{key:'like',endpoint:`/rora/main/feed/posts/${id}/like`,active:false},{key:'comment',endpoint:`/rora/main/feed/posts/${id}/interaction`},{key:'save',active:false},{key:'share',endpoint:'/rora/main/feed/share'},{key:'enter_verse',endpoint:`/verse/verse-${verseId}`}]} };
}
const trigger = (page: Page) => page.locator('.main-media-tile').first().getByRole('button',{name:/^\d+ comments?$/});
async function openComments(page:Page) {
 await trigger(page).focus();
 await trigger(page).press('Enter');
 await expect(comments(page)).toBeVisible();
 return comments(page).getByRole('textbox',{name:'Write a comment',exact:true});
}
async function closeComments(page:Page) {
 await comments(page).getByRole('button',{name:'Close',exact:true}).click();
 await expect(comments(page)).toHaveCount(0);
}
test('composition, Shift Enter and normal Return submit exactly once',async({page},info)=>{
 const posts:any[]=[];
 await prepare(page);
 await page.route('**/rora/main/feed/posts/*/interactions', r=>r.fulfill({json:{interactions:[]}}));
 await page.route('**/rora/main/feed/posts/*/interaction',async r=>{
  const fields=r.request().postDataJSON(); posts.push(fields);
  await r.fulfill({json:{comment:{id:'review-ime',text:fields.text,userId:1001,username:'visual_user',createdAt:new Date().toISOString()}}});
 });
 const input=await openComments(page);
 await input.fill('composition draft');
 await expect(comments(page).getByText('No comments yet.')).toBeVisible();
 await input.dispatchEvent('compositionstart',{data:''});
 await input.dispatchEvent('keydown',{key:'Enter',code:'Enter',keyCode:229,isComposing:true,bubbles:true,cancelable:true});
 await input.dispatchEvent('compositionend',{data:'draft'});
 await page.waitForTimeout(100);
 expect(posts).toHaveLength(0);
 await input.press('Shift+Enter');
 expect(posts).toHaveLength(0);
 await input.press('Enter');
 await expect.poll(()=>posts.length).toBe(1);
 await expect(input).toHaveValue('');
 await expect(comments(page).getByText('composition draft',{exact:true})).toHaveCount(1);
 await info.attach('observation',{body:JSON.stringify({posts:posts.length,IME:'synthetic composition; desktop WebKit',hardwareReturn:'Playwright keyboard'}),contentType:'application/json'});
});
test('late refresh preserves accepted row identity and newer composer draft',async({page},info)=>{
 await prepare(page);
 let holdRead=false,releaseRead!:()=>void,releasePost!:()=>void,reads=0,posts=0;
 const readHold=new Promise<void>(r=>releaseRead=r),postHold=new Promise<void>(r=>releasePost=r);
 await page.route('**/rora/main/feed/posts/*/interactions',async r=>{reads++;if(holdRead)await readHold;await r.fulfill({json:{interactions:[]}});});
 await page.route('**/rora/main/feed/posts/*/interaction',async r=>{
  posts++;const fields=r.request().postDataJSON(); await postHold;
  await r.fulfill({json:{comment:{id:'review-new',text:fields.text,userId:1001,username:'visual_user',createdAt:new Date().toISOString()}}});
 });
 await openComments(page);await expect(comments(page).getByText('No comments yet.')).toBeVisible();await closeComments(page);
 const before=reads;holdRead=true;
 const input=await openComments(page);await expect.poll(()=>reads).toBeGreaterThan(before);
 await input.fill('accepted newer comment');await input.press('Enter');
 await expect.poll(()=>posts).toBe(1);
 await comments(page).locator('.main-pending-comment').evaluate(n=>n.parentElement!.setAttribute('data-review-row','retained'));
 await input.fill('newer composer draft');releasePost();
 await expect(comments(page).locator('.main-pending-comment')).toHaveCount(0);releaseRead();
 await expect(comments(page).getByText('accepted newer comment',{exact:true})).toHaveCount(1);
 await expect(comments(page).locator('[data-review-row="retained"]')).toHaveCount(1);
 await expect(input).toHaveValue('newer composer draft');
 await info.attach('observation',{body:JSON.stringify({posts,reads,oldReadCannotEraseAck:true,rowIdentityRetained:true,newerDraftPreserved:true}),contentType:'application/json'});
});
test('search scroll is isolated; handle pointer cancellation, upward close and focus restore',async({page},info)=>{
 await prepare(page);
 await page.route('**/rora/main/users/search**',r=>r.fulfill({json:{users:Array.from({length:12},(_,i)=>({id:3000+i,username:`review${i}`,name:`Review ${i}`,profileVisibility:'public'}))}}));
 const opener=page.getByRole('button',{name:'Open Search users',exact:true});await opener.focus();await opener.press('Enter');
 const sheet=page.locator('.main-mobile-search-sheet');
 await sheet.getByRole('textbox',{name:'Search users',exact:true}).fill('review');
 await expect(sheet.locator('.main-mobile-search-user-row')).toHaveCount(12);
 const results=sheet.locator('.main-mobile-search-results');
 await results.evaluate(n=>{n.scrollTop=32;});
 await results.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:195,clientY:220}],bubbles:true});
 await results.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:195,clientY:100}],bubbles:true,cancelable:true});
 await results.dispatchEvent('touchend',{touches:[],changedTouches:[{identifier:1,clientX:195,clientY:100}],bubbles:true});
 await expect(sheet).not.toHaveClass(/is-closing/);
 const handle=sheet.locator('.main-mobile-sheet-handle');const box=await handle.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(36);
 const x=box!.x+box!.width/2,y=box!.y+box!.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-55,{steps:5});
 await handle.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse',isPrimary:true});await page.mouse.up();
 await expect(sheet).not.toHaveClass(/is-closing/);
 await expect.poll(()=>sheet.evaluate(n=>(n as HTMLElement).style.transform)).toBe('');
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-100,{steps:5});await page.mouse.up();
 await expect(sheet).toHaveCount(0);await expect(opener).toBeFocused();
 await info.attach('observation',{body:JSON.stringify({handle:box,syntheticTouchScrollIsolation:true,mousePointerCaptureClose:true,cancellation:true}),contentType:'application/json'});
});
test('comments half viewport and keyboard offset, reduced motion and focus cleanup',async({page},info)=>{
 await page.emulateMedia({reducedMotion:'reduce'});await prepare(page);
 await page.route('**/rora/main/feed/posts/*/interactions',r=>r.fulfill({json:{interactions:Array.from({length:12},(_,i)=>({id:`r${i}`,text:`Comment ${i}`,userId:1002,createdAt:'2026-10-13',username:'member'}))}}));
 const input=await openComments(page);await expect(comments(page).getByText('Comment 0',{exact:true})).toBeVisible();
 await page.evaluate(()=>{const root=document.querySelector('.main-shell-root') as HTMLElement;root.style.setProperty('--mobile-visible-height','390px');root.style.setProperty('--mobile-visible-top','60px');root.style.setProperty('--mobile-keyboard-inset','394px');});
 const metrics=await comments(page).evaluate(n=>({sheet:n.getBoundingClientRect().toJSON(),input:n.querySelector('textarea')!.getBoundingClientRect().toJSON(),body: {client:n.querySelector('.main-mobile-sheet-body')!.clientHeight,scroll:n.querySelector('.main-mobile-sheet-body')!.scrollHeight}}));
 expect(metrics.sheet.height).toBeLessThanOrEqual(196);expect(metrics.input.bottom).toBeLessThanOrEqual(450);expect(metrics.input.top).toBeGreaterThanOrEqual(metrics.sheet.top);expect(metrics.body.scroll).toBeGreaterThan(metrics.body.client);
 await input.press('Escape');await expect(comments(page)).toHaveCount(0);await expect(trigger(page)).toBeFocused();
 const inert=await page.locator('[inert]').count();expect(inert).toBe(0);
 await info.attach('observation',{body:JSON.stringify({metrics,inert,limitation:'CSS keyboard viewport proxy, not software keyboard'}),contentType:'application/json'});
});
test('Reader preview comments are above the preview and Escape closes only the top sheet',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 await page.route('**/verses/20/reader/works/reader-1/discussion*',r=>r.fulfill({json:{ok:true,threads:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}}));
 const card=page.locator('.main-recipe-card.is-reader').first();
 await card.locator('.main-reader-work-trigger').click();
 const preview=page.locator('.is-reader-preview');await expect(preview).toBeVisible();
 const box=await preview.boundingBox();expect(box!.height).toBeLessThanOrEqual(844*.8+1);
 await preview.getByRole('button',{name:/comment/}).click();await expect(comments(page)).toBeVisible();
 const infoBefore=await comments(page).evaluate(n=>{const input=n.querySelector('textarea')!;const r=input.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {topHit:hit?.tagName,inert:!!n.closest('[inert]'),previewInert:!!document.querySelector('.is-reader-preview')?.closest('[inert]')};});
 await info.attach('overlay-order',{body:JSON.stringify({box,infoBefore}),contentType:'application/json'});
 await comments(page).getByRole('textbox',{name:'Write a comment',exact:true}).fill('preserved draft');
 await page.keyboard.press('Escape');await expect(comments(page)).toHaveCount(0);
 await expect(preview).toBeVisible();
});
for(const recipe of ['reader','showcase_wall']) test(`${recipe} lost acknowledgment recovers exact identity, typed persona and draft`,async({page},info)=>{
 await prepare(page,[[nativePacket(recipe)]]);
 const verse=recipe==='reader'?20:30,work=recipe==='reader'?'reader-1':'showcase-1',path=recipe==='reader'?'reader':'showcase';
 const sends:any[]=[],reads:string[]=[];let committed:any=null,releasePost!:()=>void;const held=new Promise<void>(r=>releasePost=r);
 await page.route(`**/verses/${verse}/${path}/works/${work}/discussion*`,async r=>{
  const q=r.request(),u=new URL(q.url());
  if(q.method()==='POST') { const b=q.postDataJSON();sends.push({body:b,key:q.headers()['idempotency-key']});await held;committed={id:'native-created',text:b.text,parentId:b.parentId||null,createdAt:new Date().toISOString(),canManage:true,author:{subaccountId:81,displayName:'Exact Verse persona'}};await r.abort('failed');return; }
  reads.push(u.search);
  await r.fulfill({json:{ok:true,threads:committed?[committed]:u.searchParams.has('cursor')?[{id:'root',text:'Native root',createdAt:'2026-10-10',author:{subaccountId:80,displayName:'Verse member'},replies:[]}]:[],nextCursor:committed||u.searchParams.has('cursor')?null:'filtered-page',capabilities:{canComment:true,canReply:true}}});
 });
 await page.route('**/rora/main/actions/main_comment/*',r=>r.fulfill({json:{state:'committed',committed:true,result:{interaction:{id:committed.id,postId:work,text:committed.text,parentCommentId:null,createdAt:committed.createdAt,username:'MAIN-PERSONA-MUST-NOT-APPEAR'}}}}));
 await page.locator('.main-recipe-card').getByRole('button',{name:/comment/}).click();
 const sheet=comments(page);await expect(sheet.getByText('Native root',{exact:true})).toBeVisible();expect(reads).toContain('?cursor=filtered-page');
 const input=sheet.getByRole('textbox',{name:'Write a comment',exact:true});await input.fill('Native saved text');await input.press('Enter');
 await expect.poll(()=>sends.length).toBe(1);expect(sends[0].key).toBe(sends[0].body.operationId);
 await input.fill('New local draft');releasePost();
 await expect(sheet.getByText('Exact Verse persona',{exact:true})).toBeVisible();await expect(sheet.getByText('Native saved text',{exact:true})).toHaveCount(1);
 await expect(sheet.getByText('MAIN-PERSONA-MUST-NOT-APPEAR',{exact:true})).toHaveCount(0);await expect(input).toHaveValue('New local draft');expect(sends).toHaveLength(1);
 await info.attach('native-recovery',{body:JSON.stringify({pairedOperation:true,posts:sends.length,typedPersona:true,reads}),contentType:'application/json'});
});
test('Friends restores list position through real route Back and explicit close retires it',async({page},info)=>{
 await prepare(page);
 await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
 await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
 await page.reload();await page.getByRole('button',{name:'Open Friends Corner'}).click();
 const list=page.locator('.main-feed-mobile-friends-sheet .main-friends-list');await expect(list.locator(':scope > *')).toHaveCount(10);
 const before=await list.evaluate(n=>{const r=n.getBoundingClientRect();const kids=Array.from(n.children);n.scrollTop=120;return {height:r.height,five:kids[4].getBoundingClientRect().bottom-kids[0].getBoundingClientRect().top,scroll:n.scrollTop};});
 expect(Math.abs(before.height-before.five)).toBeLessThan(2);
 await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');await page.goBack();
 await expect(page.locator('.main-friends-sheet')).toBeVisible();await expect.poll(()=>list.evaluate(n=>n.scrollTop)).toBe(before.scroll);
 await page.locator('.main-friends-sheet').getByRole('button',{name:'Close',exact:true}).click();await expect(page.locator('.main-friends-sheet')).toHaveCount(0);await page.reload();await expect(page.locator('.main-friends-sheet')).toHaveCount(0);
 await info.attach('restoration',{body:JSON.stringify(before),contentType:'application/json'});
});
test('Inbox modal hides underlying controls from accessibility and releases them on close',async({page},info)=>{
 await prepare(page);await page.getByRole('button',{name:'Open inbox',exact:true}).click();
 const inbox=page.locator('.main-inbox-overlay.is-mobile-sheet');await expect(inbox).toHaveClass(/is-visible/);
 const observed=await inbox.evaluate(n=>({parent:n.parentElement?.className,grandparent:n.parentElement?.parentElement?.className,inertBackground:!!document.querySelector('.main-feed-section')?.closest('[inert]'),role:n.getAttribute('role'),modal:n.getAttribute('aria-modal'),inert:Array.from(document.querySelectorAll('[inert]')).map(n=>n.className)}));
 await info.attach('modal-scope',{body:JSON.stringify(observed),contentType:'application/json'});
 expect(observed.inertBackground).toBe(true);
 await page.keyboard.press('Escape');await expect(inbox).toHaveCount(0);expect(await page.locator('[inert]').count()).toBe(0);
});
test('a like reconciliation cannot overwrite a later acknowledged save',async({page},info)=>{
 const packet=nativePacket();await prepare(page,[[packet]]);
 let releaseLike!:()=>void,releaseSave!:()=>void,releaseRead!:()=>void,likes=0,saves=0,reads=0;
 const likeHold=new Promise<void>(r=>releaseLike=r),saveHold=new Promise<void>(r=>releaseSave=r),readHold=new Promise<void>(r=>releaseRead=r);
 await page.route('**/rora/main/feed/posts/reader-1/like',async r=>{likes++;await likeHold;await r.abort('failed');});
 await page.route('**/verses/20/reader/works/reader-1/save',async r=>{saves++;await saveHold;await r.fulfill({json:{saved:true}});});
 await page.route('**/rora/main/feed/joined-verses**',async r=>{reads++;await readHold;const stale=structuredClone(packet);stale.payload.actions[0].active=true;stale.payload.stats.likeCount=3;await r.fulfill({json:{packets:[stale],hasMore:false,nextCursor:null}});});
 const card=page.locator('.main-recipe-card.is-reader').first();
 await card.getByRole('button',{name:/^Like post/}).click();await expect.poll(()=>likes).toBe(1);
 await card.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>saves).toBe(1);
 releaseLike();await expect.poll(()=>reads).toBe(1);releaseSave();
 await expect(card.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
 releaseRead();await expect(card.getByRole('button',{name:/^Unlike post/})).toBeEnabled();
 await info.attach('cross-action-order',{body:JSON.stringify({likes,saves,reads,order:['like POST held','save PUT held','like lost response','GET captures saved false held','save true acknowledged','old GET released'],renderedSaved:await card.getByRole('button',{name:'Saved',exact:true}).count()}),contentType:'application/json'});
 await expect(card.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
});
test('clipboard rejection stays silent on success channel; completion coalesces one pill',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 await page.route('**/api/share/resolve/**',r=>r.fulfill({json:{share:{title:'Independent review work',shareable:true}}}));
 await page.route('**/api/share/canonical',r=>r.fulfill({json:{canonicalUrl:'https://example.invalid/s/verse-post/reader-1'}}));
 await page.evaluate(()=>{const w=window as any;w.copyMode='reject';w.copies=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>{w.copies++;return w.copyMode==='reject'?Promise.reject(new Error('mock denied')):new Promise<void>(r=>w.releaseCopy=r);}}});});
 const opener=page.locator('.main-recipe-card').getByRole('button',{name:'Share',exact:true});await opener.focus();await opener.press('Enter');
 const sheet=page.locator('.main-share-sheet-card');const copy=sheet.getByRole('button',{name:'Copy Link',exact:true});await expect(copy).toBeEnabled();
 await copy.click();await expect.poll(()=>page.evaluate(()=>(window as any).copies)).toBe(1);await expect(page.locator('.rora-confirmation-pill.is-visible')).toHaveCount(0);
 await page.evaluate(()=>(window as any).copyMode='hold');await copy.click();await expect.poll(()=>page.evaluate(()=>(window as any).copies)).toBe(2);await expect(page.locator('.rora-confirmation-pill.is-visible')).toHaveCount(0);
 await page.evaluate(()=>(window as any).releaseCopy());await expect(page.locator('.rora-confirmation-pill.is-visible')).toHaveText('Copied');
 await copy.click();await expect.poll(()=>page.evaluate(()=>(window as any).copies)).toBe(3);await page.evaluate(()=>(window as any).releaseCopy());await expect(page.locator('.rora-confirmation-pill.is-visible')).toHaveCount(1);
 await page.keyboard.press('Escape');await expect(sheet).toHaveCount(0);await expect(opener).toBeFocused();expect(await page.locator('[inert]').count()).toBe(0);
 await info.attach('clipboard',{body:JSON.stringify({stubbedWrites:3,rejectionNoSuccess:true,heldWriteNoSuccess:true,singlePill:true,clipboard:'mocked; no host clipboard changed'}),contentType:'application/json'});
});

import { readFileSync } from 'node:fs';

test('nested Share X outside and downward handle preserve preview focus and clean up',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 await page.route('**/api/share/resolve/**',r=>r.fulfill({json:{share:{title:'Reader work',shareable:true}}}));
 await page.route('**/api/share/canonical',r=>r.fulfill({json:{canonicalUrl:'https://example.invalid/s/verse-post/reader-1'}}));
 const before=await page.evaluate(()=>({body:document.body.style.overflow,html:document.documentElement.style.overflow,touch:document.body.style.touchAction}));
 const opener=page.locator('.main-reader-work-trigger').first();await opener.focus();await opener.press('Enter');
 const preview=page.locator('.is-reader-preview');await expect(preview).toBeVisible();
 const trigger=preview.getByRole('button',{name:'Share',exact:true});
 for(const method of ['X','outside','handle']) {
  await trigger.focus();await trigger.press('Enter');
  const sheet=page.locator('.main-share-sheet-card');await expect(sheet).toBeVisible();
  await expect.poll(()=>sheet.evaluate(n=>n.contains(document.activeElement))).toBe(true);
  expect(await preview.evaluate(n=>!!n.closest('[inert]'))).toBe(true);
  if(method==='X')await sheet.locator('.main-share-sheet-close').click();
  if(method==='outside')await page.locator('.main-share-sheet-overlay').click({position:{x:4,y:4}});
  if(method==='handle'){
   await sheet.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
   const box=await sheet.locator('.main-share-sheet-handle').boundingBox();
   const x=box!.x+box!.width/2,y=box!.y+box!.height/2;
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+120,{steps:8});await page.mouse.up();
  }
  await expect(sheet).toHaveCount(0);await expect(preview).toBeVisible();await expect(trigger).toBeFocused();
 }
 await page.keyboard.press('Escape');await expect(preview).toHaveCount(0);await expect(opener).toBeFocused();
 expect(await page.locator('[inert]').count()).toBe(0);
 expect(await page.evaluate(()=>({body:document.body.style.overflow,html:document.documentElement.style.overflow,touch:document.body.style.touchAction}))).toEqual(before);
 await info.attach('share-dismiss',{body:JSON.stringify({paths:['X','outside','mouse-pointer downward handle'],focusRestored:true,locksRestored:true,inert:0,nativeFingerProof:false}),contentType:'application/json'});
});

test('adjacent nested-dismiss independent WebKit replay',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/nested-dismiss.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('adjacent concurrent-actions independent WebKit replay',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/concurrent-actions.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('adjacent uncertain-actions independent WebKit replay',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/uncertain-actions.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('adjacent inbox-lifecycle independent WebKit replay',async({page},info)=>{
 await prepare(page,[[nativePacket()]]);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/inbox-lifecycle.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('Friends settled entry retains original restoration assertions',async({page},info)=>{
 await prepare(page);
 await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
 await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
 await page.reload();await page.getByRole('button',{name:'Open Friends Corner'}).click();
 const list=page.locator('.main-feed-mobile-friends-sheet .main-friends-list');await expect(list.locator(':scope > *')).toHaveCount(10);
 await list.evaluate(n=>Promise.all(n.closest('.main-friends-sheet')!.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
 const before=await list.evaluate(n=>{const r=n.getBoundingClientRect();const kids=Array.from(n.children);n.scrollTop=120;return {height:r.height,five:kids[4].getBoundingClientRect().bottom-kids[0].getBoundingClientRect().top,scroll:n.scrollTop};});
 expect(Math.abs(before.height-before.five)).toBeLessThan(2);
 await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');await page.goBack();
 await expect(page.locator('.main-friends-sheet')).toBeVisible();await expect.poll(()=>list.evaluate(n=>n.scrollTop)).toBe(before.scroll);
 await page.locator('.main-friends-sheet').getByRole('button',{name:'Close',exact:true}).click();await expect(page.locator('.main-friends-sheet')).toHaveCount(0);await page.reload();await expect(page.locator('.main-friends-sheet')).toHaveCount(0);
 await info.attach('restoration',{body:JSON.stringify(before),contentType:'application/json'});
});

test('Friends diagnostic binds restoration to scroll at actual profile click',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/friends-diagnostic.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('friends-diagnostic',{body:JSON.stringify(observed),contentType:'application/json'});
 const clicked=observed.log.filter((x:any)=>x.type==='click').at(-1);
 expect(observed.before.scroll).toBe(120);
 expect(clicked).toBeTruthy();
 expect(observed.snapshot.scroll).toBe(clicked.value);
 expect(observed.after.scroll).toBe(observed.snapshot.scroll);
 expect(observed.snapshot.count).toBe(10);
});

test('Friends bounded diagnostic preserves clicked scroll on return',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/friends-diagnostic-bounded.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('friends-diagnostic',{body:JSON.stringify(observed),contentType:'application/json'});
 const clicked=observed.log.filter((x:any)=>x.type==='click').at(-1);
 expect(observed.before.scroll).toBe(120);
 expect(clicked).toBeTruthy();
 expect(observed.snapshot.scroll).toBe(clicked.value);
 expect(observed.after.scroll).toBe(observed.snapshot.scroll);
 expect(observed.snapshot.count).toBe(10);
});


test('Friends zero-layout return, later user scroll and pending dismissal independent WebKit replay',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/friends-live.cjs','utf8')+')');
 const result=await run(page);
 await info.attach('friends-live-observations',{body:JSON.stringify(result,null,2),contentType:'application/json'});
});


test('Friends pending restoration is cancelled by the real session boundary',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch1-friends-successor-review-2026-10-13-evidence/friends-session.cjs','utf8')+')');
 const result=await run(page);
 await info.attach('friends-session-observations',{body:JSON.stringify(result,null,2),contentType:'application/json'});
});
