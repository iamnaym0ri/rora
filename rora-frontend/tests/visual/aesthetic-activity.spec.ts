import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { mockAuthenticatedApi } from './helpers';
import { mockAestheticLargeScreen } from './aestheticLargeScreenMock';
import { image, OTHER_ID } from './aestheticPhonePhase7Mock';
const evidence = process.env.RORA_ACTIVITY_EVIDENCE || 'test-results/aesthetic-activity';
const avatar = { subAccId: OTHER_ID, name: 'Aurora', username: 'aurora', pfp: image('A') };
const note = (id: string, type: string, extra: object = {}) => ({ id, activity_type: type, is_read: false, created_at: '2026-11-11T01:00:00Z', payload: { actor: avatar }, ...extra });

async function prepare(page: Page, items: any[]) {
  const reads: any[] = [], responses: any[] = [], errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await mockAuthenticatedApi(page);
  await mockAestheticLargeScreen(page, { accountId: 1001 });
  await page.addInitScript(() => localStorage.setItem('rora.tutorial.dismissed','true'));
  await page.route('**/verses/activity?**', route => route.fulfill({json:{ok:true,items}}));
  await page.route('**/verses/activity/read', route => { reads.push(route.request().postDataJSON()); return route.fulfill({json:{ok:true}}); });
  await page.route('**/verses/users/follow/request/respond', route => { responses.push(route.request().postDataJSON()); return route.fulfill({json:{ok:true}}); });
  await page.route('**/verses/feed/item?**', route => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get('postId') || url.searchParams.get('id');
    return route.fulfill({ json: { ok:true,post:{id,postType:'media',createdAt:'2026-11-11T01:00:00Z',text:`Target ${id}`,media:[{url:image('Post'),type:'image'}],author:{id:OTHER_ID,username:'aurora'},likeCount:4,commentCount:1} } });
  });
  await page.goto('/verse/aesthetics/feed');
  await expect(page.locator('.af-toolbar')).toBeVisible();
  return {reads,responses,errors};
}
async function open(page: Page) {
  await page.locator('.v-nav-right [title="activity"]').click();
  await expect(page.locator('.activity-pop')).toBeVisible();
  await expect(page.locator('[data-activity-id]').first()).toBeVisible();
}
const row = (page: Page, id: string) => page.locator(`[data-activity-id="${id}"]`);

