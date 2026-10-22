import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockB6Channel } from './verse-b6-channel.fixture';
import { CHANNEL_HUB_CONTEXT_SCENES as scenes } from '../../src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js';
import { EDITABLE_FIELD } from '../../src/blocks/features/channel-hub/profile/profileContract.js';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';

test.beforeEach(async ({ page }) => page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
async function scale(page, value) {
  await page.addStyleTag({ content: `html, body, body * { -webkit-text-size-adjust: ${value}%; text-size-adjust: ${value}%; }` });
}
async function target(button) {
  const box = await button.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44); expect(box?.height).toBeGreaterThanOrEqual(44);
}
async function contrast(root, info, name) {
  const result = await root.evaluate(commandTextContrast);
  writeFileSync(info.outputPath(name+'.json'),JSON.stringify(result));
  await info.attach(name, { body: JSON.stringify(result), contentType: 'application/json' });
  expect(result.failures.filter(r => !r.disabled).map(r => ({ text: r.text, ratio: r.ratio }))).toEqual([]);
  return result;
}
for (const palette of ['foundry', 'porcelain']) for (const size of [100, 200]) test(`review profile ${palette} ${size} canvas ink and remove targets`, async ({ page }, info) => {
  const f = await mockB6Channel(page, 'switchboard', palette), channel = f.wall.rooms[0].channels[0];
  const remap = v => Array.isArray(v) ? v.map(remap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k,x]) => [k,k === 'verseId' ? f.id : k === 'roomId' ? channel.roomId : k === 'channelId' ? channel.id : remap(x)])) : v;
  await page.route(`**/verses/${f.id}/channel-hub/context/people**`, r => r.fulfill({ json: remap(scenes.peoplePages[41][0]) }));
  await page.route(`**/verses/${f.id}/channel-hub/profile/*`, r => r.fulfill({ json: { profile: {
    kind:'channel_hub.member_profile', version:1, verseId:f.id, subaccountId:Number(new URL(r.request().url()).pathname.split('/').pop()),
    identity:{displayName:'Fixture Curator',avatarAvailability:'absent',bannerAvailability:'absent'},
    content:{bio:'A careful observer.',music:{note:'Quiet tunes',favoriteArtists:['Artist'],favoriteGenres:['Jazz']}},
    membership:{membershipState:'active',displayRole:'owner'},appearance:{appearanceSource:'recipe_default'},
    viewer:{relationship:'self',editableFields:Object.values(EDITABLE_FIELD),availableActions:[{id:'profile.edit',label:'Edit profile',severity:'neutral',confirm:false}]},
    freshness:{generatedAt:'2026-10-21T00:00:00Z',profileRevision:1},
  } } }));
  await page.goto(`/verse/${f.slug}/messages`); await scale(page,size);
  await page.locator('.ch-phone-channel').first().click(); await page.getByRole('button',{name:'People',exact:true}).click();
  await page.getByRole('button',{name:/Open profile for/}).first().click();
  const measurements = await page.locator('.chp-root').evaluate(root => {
    const rgb=s=>s.match(/[\d.]+/g).map(Number), lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const scrim=rgb(getComputedStyle(root.querySelector('.chp-canvas-scrim')).backgroundColor), panel=rgb(getComputedStyle(root.querySelector('.chp-panel')).backgroundColor);
    const background=panel.map((v,i)=>v*(1-scrim[3])+scrim[i]*scrim[3]);
    const rows=[...root.querySelectorAll('.chp-name,.chp-bio,.chp-section-label,.chp-music-note,.chp-music-artist,.chp-shelf,.chp-ordinal,.chp-meta-fact')].map(el=>{
      const color=getComputedStyle(el).color,a=lum(rgb(color)),b=lum(background);
      return {class:el.className,color,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });return {scrim,panel,background,rows};
  });
  expect(measurements.scrim).toEqual([12,12,13,.72]);
  expect(measurements.rows.length).toBeGreaterThanOrEqual(8);
  expect(measurements.rows.filter(r=>r.ratio<4.5)).toEqual([]);
  expect((await page.locator('.chp-name').boundingBox()).y).toBeGreaterThanOrEqual((await page.locator('.chp-canvas').boundingBox()).y);
  writeFileSync(info.outputPath('canvas-composite.json'),JSON.stringify(measurements));
  await info.attach('canvas-composite',{body:JSON.stringify(measurements),contentType:'application/json'});
  await page.screenshot({path:info.outputPath('profile-read.png')});
  await page.getByRole('button',{name:'Edit profile',exact:true}).click();
  await page.getByRole('button',{name:/^What I listen to/}).click();
  await target(page.getByRole('button',{name:'Remove Artists 1',exact:true}));
  await target(page.getByRole('button',{name:'Remove Genres 1',exact:true}));
  await page.getByRole('button',{name:/^Profile canvas/}).click(); await page.getByRole('button',{name:'Paint my canvas',exact:true}).click();
  await target(page.getByRole('button',{name:'Remove stop 1',exact:true}));
});

