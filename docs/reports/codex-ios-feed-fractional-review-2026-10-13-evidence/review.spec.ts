import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockAuthenticatedApi, waitForAppReady } from '/Users/josh/Projects/rora-ios-feed1-c87a/rora-frontend/tests/visual/helpers';
async function prepare(page: Page, feedPages?: any[][]) {
 await page.route('**/*', async route => {
  const u=new URL(route.request().url());
  if(u.origin==='http://127.0.0.1:4198' && !/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname)) return route.continue();
  if(u.protocol==='data:') return route.continue();
  return route.abort('blockedbyclient');
 });
 await page.routeWebSocket('**/*', ws=>ws.close());
 await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true,feedPages});
 await page.goto('/main/feed');
 await waitForAppReady(page,'.main-feed-section.is-phone-feed');
}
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


test('Friends zero-layout, live focus, user scroll and pending dismissal',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-fractional-review-2026-10-13-evidence/friends-live.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('Friends pending target retires at real mocked-session boundary',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-fractional-review-2026-10-13-evidence/friends-session.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('observation',{body:JSON.stringify(observed),contentType:'application/json'});
});

test('WebKit actual readback of recorded Android fractional target',async({page},info)=>{
 await prepare(page);
 const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-fractional-review-2026-10-13-evidence/fractional-webkit-readback.cjs','utf8')+')');
 const observed=await run(page);
 await info.attach('fractional-readback',{body:JSON.stringify(observed),contentType:'application/json'});
});
