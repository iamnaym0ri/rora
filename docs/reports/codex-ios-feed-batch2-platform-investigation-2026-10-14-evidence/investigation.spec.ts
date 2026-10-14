import { test, expect, type Page } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from '/Users/josh/Projects/rora-ios-feed1-r9/rora-frontend/tests/visual/helpers';
import { nativePacket } from './fixture';

async function prepare(page:Page, packets?:any[], friends=10) {
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin==='http://127.0.0.1:4201'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return route.continue();
  if(u.protocol==='data:')return route.continue();
  return route.abort('blockedbyclient');
 });
 await page.routeWebSocket('**/*',ws=>ws.close());
 await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true,feedPages:packets?[packets]:undefined});
 await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:friends},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
 await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
 await page.goto('/main/feed');await waitForAppReady(page,'.main-feed-section.is-phone-feed');
}
const sheet=(page:Page)=>page.locator('.main-comments-sheet');
async function settle(node:any){await node.evaluate((n:HTMLElement)=>Promise.all(n.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));await node.page().waitForTimeout(350);}
async function openComments(page:Page,native=false){
 const trigger=native?page.locator('.main-recipe-card').first().getByRole('button',{name:/comment/}):page.locator('.main-media-tile').first().getByRole('button',{name:/^\d+ comments?$/});
 await trigger.focus();await trigger.press('Enter');await expect(sheet(page)).toBeVisible();await settle(sheet(page));return sheet(page).getByRole('textbox',{name:'Write a comment',exact:true});
}
async function record(info:any,name:string,value:any){await info.attach(name,{body:JSON.stringify(value,null,2),contentType:'application/json'});}

for(const count of [1,5,6])test(`Friends ${count} rows follow static-through-five boundary`,async({page},info)=>{
 await prepare(page,undefined,count);await page.getByRole('button',{name:'Open Friends Corner'}).click();
 const list=page.locator('.main-friends-sheet .main-friends-list');await expect(list.locator(':scope > *')).toHaveCount(count);await settle(page.locator('.main-friends-sheet'));
 const m=await list.evaluate(n=>{const s=getComputedStyle(n);const first=n.children[0].getBoundingClientRect(),last=n.children[n.children.length-1].getBoundingClientRect();n.scrollTop=10000;return {count:n.children.length,client:n.clientHeight,scroll:n.scrollHeight,actualMax:n.scrollTop,padding:[s.paddingTop,s.paddingBottom],gap:s.gap,overflow:s.overflowY,firstToLast:last.bottom-first.top};});
 await record(info,'friends-layout',m);
 if(count<=5)expect(m.actualMax,'Static list must not have even a residual scroll range').toBe(0);else expect(m.actualMax).toBeGreaterThan(0);
});

