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
test.use({browserName:'chromium'});
 test('original Android real-layout fixture on exact successor',async({page},info)=>{
  await prepare(page);
  const run=eval('('+readFileSync('/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-fractional-review-2026-10-13-evidence/fractional-chromium.cjs','utf8')+')');
  const observed=await run(page);
  await info.attach('fractional-browser',{body:JSON.stringify(observed),contentType:'application/json'});
 });
