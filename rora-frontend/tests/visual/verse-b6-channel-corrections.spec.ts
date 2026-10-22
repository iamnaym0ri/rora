import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
import { CHANNEL_HUB_CONTEXT_SCENES as scenes } from '../../src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js';
import { EDITABLE_FIELD } from '../../src/blocks/features/channel-hub/profile/profileContract.js';

test.use({ viewport: { width: 414, height: 896 } });
test.beforeEach(async ({ page }) => page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
async function scale(root) {
  await root.evaluate(el => {
    const sizes = [...el.querySelectorAll('*')].filter(node => !node.closest('svg')).filter(node => !node.hasAttribute('data-b6-scaled')).map(node => [node, parseFloat(getComputedStyle(node).fontSize)]);
    for (const [node, size] of sizes) { node.setAttribute('data-b6-scaled',''); node.style.setProperty('font-size', `${size * 2}px`, 'important'); }
  });
}
async function geometry(page, keyboard = false) {
  await page.locator('.rora-verse-runtime').evaluate((el, keyboard) => {
    el.style.setProperty('--verse-safe-top', '47px');
    el.style.setProperty('--verse-safe-bottom', '34px');
    el.style.setProperty('--mobile-visible-height', keyboard ? '508px' : '896px');
    el.style.setProperty('--mobile-keyboard-inset', keyboard ? '388px' : '0px');
  }, keyboard);
}
async function contained(input) {
  await input.focus();
  await expect.poll(() => input.evaluate(el => {
    let owner = el.parentElement;
    while (owner && !/(auto|scroll)/.test(getComputedStyle(owner).overflowY)) owner = owner.parentElement;
    const a = el.getBoundingClientRect(), b = owner.getBoundingClientRect();
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= 0 && a.right <= 414 && b.bottom <= 508;
  })).toBe(true);
}
for (const layout of hubLayouts) for (const palette of ['foundry', 'porcelain']) test(`${layout} ${palette} composer and GIF icon at 100/200`, async ({ page }, info) => {
  const f = await mockB6Channel(page, layout, palette);
  await page.goto(`/verse/${f.slug}/messages`); await page.locator('.ch-phone-channel').first().click(); await geometry(page);
  for (const size of [100, 200]) {
    if (size === 200) await scale(page.locator('.ch-phone'));
    for (const keyboard of [false, true]) {
      await geometry(page, keyboard);
      for (const target of ['.sbw-composer-send', '.sbw-composer-attach-btn', '.sbw-composer-gif-btn']) {
        const rect = await page.locator(target).boundingBox();
        expect(rect.width).toBe(44); expect(rect.height).toBe(44); expect(rect.x + rect.width).toBeLessThanOrEqual(414);
      }
    }
    await page.getByRole('button', { name: 'Choose a GIF', exact: true }).click();
    const close = page.getByRole('button', { name: 'Close GIF picker' });
    const styles = await close.evaluate(el => ({ color: getComputedStyle(el).color, stroke: getComputedStyle(el.querySelector('svg')).stroke, background: getComputedStyle(el).backgroundColor }));
    expect(styles.stroke).toBe(styles.color);
    const lum = color => color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
    const a=lum(styles.stroke),b=lum(styles.background);const ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    expect(ratio).toBeGreaterThanOrEqual(3);styles.ratio=ratio;
    await info.attach(`glyph-${size}`, { body: JSON.stringify(styles), contentType: 'application/json' });
    expect((await close.boundingBox()).width).toBeGreaterThanOrEqual(44);
    await close.click(); await geometry(page);
  }
});
for (const palette of ['foundry','porcelain']) for (const size of [100,200]) test(`profile ${palette} ${size} host, every field, dismissal`, async ({ page }, info) => {
  const f = await mockB6Channel(page, 'switchboard', palette), channel = f.wall.rooms[0].channels[0];
  const remap = value => Array.isArray(value) ? value.map(remap) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k,v]) => [k, k === 'verseId' ? f.id : k === 'roomId' ? channel.roomId : k === 'channelId' ? channel.id : remap(v)])) : value;
  await page.route(`**/verses/${f.id}/channel-hub/context/people**`, r => r.fulfill({ json: remap(scenes.peoplePages[41][0]) }));
  await page.route(`**/verses/${f.id}/channel-hub/profile/*`, r => r.fulfill({ json: { profile: {
    kind:'channel_hub.member_profile',version:1,verseId:f.id,subaccountId:Number(new URL(r.request().url()).pathname.split('/').pop()),
    identity:{displayName:'Fixture Curator',avatarAvailability:'absent',bannerAvailability:'absent'},
    content:{bio:'A careful observer.',music:{note:'Quiet tunes',favoriteArtists:['Artist'],favoriteGenres:['Jazz']}},
    membership:{membershipState:'active',displayRole:'owner'},appearance:{appearanceSource:'recipe_default'},
    viewer:{relationship:'self',editableFields:Object.values(EDITABLE_FIELD),availableActions:[{id:'profile.edit',label:'Edit profile',severity:'neutral',confirm:false}]},
    freshness:{generatedAt:'2026-10-21T00:00:00Z',profileRevision:1},
  } } }));
  await page.goto(`/verse/${f.slug}/messages`);await page.locator('.ch-phone-channel').first().click();await geometry(page);
  await page.getByRole('button',{name:'People',exact:true}).click();
  await page.getByRole('button',{name:/Open profile for/}).first().click();
  const profile=page.locator('.chp-root'), panel=page.locator('.chp-panel');
  await expect(profile).toBeVisible();
  expect(await profile.evaluate(el=>Boolean(el.closest('.rora-verse-runtime')))).toBe(true);
  expect(await page.locator('.ch-phone').evaluate(el=>Boolean(el.closest('[inert]')))).toBe(true);
  const style=await panel.evaluate(el=>({background:getComputedStyle(el).backgroundColor,font:getComputedStyle(el).fontFamily}));
  expect(await page.locator('.chp-backdrop').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(style.background);
  expect(style.background).not.toBe('rgb(21, 21, 22)'); expect(style.font).toContain(palette==='foundry'?'Archivo':'Inter');
  await page.getByRole('button',{name:'Edit profile',exact:true}).click();
  if(size===200)await scale(profile);
  const close=page.getByRole('button',{name:'Close profile',exact:true});
  expect((await close.boundingBox()).y).toBeGreaterThanOrEqual(47);
  expect((await page.locator('.chpe-segment-wide').boundingBox()).y).toBeGreaterThanOrEqual(47);
  for(const name of ['Cancel editing','Save profile','Reset all']) {
    const btn=page.getByRole('button',{name,exact:true});expect((await btn.boundingBox()).width).toBe(44);expect(await btn.innerText()).toBe('');
  }
  const measurements=[];
  for(const group of ['Identity','About','What I listen to','Profile canvas']) {
    const heading=profile.getByRole('button',{name:new RegExp(`^${group}`)});
    if(await heading.getAttribute('aria-expanded')!=='true')await heading.click();
    if(group==='Profile canvas')await profile.getByRole('button',{name:'Paint my canvas',exact:true}).click();
    if(size===200)await scale(profile);
    await geometry(page,true);
    const fields=profile.locator('.chpe-accordion[data-open=true] input:not([type=file]):not([type=range]):not([type=checkbox]), .chpe-accordion[data-open=true] textarea');
    for(let i=0;i<await fields.count();i++) { await contained(fields.nth(i));measurements.push({group,index:i,box:await fields.nth(i).boundingBox()}); }
    await geometry(page,false);
  }
  expect(await page.evaluate(()=>scrollY)).toBe(0);
  await info.attach('profile-fields',{body:JSON.stringify({style,measurements}),contentType:'application/json'});
  await page.screenshot({path:info.outputPath('profile.png')});
  // Canvas mode change is dirty: each dismissal path keeps the same guard.
  await close.click();await page.evaluate(async()=>{const {dismissNativeTop}=await import('/src/platform/backStack.js');dismissNativeTop();});await expect(page.getByRole('button',{name:'Keep editing',exact:true})).toHaveCount(0);
  await close.click();await page.getByRole('button',{name:'Discard changes',exact:true}).click();
  await expect(profile).toHaveCount(0);expect(await page.locator('.ch-phone').evaluate(el=>Boolean(el.closest('[inert]')))).toBe(false);
});
for(const palette of ['foundry','porcelain']) for(const size of [100,200]) test(`management ${palette} ${size} named utilities and labelled inputs`,async({page})=>{
  const f=await mockB6Channel(page,'switchboard',palette);await page.goto(`/verse/${f.slug}/messages`);await page.locator('.ch-phone-channel').first().click();await geometry(page);
  for(const name of ['Create room','Edit room','Create channel','Edit channel']) {
    await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();await page.getByPlaceholder('Search commands').fill(name);
    await page.locator('[data-role=command-panel-item]').filter({hasText:new RegExp(name,'i')}).first().click();
    const sheet=page.locator('[data-role=action-sheet]');await expect(sheet).toBeVisible();
    if(size===200)await scale(sheet);
    for(const btn of await sheet.locator('button[aria-label="Cancel"],button[aria-label="Save"]').all()) {expect(await btn.innerText()).toBe('');expect((await btn.boundingBox()).width).toBe(44);}
    for(const field of await sheet.locator('input:not([type=checkbox]),select').all()) {
      expect(await field.evaluate(el=>el.labels?.length)).toBeGreaterThan(0); await geometry(page,true);await contained(field);await geometry(page,false);
    }
    if(name==='Create room')expect((await sheet.locator('.v-sheet-checkbox').boundingBox()).height).toBeGreaterThanOrEqual(44);
    await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
  }
});