test('Friends post-profile close restores a live Feed trigger',async({page},info)=>{
 await prepare(page);const opener=page.getByRole('button',{name:'Open Friends Corner'});
 await opener.focus();await opener.press('Enter');let s=page.locator('.main-friends-sheet');await settle(s);
 await s.getByRole('button',{name:'Close',exact:true}).click();await expect(s).toHaveCount(0);await expect(opener).toBeFocused();
 await opener.press('Enter');await settle(s);const list=s.locator('.main-friends-list');await list.evaluate(n=>n.scrollTop=120);
 await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');await page.waitForTimeout(300);await page.goBack();
 await expect(s).toBeVisible();await settle(s);const restored=await list.evaluate(n=>n.scrollTop);expect(restored).toBe(120);
 await s.getByRole('button',{name:'Close',exact:true}).click();await expect(s).toHaveCount(0);await page.waitForTimeout(100);
 const focus=await page.evaluate(()=>({tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label'),inert:document.querySelectorAll('[inert]').length,liveTrigger:!!document.querySelector('[aria-label="Open Friends Corner"]')?.isConnected}));
 await record(info,'focus-return',{directOpenClosePass:true,restored,focus});await expect(opener).toBeFocused();
});

test('Search isolates result scroll and resets interrupted grip drag',async({page},info)=>{
 await prepare(page);await page.route('**/rora/main/users/search**',r=>r.fulfill({json:{users:Array.from({length:12},(_,i)=>({id:3000+i,username:`review${i}`,name:`Review ${i}`,profileVisibility:'public'}))}}));
 const opener=page.getByRole('button',{name:'Open Search users',exact:true});await opener.focus();await opener.press('Enter');const s=page.locator('.main-mobile-search-sheet');
 await s.getByRole('textbox',{name:'Search users',exact:true}).fill('review');await expect(s.locator('.main-mobile-search-user-row')).toHaveCount(12);await settle(s);
 const results=s.locator('.main-mobile-search-results');await results.evaluate(n=>n.scrollTop=32);await results.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:190,clientY:140}],bubbles:true,cancelable:true});await expect(s).not.toHaveClass(/is-closing/);
 const handle=s.locator('.main-mobile-sheet-handle'),box=await handle.boundingBox();const x=box!.x+box!.width/2,y=box!.y+box!.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-40,{steps:5});await handle.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse',isPrimary:true});await page.mouse.up();
 const cancelled=await s.evaluate(n=>({transform:(n as HTMLElement).style.transform,transition:(n as HTMLElement).style.transition,animation:(n as HTMLElement).style.animation,computedAnimation:getComputedStyle(n).animationName}));
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-30,{steps:4});await page.waitForTimeout(180);await page.mouse.up();
 const slow30Closes=await s.count()===0;
 await record(info,'search-grip',{box,cancelled,slow30Closes,resultScrollDidNotDismiss:true,method:'Playwright WebKit mouse capture and synthetic cancellation; not native finger proof'});
 expect(cancelled.transform).toBe('');expect(cancelled.transition).toBe('');expect(cancelled.animation,'Cancellation must release its inline animation override').toBe('');
});

test('Comments keyboard layout does not keep home-indicator padding above keyboard',async({page},info)=>{
 await prepare(page);await page.route('**/rora/main/feed/posts/*/interactions',r=>r.fulfill({json:{interactions:[]}}));await openComments(page);
 await page.evaluate(()=>{const root=document.querySelector('.main-shell-root') as HTMLElement;root.style.setProperty('--mobile-safe-bottom','34px');Object.defineProperty(window.visualViewport,'height',{configurable:true,get:()=>510});Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,get:()=>0});window.visualViewport!.dispatchEvent(new Event('resize'));});
 await page.waitForTimeout(150);
 const m=await sheet(page).evaluate(n=>{const s=getComputedStyle(n);const r=n.getBoundingClientRect(),c=n.querySelector('textarea')!.getBoundingClientRect(),root=n.closest('.main-shell-root')!;return {sheet:r.toJSON(),composer:c.toJSON(),paddingBottom:s.paddingBottom,visibleHeight:s.getPropertyValue('--mobile-visible-height'),visibleTop:s.getPropertyValue('--mobile-visible-top'),inset:s.getPropertyValue('--mobile-keyboard-inset'),keyboard:root.getAttribute('data-mobile-keyboard'),gapAboveKeyboard:510-c.bottom};});
 await record(info,'keyboard-proxy',{...m,method:'Mocked visualViewport at scale1 and 34px safe area; desktop WebKit, not physical keyboard'});
 expect(m.keyboard).toBe('open');expect(parseFloat(m.paddingBottom),'Keyboard-open composer keeps only its ordinary breathing space, not 34px safe area').toBeLessThanOrEqual(12);
});

