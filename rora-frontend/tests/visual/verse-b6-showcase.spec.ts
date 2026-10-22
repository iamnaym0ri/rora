import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, UNFEATURED_WORKS, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';

const layouts = ['homeRail', 'promenade', 'cabinet'];
const palettes = ['whiteCube', 'mossAtelier'];
async function open(page, layout, palette, extra = {}) {
  const surfaces = {};
  for (const e of SHOWCASE_PRESETS.find(p => p.presetKey.includes(`.${palette}.`)).entries) {
    (surfaces[e.surfaceKey] ||= {})[e.propertyKey] = e.value;
  }
  await mockAuthenticatedApi(page);
  await mockFixtureArt(page);
  await mockShowcaseApi(page, { role: 'owner', onboarding: false, works: UNFEATURED_WORKS,
    verseTitle: palette === 'whiteCube' ? 'White Cube' : 'Moss Atelier',
    layoutKey: `showcase.layout.${layout}.v1`, presentationSurfaces: surfaces, ...extra });
  await page.goto(extra.anonymous ? `/showcase/${SHOWCASE_SLUG}` : `/verse/${SHOWCASE_SLUG}/feed`);
  await expect(page.locator('.sw-phone-home')).toBeVisible();
  await expect(page.locator('.sw-phone-piece').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const layout of layouts) for (const palette of palettes) {
  test(`${layout} ${palette} arrival, work return and Menu`, async ({ page }, info) => {
    // A dense collection makes the return assertion meaningful at tall phone sizes.
    const denseWorks = [...UNFEATURED_WORKS, ...UNFEATURED_WORKS.map(w => ({ ...w, id: w.id + 100 }))];
    await open(page, layout, palette, { works: denseWorks });
    const root = page.locator('.sw-phone');
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await expect(root).toHaveAttribute('data-field-reveal', 'contained');
    await expect(page.locator('.rora-cmd-launcher:visible')).toHaveCount(0);
    await expect(root.getByText('No lead work', { exact: true })).toHaveCount(0);
    const art = root.locator('.sw-phone-piece').first();
    expect((await art.boundingBox())!.y).toBeLessThan(260);
    await page.screenshot({ path: info.outputPath('arrival.png') });
    const target = root.locator('.sw-phone-piece').last();
    await target.scrollIntoViewIfNeeded();
    const scroller = root.locator('[data-showcase-scroll-owner]');
    const top = await scroller.evaluate(el => el.scrollTop);
    const horizontal = await root.locator('.sw-phone-works').evaluate(el => el.scrollLeft);
    expect(top).toBeGreaterThan(layout === 'promenade' ? 0 : 100);
    if (layout === 'promenade') expect(horizontal).toBeGreaterThan(100);
    await target.click();
    await expect(root.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(0);
    await expect(root.locator('.sw-phone-byline')).toHaveText('Mara Vale');
    await page.screenshot({ path: info.outputPath('work.png') });
    await root.getByRole('button', { name: 'Manage work', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Manage work' })).toBeVisible();
    expect(await root.locator('.sw-phone-chrome').evaluate(el => !!el.closest('[inert]'))).toBe(true);
    await page.getByRole('button', { name: 'Close Manage work' }).click();
    await root.locator('.sw-phone-chrome button').first().click();
    await expect(root.locator('.sw-phone-home')).toBeVisible();
    await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeCloseTo(top, 0);
    if (layout === 'promenade') await expect.poll(() => root.locator('.sw-phone-works').evaluate(el => el.scrollLeft)).toBeCloseTo(horizontal, 0);
    await root.getByRole('button', { name: 'Open Verse menu' }).click();
    await expect(page.locator('.rd-command-page')).toBeVisible();
    await expect(page.locator('.rd-command-page').getByText(palette === 'whiteCube' ? 'White Cube' : 'Moss Atelier', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exit Verse', exact: true })).toBeVisible();
    const wall = await root.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(await page.locator('.rd-command-page').evaluate(el => getComputedStyle(el).backgroundColor)).toBe(wall);
    expect(await page.locator('input:focus').count()).toBe(0);
    await page.screenshot({ path: info.outputPath('menu.png') });
    expect(errors).toEqual([]);
  });
}

for (const layout of layouts) test(`${layout} public wall has no member controls or discussion`, async ({ page }) => {
  const requests = [];
  page.on('request', req => requests.push(new URL(req.url()).pathname));
  await open(page, layout, 'whiteCube', { anonymous: true, role: 'visitor' });
  await expect(page.getByRole('button', { name: 'Open Verse menu' })).toHaveCount(0);
  await page.locator('.sw-phone-piece').first().click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage work' })).toHaveCount(0);
  await expect(page.locator('.sw-discussion')).toHaveCount(0);
  expect(requests.filter(p => /\/showcase\/.*(?:discussion|view)$|\/resources$/.test(p))).toEqual([]);
});

for (const layout of layouts) test(`${layout} large text, horizontal return and native Back owner`, async ({ page }, info) => {
  await open(page, layout, 'mossAtelier');
  await page.evaluate(() => {
    const sizes = [...document.querySelectorAll('.sw-phone *')].map(el => [el, parseFloat(getComputedStyle(el).fontSize)]);
    for (const [el, size] of sizes) el.style.setProperty('font-size', `${size * 2}px`, 'important');
  });
  const root = page.locator('.sw-phone');
  expect(await root.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('large-home.png') });
  const list = root.locator('.sw-phone-works');
  if (layout === 'promenade') await list.evaluate(el => el.scrollLeft = el.scrollWidth);
  const target = list.locator('button').last();
  await target.scrollIntoViewIfNeeded();
  const position = await list.evaluate(el => el.scrollLeft);
  await target.click();
  await expect(root.locator('[data-role="showcase-workview"]')).toBeVisible();
  await page.evaluate(async () => { const path = '/src/platform/backStack.js'; const { dismissNativeTop } = await import(path); dismissNativeTop(); });
  await expect(root.locator('.sw-phone-home')).toBeVisible();
  await expect.poll(() => list.evaluate(el => el.scrollLeft)).toBeCloseTo(position, 0);
});

test('member shares use the server canonical URL, never the WebView origin', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.__copied = text; } } }));
  await open(page, 'homeRail', 'whiteCube');
  await page.route('**/showcase/share', route => route.fulfill({ json: { url: 'https://rorasocial.com/s/verse/990701/atelier', path: '/s/verse/990701/atelier', publiclyReadable: true, setupPersisted: true } }));
  await page.evaluate(async () => { const path = '/src/commands/runtimeEventBridge.js'; await import(path); window.dispatchEvent(new CustomEvent('rora:showcase-action', { detail: { action: 'share-wall' } })); });
  await expect.poll(() => page.evaluate(() => window.__copied)).toBe('https://rorasocial.com/s/verse/990701/atelier');
});

