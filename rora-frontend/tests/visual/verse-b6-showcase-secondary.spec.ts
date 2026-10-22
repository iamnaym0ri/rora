import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';
test.use({viewport:{width:414,height:896}});
test.beforeEach(async({page})=>page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort()));
async function open(page,layout,palette,role='owner') {
  await mockAuthenticatedApi(page);await mockFixtureArt(page);const surfaces={};
  for(const e of SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${palette}.`)).entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
  await mockShowcaseApi(page,{role,onboarding:false,layoutKey:`showcase.layout.${layout}.v1`,presentationSurfaces:surfaces,
    discussion:[{id:'721',parentId:null,text:'A careful look at this work.',createdAt:'2026-10-21T12:00:00Z',canManage:true,author:{subaccountId:'9601',displayName:'Mara Vale',avatar:null,isOwner:true}},
    {id:'722',parentId:null,text:'Another perspective.',createdAt:'2026-10-21T12:01:00Z',author:{subaccountId:'9602',displayName:'Gallery member',avatar:null,isOwner:false}}]});
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed`);await expect(page.locator('.sw-phone-home')).toBeVisible();
}
async function scale(root) {
 await root.evaluate(el=>{const nodes=[...el.querySelectorAll('*')].filter(n=>!n.closest('svg')&&!n.hasAttribute('data-b6-scaled')).map(n=>[n,parseFloat(getComputedStyle(n).fontSize)]);for(const [n,size]of nodes){n.setAttribute('data-b6-scaled','');n.style.setProperty('font-size',`${size*2}px`,'important');}});
}
for(const layout of ['homeRail','promenade','cabinet'])for(const palette of ['whiteCube','mossAtelier'])test(`${layout} ${palette} secondary discussion inputs, materials and media at 100/200`,async({page},info)=>{
 await open(page,layout,palette);await page.locator('.sw-phone-piece').first().click();
 const root=page.locator('.sw-phone'),discussion=page.locator('[data-role=showcase-discussion]');await expect(discussion).toBeVisible();
 for(const size of [100,200]) {
   if(size===200)await scale(root);
   const input=discussion.getByRole('textbox',{name:'Add to the discussion'});await input.fill('An unsent isolated thought.');
   await page.locator('.rora-verse-runtime').evaluate(el=>{el.style.setProperty('--mobile-visible-height','508px');el.style.setProperty('--mobile-keyboard-inset','388px');});
   await input.focus();
   await expect.poll(()=>input.evaluate(el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=508&&b.left>=0&&b.right<=414;})).toBe(true);
   for(const button of await discussion.locator('button[aria-label]').all()) {
     expect(await button.innerText()).toBe(''); const b=await button.boundingBox();if(b)expect(b.width).toBeGreaterThanOrEqual(44);
     if(await button.isEnabled())expect(await button.evaluate(el=>{
       const rgb=s=>s.match(/[\d.]+/g).map(Number), lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
       const fg=rgb(getComputedStyle(el.querySelector('svg')).stroke);let bg=[255,255,255,1];
       for(let n=el;n;n=n.parentElement){const c=rgb(getComputedStyle(n).backgroundColor);if(c.length===3||c[3]===1){bg=c;break;}}
       const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
     })).toBeGreaterThanOrEqual(3);
   }
   await page.locator('.rora-verse-runtime').evaluate(el=>{el.style.removeProperty('--mobile-visible-height');el.style.removeProperty('--mobile-keyboard-inset');});
   await discussion.getByRole('button',{name:'Reply',exact:true}).first().click();
   await expect(discussion.getByRole('textbox',{name:'Write a reply'})).toBeVisible();
   await discussion.getByRole('textbox',{name:'Write a reply'}).fill('An unsent reply.');
   await discussion.getByRole('button',{name:'Cancel reply'}).click();
   expect(await page.evaluate(()=>scrollY)).toBe(0);
   expect((await discussion.evaluate(commandTextContrast)).failures.filter(r=>!r.disabled).map(r=>({text:r.text,ratio:r.ratio}))).toEqual([]);
   await page.screenshot({path:info.outputPath(`discussion-${size}.png`)});
 }
 await root.locator('.sw-phone-chrome button').first().click();
 await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
 await page.getByPlaceholder('Search commands').fill('Open materials');
 await page.getByRole('button',{name:/^Open materials/}).click();
 await expect(page.locator('[data-role=materials-shelf]')).toBeVisible();
 await page.getByRole('tab',{name:'Notes',exact:true}).click();
 const note=page.locator('.sw-mat').first();await note.click();
 await expect(page.getByRole('dialog').filter({has:page.locator('.sw-note-body')})).toBeVisible();
 await page.getByRole('button',{name:/Close/}).last().click();
 await expect(page.getByRole('dialog').filter({has:page.locator('.sw-note-body')})).toHaveCount(0);
 await page.screenshot({path:info.outputPath('materials.png')});
});
for(const role of ['member','visitor'])test(`${role} does not get owner operations`,async({page})=>{
 await open(page,'homeRail','whiteCube',role);await page.locator('.sw-phone-piece').first().click();
 await expect(page.getByRole('button',{name:'Manage work',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
 const menu=page.getByRole('region',{name:'Verse menu',exact:true});
 await expect(menu.getByRole('button',{name:'Exit Verse',exact:true})).toBeVisible();
 for(const text of ['Content','Design','Add a new work','Edit wall statement','Design Studio'])await expect(menu.getByRole('button',{name:text,exact:true})).toHaveCount(0);
 await menu.getByRole('button',{name:role==='member'?'Your resources':'About this Verse',exact:true}).click();
 for(const text of ['Add a new work','Edit wall statement','Design Studio'])await expect(menu.getByRole('button',{name:new RegExp(`^${text}`)})).toHaveCount(0);
});
