import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockAuthenticatedApi, waitForAppReady } from '/Users/josh/Projects/rora-ios-feed1-r9/rora-frontend/tests/visual/helpers';
import { nativePacket } from './fixture';
const projection=JSON.parse(fs.readFileSync(new URL('./server-recovery-fixture.json',import.meta.url),'utf8'));
test('S2 recovered response through actual R9 explicit retry: one row, zero extra root count, typed persona refresh and newer draft kept',async({page},info)=>{
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='http://127.0.0.1:4201'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return route.continue();if(u.protocol==='data:')return route.continue();return route.abort('blockedbyclient');});
 await page.routeWebSocket('**/*',ws=>ws.close());
 const packet=nativePacket();packet.content.contentId='100';packet.verse.verseId=41;packet.nav.params.verseId=41;
 await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true,feedPages:[[packet]]});
 const events:any[]=[];let committed=false;let posts=0;
 await page.route('**/rora/main/actions/main_comment/*',async route=>{
  events.push({method:'GET',url:route.request().url(),committed});
  return committed?route.fulfill({json:projection.response}):route.fulfill({status:503,json:{code:'operation_status_unavailable'}});
 });
 await page.route('**/verses/41/reader/works/100/discussion*',async route=>{
  const req=route.request();events.push({method:req.method(),url:req.url()});
  if(req.method()==='POST'){posts++;return route.fulfill({status:503,json:{code:'operation_status_unavailable'}});}
  return route.fulfill({json:{threads:committed?[{id:'90',text:'Original',parentId:null,createdAt:'2026-10-14T00:00:00Z',author:{subaccountId:'18',displayName:'Typed Reader persona'},canManage:true,replies:[]}]:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}});
 });
 await page.goto('/main/feed');await waitForAppReady(page,'.main-feed-section.is-phone-feed');
 const button=page.locator('.main-recipe-card').first().getByRole('button',{name:/comment/});const before=await button.getAttribute('aria-label');
 await button.click();const sheet=page.locator('.main-comments-sheet'),input=sheet.getByRole('textbox',{name:'Write a comment',exact:true});await expect(sheet.getByText('No comments yet.')).toBeVisible();
 await input.fill('Original');await input.press('Enter');await expect.poll(()=>posts).toBe(1);
 const retry=sheet.getByRole('button',{name:'Retry saved submission',exact:true});await expect(retry).toBeEnabled();
 await expect.poll(()=>events.filter(e=>e.method==='GET'&&e.url.includes('/actions/')).length).toBeGreaterThan(0);
 await input.fill('New separate draft');committed=true;await retry.click();
 await expect(sheet.locator('.main-pending-comment')).toHaveCount(0);await expect(sheet.getByText('Original',{exact:true})).toHaveCount(1);await expect(sheet.getByText('Typed Reader persona',{exact:true})).toBeVisible();
 await expect(input).toHaveValue('New separate draft');expect(posts).toBe(1);expect(await button.getAttribute('aria-label')).toBe(before);
 const journal=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')!).rows.filter((r:any)=>r.type==='action'));expect(journal).toHaveLength(0);
 await info.attach('reconciled-retry-observation',{body:JSON.stringify({source:projection.source,events,posts,before,after:await button.getAttribute('aria-label'),journalEntries:journal.length,canonicalRows:1,typedPersona:'Typed Reader persona',newerDraft:'New separate draft',isolation:'WebKit, mocked transport, exact service output; no live mutation/device'},null,2),contentType:'application/json'});
});