test('a definitive runtime denial removes an already open work', async ({ page }) => {
  await open(page, 'homeRail', 'whiteCube');
  await page.locator('.sw-phone-piece').first().click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
  await page.route('**/showcase/runtime', route => route.fulfill({ status: 404, json: { code: 'SHOWCASE_NOT_FOUND', error: 'Showcase not found.' } }));
  await page.route('**/showcase/share', route => route.fulfill({ json: { url: 'https://rorasocial.com/s/verse/990701', publiclyReadable: false } }));
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    window.dispatchEvent(new CustomEvent('rora:showcase-action', { detail: { action: 'share-wall' } }));
  });
  await expect(page.getByText('This gallery is unavailable', { exact: true })).toBeVisible();
  await expect(page.locator('[data-role="showcase-workview"]')).toHaveCount(0);
  await expect(page.locator('.sw-phone-piece')).toHaveCount(0);
});

test('Showcase setup command opens the nested task page', async ({ page }) => {
  await open(page, 'homeRail', 'whiteCube');
  await page.getByRole('button', { name: 'Open Verse menu' }).click();
  await page.getByPlaceholder('Search commands').fill('Open setup checklist');
  await page.getByRole('button', { name: /^Open setup checklist/ }).click();
  await expect(page.locator('[data-role="command-panel-setup"]')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Verse menu' }).click();
  await expect(page.getByRole('button', { name: 'Exit Verse', exact: true })).toBeVisible();
});

for (const layout of layouts) for (const width of [900, 1440]) test(`${layout} existing layout retained at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await mockAuthenticatedApi(page);
  await mockFixtureArt(page);
  await mockShowcaseApi(page, { role: 'owner', onboarding: false, layoutKey: `showcase.layout.${layout}.v1` });
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed`);
  await expect(page.locator('[data-showcase-layout-root]')).toBeVisible();
  await expect(page.locator('.sw-phone')).toHaveCount(0);
  const work = page.locator('[data-work-id]').first();
  await work.click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
  await page.getByRole('button', { name: 'Back to wall', exact: true }).click();
  await expect(page.locator('[data-role="showcase-workview"]')).toHaveCount(0);
});