async function showcase(page,palette,layout='cabinet') {
  await mockAuthenticatedApi(page); await mockFixtureArt(page); const surfaces={};
  for(const e of SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${palette}.`)).entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
  await mockShowcaseApi(page,{role:'owner',onboarding:false,layoutKey:`showcase.layout.${layout}.v1`,presentationSurfaces:surfaces,
    discussion:[{id:'721',parentId:null,text:'A careful look.',createdAt:'2026-10-21T12:00:00Z',canManage:true,author:{subaccountId:'9601',displayName:'Mara Vale',avatar:null,isOwner:true}}]});
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed`); await expect(page.locator('.sw-phone-home')).toBeVisible();
}
async function command(page, name) {
  await page.getByRole('button',{name:'Open Verse menu'}).click(); await page.getByPlaceholder('Search commands').fill(name);
  await page.locator('[data-role=command-panel-item]').filter({hasText:new RegExp(name,'i')}).first().click();
}
for(const palette of ['whiteCube','mossAtelier']) for(const size of [100,200]) test(`review showcase ${palette} ${size} empty placeholders and record`,async({page},info)=>{
  await showcase(page,palette); await scale(page,size); await page.locator('.sw-phone-piece').first().click();
  await contrast(page.locator('.sw-lbl.steel').filter({hasText:/record/}),info,'record');
  const disc=page.locator('[data-role=showcase-discussion]');
  await contrast(disc.locator('textarea').first(),info,'discussion-placeholder');
  await disc.getByRole('button',{name:'Reply',exact:true}).first().click();
  await contrast(disc.locator('textarea').last(),info,'reply-placeholder');
  await disc.getByRole('button',{name:'Cancel reply',exact:true}).click();
  await disc.getByRole('button',{name:'Edit',exact:true}).first().click();
  await disc.locator('textarea').last().evaluate(el=>el.scrollIntoView({block:'start'}));
  await expect.poll(()=>disc.locator('textarea').last().evaluate(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.left+16,r.top+12));
  })).toBe(true);
  await disc.locator('textarea').last().fill('');
  await contrast(disc.locator('textarea').last(),info,'edit-placeholder');
  await disc.getByRole('button',{name:'Cancel edit',exact:true}).click();
  await command(page,'Add a new work'); await page.getByRole('button',{name:'Advanced details',exact:true}).click();
  const editor=page.locator('[data-role=showcase-composer]');
  const result=await contrast(editor,info,'empty-editor');
  expect(result.rows.filter(r=>r.placeholder).length).toBe(11);
  await page.screenshot({path:info.outputPath('empty-editor.png')});
  await page.getByRole('button',{name:'Close editor and keep draft'}).click();
  await command(page,'Edit wall statement');
  await page.locator('.sw-statement-editor textarea').fill('');
  await contrast(page.locator('.sw-statement-editor'),info,'empty-statement');
});

for(const palette of ['whiteCube','mossAtelier']) for(const size of [100,200]) test(`review menu ${palette} ${size} utility and action targets`,async({page},info)=>{
  await showcase(page,palette);await scale(page,size);await page.getByRole('button',{name:'Open Verse menu'}).click();
  const measurements=[];
  for(const section of ['insights','diagnostics','members','setup','recipe']){
    await page.locator(`.v-command-panel-section-btn[data-section="${section}"]`).click();
    const panel=page.locator('.v-command-panel');
    for(const button of await panel.locator('.v-command-panel-utility,.v-command-panel-insights-retry,.v-command-panel-members-refresh,[data-role="command-panel-setup-open"],.v-command-panel-lifecycle button').all()){
      await target(button);measurements.push({section,label:await button.getAttribute('aria-label'),text:await button.innerText(),box:await button.boundingBox()});
      if(await button.evaluate(el=>el.classList.contains('v-command-panel-utility'))){expect(await button.innerText()).toBe('');expect(await button.getAttribute('aria-label')).toMatch(/^(Refresh|Open) /);}
    }
    await page.getByRole('button',{name:'Back to Verse menu',exact:true}).click();
  }
  expect(measurements.length).toBeGreaterThanOrEqual(5);
  writeFileSync(info.outputPath('menu-targets.json'),JSON.stringify(measurements));
  await info.attach('menu-targets',{body:JSON.stringify(measurements),contentType:'application/json'});
});
