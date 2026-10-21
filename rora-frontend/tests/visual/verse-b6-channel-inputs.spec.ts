import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';
test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
for (const layout of hubLayouts) for (const palette of ['foundry','porcelain']) test(`${layout} ${palette} nested input identity and Back`, async ({ page }) => {
  const f = await mockB6Channel(page,layout,palette), channel=f.wall.rooms[0].channels[0];
  await page.route('**/verses/chat/messages**',route=>route.fulfill({json:{messages:[{
    id:'11111111-1111-4111-8111-000000000146',room_id:channel.roomId,channel_id:channel.id,
    content:'A fixture owned message',sender_subaccount_id:9001,sender:{id:9001,profiledata:{name:'Fixture Curator'}},created_at:'2026-10-21T13:00:00Z',
  }],hasMore:false,nextCursor:null}}));
  await page.goto(`/verse/${f.slug}/messages`);await page.locator('.ch-phone-channel').first().click();
  await page.getByRole('button',{name:'Choose a GIF',exact:true}).click();
  const picker=page.getByRole('dialog',{name:'GIF picker'});
  await expect(picker.getByRole('textbox',{name:'Search GIFs'})).toBeVisible();
  await page.evaluate(()=>document.querySelector('.rora-verse-runtime').style.setProperty('--mobile-visible-height','474px'));
  expect((await picker.locator('.main-gif-modal-card').boundingBox())!.y + (await picker.locator('.main-gif-modal-card').boundingBox())!.height).toBeLessThanOrEqual(474);
  await page.evaluate(()=>document.querySelector('.rora-verse-runtime').style.removeProperty('--mobile-visible-height'));
  const contrast=await picker.evaluate(commandTextContrast);
  expect(contrast.failures.filter(row=>!row.disabled&&row.chain.every(c=>Number(c.opacity)>0)).map(r=>({text:r.text,ratio:r.ratio}))).toEqual([]);
  await picker.getByRole('textbox',{name:'Search GIFs'}).fill('fixture');
  await page.evaluate(async()=>{const {dismissNativeTop}=await import('/src/platform/backStack.js');dismissNativeTop();});
  await expect(picker).toHaveCount(0);await expect(page.locator('.ch-phone')).toHaveAttribute('data-phone-view','channel');
  await page.getByText('A fixture owned message',{exact:true}).click();
  await page.getByLabel('Message actions',{exact:true}).click();
  const actions=page.getByRole('menu');await expect(actions).toBeVisible();
  expect((await actions.evaluate(commandTextContrast)).failures.filter(row=>!row.disabled)).toEqual([]);
  await page.getByRole('menuitem',{name:'Edit message',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Edit message',exact:true})).toHaveValue('A fixture owned message');
  await page.getByRole('textbox',{name:'Edit message',exact:true}).fill('An unsent edit');
  await page.evaluate(async()=>{const {dismissNativeTop}=await import('/src/platform/backStack.js');dismissNativeTop();});
  await page.getByRole('button',{name:'Keep editing',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Edit message',exact:true})).toHaveValue('An unsent edit');
  await page.getByRole('button',{name:'Cancel edit',exact:true}).click();
  await page.getByRole('button',{name:'Discard changes',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Edit message',exact:true})).toHaveCount(0);
  await expect(page.locator('.ch-phone')).toHaveAttribute('data-phone-view','channel');
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
  await page.locator('.v-command-panel-section-btn[data-section=moderation]').click();
  await expect(page.getByPlaceholder('Search commands')).toHaveCount(0);
  await expect(page.locator('[data-role=command-panel-item]')).toHaveCount(0);
  await page.evaluate(async()=>{const {dismissNativeTop}=await import('/src/platform/backStack.js');dismissNativeTop();});
  await expect(page.getByPlaceholder('Search commands')).toBeVisible();
});

for(const width of [900,1440]) for(const layout of hubLayouts) test(`${layout} ${width}px retained desktop/tablet shell`,async({page})=>{
  await page.setViewportSize({width,height:1000});const f=await mockB6Channel(page,layout);
  await page.goto(`/verse/${f.slug}/messages`);await expect(page.locator('.ch-phone')).toHaveCount(0);
  await expect(page.locator(layout === 'switchboard' ? '.sbw-shell' : layout === 'stage_forward_rail' ? '.chx-rail' : '.chx-map')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
