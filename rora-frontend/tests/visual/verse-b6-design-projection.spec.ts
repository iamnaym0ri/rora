import {commandTextContrast} from '../fixtures/verse-b6-contrast.mjs';
import { test, expect } from '@playwright/test';
import { openReader, mockReaderApi, SLUG, VERSE_ID } from './reader-stabilization.fixture';
import { mockAuthenticatedApi, waitForAppReady } from './helpers';
import { READER_PRESETS, resolveReaderPresentation } from '../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';

test('owner Q12 Creator placeholders and hints retain at least 4.5 contrast', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await mockAuthenticatedApi(page);
  await page.route('**/verses/hub', route => route.fulfill({ json: { joined: [], public: [], owned: [] } }));
  await page.route('**/rora/main/verses/hub', route => route.fulfill({ json: { joined: [], directory: [], recommended: [], settingsContext: {}, buckets: {} } }));
  await page.setViewportSize({ width: 384, height: 832 });
  await page.goto('/main/verses'); await waitForAppReady(page, '.main-verses-section');
  await page.getByRole('tab', { name: 'Create', exact: true }).click();
  const root = page.getByTestId('verse-generate');
  await expect(root.locator('textarea')).toBeVisible();
  const result = await root.evaluate(commandTextContrast);
  const rows = result.rows.filter(row => row.placeholder || row.class.includes('vg-hint'));
  expect(rows.filter(row => row.placeholder).length).toBeGreaterThanOrEqual(3);
  expect(rows.filter(row => row.class.includes('vg-hint')).length).toBeGreaterThanOrEqual(2);
  expect(rows.filter(row => row.ratio < 4.5)).toEqual([]);
});

// Persisted server projections, including both frozen contract generations,
// must survive a reload into every phone composition without changing layout.
for (const layout of ['ink_archive', 'reading_room', 'broadsheet']) {
  for (const version of ['unbound', 'V1', 'V2']) test(`${layout} ${version}: persisted phone design and layout`, async ({ page }) => {
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    const surfaces = version === 'unbound' ? null : version === 'V1'
      ? resolveReaderPresentation(READER_PRESETS[0]) : resolveReaderPresentationV2(READER_PRESETS_V2[0]);
    await openReader(page, { width: 384, height: 832 }, 'owner', {
      layoutKey: `reader.layout.${layout}.v1`, presentationSurfaces: surfaces, verseTitle: 'Official fixture name', archiveDisplayName: 'A separate archive',
    });
    const root = page.locator(layout === 'ink_archive' ? '.rd-ink' : `.rd-phone-${layout}`);
    await expect(root).toHaveCount(1);
    const measure = () => root.evaluate(el => ({
      tokens: Object.fromEntries(Array.from((el as HTMLElement).style).filter(k => k.startsWith('--rdz-')).map(k => [k, (el as HTMLElement).style.getPropertyValue(k)])),
      background: getComputedStyle(el).backgroundColor,
      title: el.querySelector('.rd-chrome .nm')?.textContent,
    }));
    const before = await measure();
    expect(before.title).toBe('Official fixture name');
    expect(Object.keys(before.tokens).length > 0).toBe(version !== 'unbound');
    expect('--rdz-discussion-bg' in before.tokens).toBe(version === 'V2');
    await page.reload(); await expect(root).toBeVisible();
    expect(await measure()).toEqual(before);
    expect(page.url()).toContain(`/verse/${SLUG}/feed`);
  });
}

for (const [layout, label] of [['ink_archive', 'Ink Archive'], ['reading_room', 'Reading Room'], ['broadsheet', 'Broadsheet']]) {
  test(`current Creator returns ${label} and enters its locked projection`, async ({ page }) => {
    await page.setViewportSize({ width: 384, height: 832 });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await mockAuthenticatedApi(page);
    await mockReaderApi(page, 'owner', { layoutKey: `reader.layout.${layout}.v1` });
    let created = false; const requests: any[] = [];
    await page.route('**/verses/resolve/**', route => created ? route.fallback() : route.fulfill({ status: 404, json: {} }));
    await page.route('**/verses/mine**', route => route.fulfill({ json: { owned: [] } }));
    await page.route('**/rora/main/verses/hub', route => route.fulfill({ json: { joined: [], directory: [], recommended: [], settingsContext: {}, buckets: {} } }));
    await page.route('**/verses/generate', route => {
      requests.push(route.request().postDataJSON()); created = true;
      return route.fulfill({ json: { verseId: VERSE_ID, slug: SLUG, navigateTo: `/verse/${SLUG}/feed`, recipeId: 'editorial_journal.reader', recipeKey: 'reader', recipeLabel: 'Reader',
        choices: { recipe: { label: 'Reader' }, layout: { label }, preset: { label: 'Fixture preset' } }, summary: { name: 'Reader fixture', scaffold: [] } } });
    });
    await page.goto('/main/verses'); await waitForAppReady(page, '.main-verses-section');
    await page.getByRole('tab', { name: 'Create', exact: true }).click();
    const panel = page.getByTestId('verse-generate');
    await panel.locator('.vg-row input').first().fill('Reader fixture');
    await panel.locator('textarea').fill(`A Reader archive for essays and discussions, arranged as ${label}.`);
    await expect(panel.locator('.vg-hint .is-ok')).toHaveText('Available');
    await panel.getByRole('button', { name: 'Assemble my Verse', exact: true }).click();
    await expect(panel.getByRole('heading', { name: 'Your Verse is assembled!' })).toBeVisible();
    await expect(panel.getByText(label, { exact: true }).first()).toBeVisible();
    expect(requests).toHaveLength(1);
    // Creation stays describe-first: no client override can unlock the layout.
    expect(requests[0].recipeLayout).toBeUndefined();
    await panel.getByRole('button', { name: 'Enter Verse', exact: true }).click();
    const root = page.locator(layout === 'ink_archive' ? '.rd-ink' : `.rd-phone-${layout}`);
    await expect(root).toBeVisible(); await page.reload(); await expect(root).toBeVisible();
  });
}

