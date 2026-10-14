import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from '/Users/josh/Projects/rora-ios-feed1-r9/rora-frontend/tests/visual/helpers';
import { nativePacket } from './fixture';
test('Native pending retry keeps IME protection and exact original operation',async({page},info)=>{
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='http://127.0.0.1:4201'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return route.continue();if(u.protocol==='data:')return route.continue();return route.abort('blockedbyclient');});
 await page.routeWebSocket('**/*',ws=>ws.close());await mockAuthenticatedApi(page,{useDefaultTabletFeed:true,usePinnedWorkbenchFixture:true,feedPages:[[nativePacket()]]});
 const events:any[]=[];let release!:()=>void;const hold=new Promise<void>(r=>release=r);let posts=0;
 await page.route('**/rora/main/actions/main_comment/*',async route=>{events.push({type:'status',url:route.request().url()});await route.fulfill({status:404,json:{code:'operation_not_found'}});});
 await page.route('**/verses/20/reader/works/reader-1/discussion*',async route=>{
  const req=route.request();if(req.method()!=='POST')return route.fulfill({json:{threads:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}});
  const body=req.postDataJSON();posts++;events.push({type:'post',body,key:req.headers()['idempotency-key']});
  if(posts===1){await hold;return route.fulfill({status:503,json:{message:'isolated uncertain response'}});}
  return route.fulfill({json:{comment:{id:'ack-id',text:body.text,parentId:body.parentId||null,createdAt:'2026-10-14T00:00:00Z',author:{subaccountId:80,displayName:'Verse Persona'},canManage:true}}});
 });
 await page.goto('/main/feed');await waitForAppReady(page,'.main-feed-section.is-phone-feed');await page.locator('.main-recipe-card').first().getByRole('button',{name:/comment/}).click();const sheet=page.locator('.main-comments-sheet'),input=sheet.getByRole('textbox',{name:'Write a comment',exact:true});await expect(sheet.getByText('No comments yet.')).toBeVisible();
 await input.fill('Original native draft');await input.dispatchEvent('compositionstart',{data:'draft'});await input.press('Enter');expect(posts).toBe(0);await input.dispatchEvent('compositionend',{data:'draft'});await page.waitForTimeout(80);await input.press('Enter');await expect.poll(()=>posts).toBe(1);
 const pending=await sheet.locator('.main-pending-comment').evaluate(n=>({opacity:getComputedStyle(n).opacity,font:getComputedStyle(n.querySelector('p')!).font,text:n.querySelector('p')!.textContent,inlineButtons:n.querySelectorAll('button').length,ariaBusy:n.getAttribute('aria-busy')}));
 await input.fill('New separate draft');release();const retry=sheet.getByRole('button',{name:'Retry saved submission',exact:true});await expect(retry).toBeVisible();await expect(retry).toBeEnabled();
 const journalBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')!).rows.filter((r:any)=>r.type==='action').map((r:any)=>({key:r.key,id:r.value.id,state:r.value.state,fields:r.value.snapshot.fields})));
 const unknown=await sheet.locator('.main-pending-comment').evaluate(n=>({text:n.textContent,classes:n.className,inlineButtons:n.querySelectorAll('button').length}));
 await retry.click();await expect.poll(()=>posts).toBe(2);await expect(sheet.locator('.main-pending-comment')).toHaveCount(0);await expect(sheet.getByText('Verse Persona',{exact:true})).toBeVisible();await expect(sheet.getByText('Original native draft',{exact:true})).toHaveCount(1);await expect(input).toHaveValue('New separate draft');
 const sent=events.filter(e=>e.type==='post');expect(sent[1].body).toEqual(sent[0].body);expect(sent[0].key).toBe(sent[0].body.operationId);expect(sent[1].key).toBe(sent[0].key);expect(events.slice(1,events.findIndex((e,i)=>i>0&&e.type==='post')).some(e=>e.type==='status')).toBe(true);
 const ack=await sheet.locator('.rd-thread-content > p').evaluate(n=>({font:getComputedStyle(n).font,text:n.textContent}));
 await info.attach('recovery-observation',{body:JSON.stringify({events,pending,unknown,journalBefore,ack,imePreventedFirstSend:true,newerDraftPreserved:true,methods:'Isolated mocked HTTP and synthetic composition only; no live account or software keyboard'},null,2),contentType:'application/json'});
});
