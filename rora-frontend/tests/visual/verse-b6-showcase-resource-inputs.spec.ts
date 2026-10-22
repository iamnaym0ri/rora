import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
test.use({viewport:{width:384,height:832}});
for(const palette of ['whiteCube','mossAtelier'])test(`${palette} resource note at large text fits the Android keyboard boundary`,async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await mockAuthenticatedApi(page);await mockFixtureArt(page);const surfaces={};
 for(const e of SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${palette}.`)).entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
 await mockShowcaseApi(page,{role:'owner',onboarding:false,verseTitle:'White Cube homeRail V1',presentationSurfaces:surfaces});
 await page.goto(`/verse/${SHOWCASE_SLUG}/feed`);await page.getByRole('button',{name:'Open Verse menu'}).click();
 await page.locator('button[data-section=resources]:visible').click();await page.locator('[data-role=resource-create-text]').click();
 await page.locator('.rd-command-page').evaluate(el=>{const sizes=[...el.querySelectorAll('*')].filter(n=>!n.closest('svg')).map(n=>[n,parseFloat(getComputedStyle(n).fontSize)]);for(const [n,size]of sizes)n.style.setProperty('font-size',`${size*2}px`,'important');});
 await page.locator('.rora-verse-runtime').evaluate(el=>{el.style.setProperty('--mobile-visible-height','474px');el.style.setProperty('--mobile-keyboard-inset','358px');});
 const body=page.locator('[data-role=resource-body-input]');const text='A long isolated note. '.repeat(100);await body.fill(text);await body.focus();
 await expect.poll(()=>body.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=474&&r.left>=0&&r.right<=384&&scrollY===0;})).toBe(true);
 expect(await body.inputValue()).toBe(text);await expect(page.locator('[data-role=resource-create-text-form]')).toBeVisible();
});