for (const layout of ['ink_archive', 'reading_room', 'broadsheet']) test(`unbound ${layout}: real legacy edit, persistence and locked layout`, async ({page}) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  let profile = {density:"comfortable",typography:"serif"}; const writes:any[]=[];
  await openReader(page,{width:384,height:832},'owner',{layoutKey:`reader.layout.${layout}.v1`,getLegacyDesignProfile:()=>profile});
  await page.route(`**/verses/${VERSE_ID}/admin/config`,route=>{const body=route.request().postDataJSON();writes.push(body);profile=body.builder_config.designProfile;return route.fulfill({json:{ok:true}});});
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
  await page.getByRole('textbox',{name:/Search/i}).fill('Customize design');
  await page.locator('[data-command-id="reader:design"]').first().click();
  await expect(page.locator('[data-role="design-accent"]')).toHaveCount(0);
  await page.getByRole('button',{name:'Custom',exact:true}).click();
  await page.locator('[data-role="design-accent"]').fill('#469bca');
  await page.locator('[data-role="sheet-submit"]').click();
  await expect(page.getByText('Design updated.',{exact:true})).toBeVisible();
  expect(writes).toHaveLength(1);expect(writes[0].builder_config.designProfile).toMatchObject({density:'comfortable',typography:'serif',accent:'#469bca',emptyState:'minimal',navigationSkin:'lobby',palette:'mono',surface:'dark'});
  expect(JSON.stringify(writes)).not.toContain('reader.layout.');
  await page.reload();
  const root=page.locator(layout==='ink_archive'?'.rd-ink':`.rd-phone-${layout}`);await expect(root).toBeVisible();
  await expect.poll(()=>root.evaluate(el=>getComputedStyle(el).getPropertyValue('--rora-accent').trim())).toBe('#469bca');
  // The overlay is a route coordinate and correctly survives reload.
  await expect(page.locator('.rd-design-page')).toBeVisible();
  await page.getByRole('button',{name:'Custom',exact:true}).click();await expect(page.locator('[data-role="design-accent"]')).toHaveValue('#469bca');
});


test.describe('legacy tool chrome and failure',()=>{
 test.use({isMobile:true,hasTouch:true});
 for(const preset of [0,1])for(const scale of [100,200])test(`legacy chrome ${preset} ${scale}`,async({page})=>{
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await openReader(page,{width:384,height:832},'owner',{layoutKey:'reader.layout.ink_archive.v1',presentationSurfaces:resolveReaderPresentationV2(READER_PRESETS_V2[preset])});
  await page.route(`**/verses/${VERSE_ID}/admin/config`,r=>r.fulfill({status:404,json:{message:'Unavailable'}}));
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();await page.getByRole('textbox',{name:/Search/i}).fill('Customize design');await page.locator('[data-command-id="reader:design"]').click();
  await page.evaluate(s=>document.documentElement.style.setProperty('-webkit-text-size-adjust',s+'%'),scale);
  await page.getByRole('button',{name:'Custom',exact:true}).click();await page.locator('[data-role="design-accent"]').fill('#469bca');await page.locator('[data-role="sheet-submit"]').click();
  // 2.2.19h: the design sheet's save failure is a 5-second Rora toast, not a static sheet row.
  await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({hasText:'Design changes could not be saved'}).first()).toBeVisible();await expect(page.locator('[data-role="sheet-success"]')).toHaveCount(0);
  const result=await page.locator('.rd-design-page').evaluate((el,fn)=>{const frame=el.getBoundingClientRect();return {contrast:(0,eval)('('+fn+')')(el),outer:scrollY,controls:[...el.querySelectorAll('button,input')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent,rect:e.getBoundingClientRect().toJSON(),frame:frame.toJSON()}))}},commandTextContrast.toString());
  expect(result.contrast.failures).toEqual([]);expect(result.outer).toBe(0);for(const c of result.controls){expect(c.rect.width).toBeGreaterThanOrEqual(44);expect(c.rect.height).toBeGreaterThanOrEqual(44);expect(c.rect.right).toBeLessThanOrEqual(c.frame.right+1);expect(c.rect.left).toBeGreaterThanOrEqual(c.frame.left-1);}
  for(const height of [474,832]){
   await page.setViewportSize({width:384,height});await page.waitForTimeout(300);
   const bounds=await page.locator('.rd-design-page').evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect().toJSON();const close=el.querySelector('.v-sheet-close');const range=document.createRange();range.selectNodeContents(close);
    return {root:el.getBoundingClientRect().toJSON(),panel:box('.v-overlay-panel'),sheet:box('.v-sheet'),head:box('.v-sheet-head'),close:box('.v-sheet-close'),glyph:range.getBoundingClientRect().toJSON(),safeBottom:parseFloat(getComputedStyle(el).paddingBottom)};
   });
   expect(bounds.panel.bottom).toBeCloseTo(bounds.root.bottom-bounds.safeBottom,0);
   expect(bounds.sheet.bottom).toBeCloseTo(bounds.panel.bottom,0);
   expect(bounds.close.top).toBeGreaterThanOrEqual(bounds.head.top);expect(bounds.close.bottom).toBeLessThanOrEqual(bounds.head.bottom);
   expect(bounds.glyph.top).toBeGreaterThanOrEqual(bounds.close.top-1);expect(bounds.glyph.bottom).toBeLessThanOrEqual(bounds.close.bottom+1);
  }
 });
});
