import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
test.use({viewport:{width:414,height:896}});
for(const palette of ['whiteCube','mossAtelier'])test(`${palette} attachment chooser belongs to the Verse and Back retains the editor`,async({page},info)=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.route('**/src/platform/NativeFileInput.jsx*',async route=>{
  const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('const native = isNativeTrial();','const native = true;')});
 });
 await mockAuthenticatedApi(page);await mockFixtureArt(page);const surfaces={};
 for(const e of SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${palette}.`)).entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
 await mockShowcaseApi(page,{role:'owner',onboarding:false,presentationSurfaces:surfaces});
 await page.goto(`/verse/${SHOWCASE_SLUG}/feed`);await page.getByRole('button',{name:'Open Verse menu'}).click();
 await page.getByPlaceholder('Search commands').fill('Add a new work');await page.locator('[data-command-id="showcase:new-work"]').click();
 const expected=await page.locator('.sw-phone').evaluate(e=>({background:getComputedStyle(e).backgroundColor,color:getComputedStyle(e).color}));
 await page.locator('label[for="sw-compose-file"]').first().click();
 const dialog=page.getByRole('dialog',{name:'Choose attachment'});await expect(dialog).toBeVisible();
 await page.screenshot({path:info.outputPath('chooser.png')});
 expect(await dialog.evaluate(e=>({background:getComputedStyle(e).backgroundColor,color:getComputedStyle(e).color}))).toEqual(expected);
 await expect(dialog.getByRole('button',{name:'Cancel',exact:true})).toHaveText('');
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.locator('#sw-compose-title')).toBeVisible();
});
test('Main attachment chooser keeps its existing colours and Cancel wording',async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.route('**/src/platform/NativeFileInput.jsx*',async route=>{
  const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('const native = isNativeTrial();','const native = true;')});
 });
 await mockAuthenticatedApi(page);await page.goto('/main/verses');
 await page.evaluate(async()=>{
  const {default:React}=await import('/node_modules/.vite/deps/react.js');
  const {default:{createRoot}}=await import('/node_modules/.vite/deps/react-dom_client.js');
  const nativeModule=await(await fetch('/src/platform/NativeFileInput.jsx')).text();
  const {MemoryRouter}=await import(nativeModule.match(/from "([^"]*\/react-router\.js[^"]*)"/)[1]);
  const {default:Input}=await import('/src/platform/NativeFileInput.jsx');
  const host=document.body.appendChild(document.createElement('div'));host.style.cssText='position:fixed;top:50px;left:50px;z-index:10000';
  createRoot(host).render(React.createElement(MemoryRouter,null,React.createElement('label',{htmlFor:'main-file-fixture'},'Choose fixture file'),React.createElement(Input,{id:'main-file-fixture',accept:'image/*',onChange:()=>{}})));
 });
 await page.locator('label[for=main-file-fixture]').click();const dialog=page.getByRole('dialog',{name:'Choose attachment'});
 await expect(dialog).toBeVisible();await expect(page.locator('[data-verse-device]')).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'Cancel',exact:true})).toHaveText('Cancel');
 await expect(dialog).toHaveCSS('background-color','rgba(5, 5, 7, 0.92)');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(dialog).toHaveCount(0);
});