test('Comments exposes half/full detents and returns cleanly after nested Back',async({page},info)=>{
 await prepare(page,[nativePacket()]);await page.route('**/verses/20/reader/works/reader-1/discussion*',r=>r.fulfill({json:{threads:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}}));
 const opener=page.locator('.main-reader-work-trigger').first();await opener.focus();await opener.press('Enter');const preview=page.locator('.is-reader-preview');await expect(preview).toBeVisible();
 const trigger=preview.getByRole('button',{name:/comment/});await trigger.focus();await trigger.press('Enter');await settle(sheet(page));
 const before=await sheet(page).evaluate(n=>({expandable:n.classList.contains('is-expandable'),detent:n.getAttribute('data-sheet-expanded'),height:n.getBoundingClientRect().height,previewInert:!!document.querySelector('.is-reader-preview')?.closest('[inert]')}));
 await page.keyboard.press('Escape');await expect(sheet(page)).toHaveCount(0);await expect(preview).toBeVisible();await expect(trigger).toBeFocused();await page.keyboard.press('Escape');await expect(preview).toHaveCount(0);await expect(opener).toBeFocused();
 await record(info,'comments-detent',{before,nestedEscapeFocusPass:true,finalInert:await page.locator('[inert]').count()});expect(before.expandable).toBe(true);
});

test('Reader fonts are available, persona avatar is rendered, footer stays on one row',async({page},info)=>{
 const packet=nativePacket();await prepare(page,[packet]);
 const avatar='data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>';
 await page.route('**/verses/20/reader/works/reader-1/discussion*',r=>r.fulfill({json:{threads:[{id:'root',text:'Readable native body',createdAt:'2026-10-13',author:{subaccountId:80,displayName:'Verse Persona',avatar:{src:avatar}},replies:[]}],nextCursor:null,capabilities:{canComment:true,canReply:true}}}));
 const fonts=await page.evaluate(async()=>{const out:any={};for(const family of ['Spectral','Space Grotesk','Cormorant Garamond']){const faces=await document.fonts.load(`16px "${family}"`);out[family]={loaded:faces.length,statuses:faces.map(f=>f.status)};}return out;});
 await page.locator('.main-reader-work-trigger').first().click();const preview=page.locator('.is-reader-preview');await settle(preview);
 const footer=await preview.locator('.main-feed-reader-overlay-footer').evaluate(n=>{const r=n.getBoundingClientRect();const actions=n.querySelector('.main-recipe-card-actions')!.getBoundingClientRect();const enter=n.querySelector(':scope > button')!.getBoundingClientRect();const close=document.querySelector('.main-reader-preview-header button')!,svg=close.querySelector('svg')!;const b=close.getBoundingClientRect(),s=svg.getBoundingClientRect();return {box:r.toJSON(),actions:actions.toJSON(),enter:enter.toJSON(),rowVerticalOverlap:Math.min(actions.bottom,enter.bottom)-Math.max(actions.top,enter.top),closeBox:b.toJSON(),iconCenterDelta:{x:s.x+s.width/2-(b.x+b.width/2),y:s.y+s.height/2-(b.y+b.height/2)},buttons:[...n.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label')||b.textContent,rect:b.getBoundingClientRect().toJSON()}))};});
 await preview.getByRole('button',{name:/comment/}).click();await expect(sheet(page).getByText('Readable native body',{exact:true})).toBeVisible();
 const row=await sheet(page).locator('.rd-thread-content').evaluate(n=>({avatars:n.querySelectorAll('img').length,nameFont:getComputedStyle(n.querySelector('header span')!).font,bodyFont:getComputedStyle(n.querySelector('p')!).font}));
 await record(info,'reader-presentation',{fonts,footer,row,avatarWasSupplied:true});
 expect.soft(Object.values(fonts).every((v:any)=>v.loaded>0&&v.statuses.every((s:string)=>s==='loaded'))).toBe(true);
 expect.soft(row.avatars,'Native Verse persona avatar is supplied but Reader renderer must use it').toBe(1);
 expect.soft(footer.rowVerticalOverlap,'Footer actions and Enter Verse must share a row').toBeGreaterThan(0);
 expect.soft(Math.abs(footer.iconCenterDelta.x)).toBeLessThanOrEqual(1);
});