test('avatars resolve direct/nested sources, hydrate old snapshots once, and recover broken images', async ({page}) => {
  const missing = {subAccId:'9002',name:'Mira'}, broken = {subAccId:'9003',name:'Bea',pfp:'/media/activity/broken.svg'};
  const items = [
    note('direct','follow',{payload:{actor:{...avatar,pfp:'/media/activity/direct.svg'}}}),
    note('nested','follow',{payload:{actor:{subAccId:'9005',name:'Nova',profiledata:{avatar_url:'uploads/activity/nested.svg'}}}}),
    note('missing','follow',{payload:{actor:missing}}),
    note('broken','follow',{payload:{actor:broken}}),
    note('unavailable','follow',{payload:{actor:{subAccId:'9004',name:'Uma'}}}),
    note('stack','like_post',{object_type:'post',object_id:'501',payload:{actors:[avatar,missing,broken]}}),
  ];
  const calls: string[] = [];
  await prepare(page,items);
  await page.route('**/media/activity/**', route => route.request().url().endsWith('broken.svg')
    ? route.fulfill({status:404,body:''}) : route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><rect width="44" height="44" fill="#c88"/></svg>'}));
  await page.route('**/uploads/activity/**', route => route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><circle cx="22" cy="22" r="20" fill="#8ba"/></svg>'}));
  await page.route('**/verses/users/subacc/*?**', route => {
    const id=new URL(route.request().url()).pathname.split('/').at(-1)!;calls.push(id);
    return route.fulfill({json:{user:{id,profiledata:{name:id==='9002'?'Mira':id==='9004'?'Uma':'Bea',pfp:id==='9004'?null:`/media/activity/recovered-${id}.svg`}}}});
  });
  await open(page);
  for(const id of ['direct','nested','missing','broken']) {
    const img=row(page,id).locator('.activity-avatar img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(()=>img.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(row(page,'missing').locator('img')).toHaveAttribute('src',/recovered-9002/);
  await expect(row(page,'broken').locator('img')).toHaveAttribute('src',/recovered-9003/);
  await expect(row(page,'unavailable').locator('.activity-avatar-fallback')).toHaveText('U');
  await row(page,'stack').scrollIntoViewIfNeeded();
  await expect(row(page,'stack').locator('.activity-avatarMini img')).toHaveCount(3);
  expect(calls.filter(id=>id==='9002')).toHaveLength(1);
  expect(calls.filter(id=>id==='9003')).toHaveLength(1);
  expect(await row(page,'stack').locator('.activity-avatar').evaluate(el=>getComputedStyle(el).overflow)).toBe('visible');
  for (const item of items) {
    const bounds = await row(page,item.id).evaluate(el => {
      const row=el.getBoundingClientRect(), avatar=el.querySelector('.activity-avatar')!.getBoundingClientRect(), icon=el.querySelector('.activity-icon')!.getBoundingClientRect();
      return { rowTop:row.top,rowBottom:row.bottom,avatarTop:avatar.top,avatarBottom:avatar.bottom,iconBottom:icon.bottom };
    });
    expect(bounds.avatarTop).toBeGreaterThanOrEqual(bounds.rowTop);
    expect(bounds.avatarBottom).toBeLessThanOrEqual(bounds.rowBottom);
    expect(bounds.iconBottom).toBeLessThanOrEqual(bounds.rowBottom);
  }
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('.activity-list').evaluate(el=>{ el.scrollTop=0; });
  fs.mkdirSync(evidence,{recursive:true});
  await page.screenshot({path:`${evidence}/avatars.png`,animations:'disabled'});
});

test('likes, comments, replies and saves open the intended post and panel', async ({page}) => {
  test.setTimeout(90000);
  const types=['like_post','like','comment_post','comment','comment_reply','board_save'];
  // Published verse posts have numeric string IDs; UUIDs identify seed assets,
  // whose canonical viewer intentionally has no comments/saves interaction.
  const items=types.map((type,index)=>note(type,type,{object_type:'post',object_id:`501${index}`}));
  const {reads,errors}=await prepare(page,items);
  for(const item of items) {
    await open(page);
    await row(page,item.id).focus();
    const request=page.waitForRequest(req=>req.url().includes('/verses/feed/item?') && req.url().includes(item.object_id));
    await row(page,item.id).press('Enter');await request;
    await expect(page.locator('.activity-pop')).toHaveCount(0);
    await expect(page.locator('.v-postFocus-center')).toBeVisible();
    await expect(page.locator('.v-postFocus-text').first()).toContainText(`Target ${item.object_id}`);
    if(item.id.startsWith('comment')) await expect(page.locator('.v-postComments-title')).toBeVisible();
    if(item.id==='board_save') await expect(page.locator('.v-postSaves-title')).toBeVisible();
  }
  expect(reads.map(r=>r.ids[0])).toEqual(types);
  expect(reads.every(r=>r.verseId===501 && r.verseType==='aesthetics')).toBe(true);
  expect(errors).toEqual([]);
});

test('follows and follow request results open the referenced profile', async ({page}) => {
  const types=['follow','follow_user','follow_request','follow_request_result'];
  await prepare(page,types.map(type=>note(type,type,{object_type:'sub_account',object_id:OTHER_ID})));
  for(const type of types) {
    await open(page);await row(page,type).click();
    await expect(page.locator('.activity-pop')).toHaveCount(0);
    await expect(page.locator('.userDisplayReadOnly')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.v-overlay-root')).toHaveCount(0);
  }
});

test('DM activity opens the exact thread without treating it as a post', async ({page}) => {
  await prepare(page,[note('dm','dm_message',{object_type:'dm_thread',object_id:'dm-thread-1',payload:{actor:avatar,messagePreview:'Hello'}})]);
  await open(page);
  const request=page.waitForRequest(req=>req.url().includes('/verses/dm/messages?') && req.url().includes('dm-thread-1'));
  await row(page,'dm').click();await request;
  await expect(page.locator('.activity-pop')).toHaveCount(0);
  await expect(page.locator('.v-chat-compose')).toBeVisible();
});

test('board-only activity opens the authorized board and handles missing destinations', async ({page}) => {
  await prepare(page,[note('board','board_save',{object_type:'board',object_id:'board-1'}),note('missing','like_post')]);
  await page.route('**/verses/boards/board-1?**',route=>route.fulfill({json:{ok:true,board:{id:'board-1',name:'Activity destination board',ownerSubAccId:OTHER_ID,items:[],itemCount:0,isPrivate:false}}}));
  await open(page);await row(page,'missing').click();
  // Release 2.2.19h: a missing destination is a 5-second error toast (react-hot-toast's <Toaster>, role="status", on desktop).
  await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /no longer has an available destination/, visible: true }).first()).toBeVisible();
  await row(page,'board').click();
  await expect(page.locator('.activity-pop')).toHaveCount(0);
  await expect(page.getByText('Activity destination board').first()).toBeVisible();
});

test('selection and request buttons never trigger row navigation with Enter or Space', async ({page}) => {
  const {reads,responses}=await prepare(page,[note('request','follow_request'),note('like','like_post',{object_type:'post',object_id:'501'})]);
  await open(page);
  const accept=row(page,'request').getByRole('button',{name:'Accept',exact:true});
  await accept.focus();await accept.press('Enter');
  await expect.poll(()=>responses.length).toBe(1);
  expect(responses[0]).toMatchObject({requesterSubAccId:OTHER_ID,decision:'accept',verseId:501});
  await expect(page.locator('.activity-pop')).toBeVisible();expect(reads).toHaveLength(0);
  await page.getByRole('button',{name:'Mark As Read',exact:true}).click();
  const select=row(page,'like').getByRole('button',{name:'Select notification',exact:true});
  await select.focus();await select.press('Space');
  await expect(row(page,'like')).toHaveClass(/selected/);
  await expect(page.locator('.activity-pop')).toBeVisible();expect(reads).toHaveLength(0);
});
