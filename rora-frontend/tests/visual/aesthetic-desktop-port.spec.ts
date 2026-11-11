import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import postcss from 'postcss';
import { mockAuthenticatedApi } from './helpers';
import { mockAestheticLargeScreen } from './aestheticLargeScreenMock';

const evidence = process.env.RORA_AESTHETIC_EVIDENCE_DIR || 'test-results/aesthetic-desktop';
const baseline = process.env.RORA_AESTHETIC_CAPTURE_BASELINE === '1';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';
const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

async function prepare(page: Page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
    return route.continue();
  });
  await mockAuthenticatedApi(page);
  await mockAestheticLargeScreen(page);
  await page.addInitScript(() => {
    localStorage.setItem('rora.tutorial.dismissed', 'true');
    Date.now = () => 1794355200000;
  });
}

test('desktop stylesheet cannot match outside the desktop Aesthetic scope', () => {
  const sheet = postcss.parse(fs.readFileSync('src/desktop/aesthetic/aesthetic-desktop.css', 'utf8'));
  sheet.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && rule.parent.name.endsWith('keyframes')) return;
    for (const selector of rule.selectors) {
      expect(selector.startsWith(':root[data-rora-desktop] .rora-verse-runtime[data-aesthetic-large')).toBe(true);
    }
  });
});

for (const width of [1280, 1440, 1920]) {
  test(`desktop restored design and Explore navigation at ${width}`, async ({ page }) => {
    test.skip(baseline);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await prepare(page); await page.goto('/verse/aesthetics/feed');
    const root = page.locator('.rora-verse-runtime[data-aesthetic-large="desktop"]');
    await expect(root).toBeVisible();
    await expect(root.locator('.v-nav-eyebrow')).toHaveText('✦ Aesthetic');
    await expect(root.locator('.v-nav-titleText').first()).toHaveText('Feed');
    await expect(root.getByRole('heading', { name: 'For you', exact: true })).toBeVisible();
    await expect(root.locator('article.feed-card').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${evidence}/desktop-${width}-feed.png`, animations: 'disabled' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await root.getByRole('button', { name: 'Find a vibe — open Explore', exact: true }).click();
    await expect(root.locator('.v-nav-titleText').first()).toHaveText('Explore');
    await expect(root.locator('.af-title')).toHaveText('Explore');
    await page.screenshot({ path: `${evidence}/desktop-${width}-explore.png`, animations: 'disabled' });
    expect(errors).toEqual([]);
  });
}

test('desktop composer, tracker, profile and post focus retain current interactions', async ({ page }) => {
  test.skip(baseline);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page); await page.goto('/verse/aesthetics/feed');
  const root = page.locator('.rora-verse-runtime[data-aesthetic-large="desktop"]');
  await expect(root).toBeVisible();
  const compose = root.getByRole('button', { name: 'Create post', exact: true });
  await compose.click();
  await expect(root.locator('.v-overlay-root[role="dialog"]')).toBeVisible();
  await page.screenshot({ path: `${evidence}/desktop-composer.png`, animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(root.locator('.v-overlay-root')).toHaveCount(0);
  await expect(compose).toBeFocused();
  await root.locator('.atrk-openBtn').click();
  await expect(root.locator('.v-overlay-root')).toBeVisible();
  await page.screenshot({ path: `${evidence}/desktop-tracker.png`, animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(root.locator('.v-overlay-root')).toHaveCount(0);
  await root.locator('.v-nav-right [title="open profile"]').click();
  await expect(root.locator('.aprof')).toBeVisible();
  await page.screenshot({ path: `${evidence}/desktop-profile.png`, animations: 'disabled' });
  await root.locator('article.feed-card').first().click();
  await expect(root.locator('.v-postFocus-center')).toBeVisible();
  expect((await root.locator('.v-postFocus-center').boundingBox())!.width).toBeGreaterThan(260);
  await page.screenshot({ path: `${evidence}/desktop-post-focus.png`, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('resizing desktop into the phone removes the restored presentation', async ({ page }) => {
  test.skip(baseline);
  await prepare(page); await page.goto('/verse/aesthetics/feed');
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
  await expect(page.locator('html[data-rora-desktop]')).toHaveCount(0);
  await expect(page.locator('.av-phone-shell')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(1);
  await expect(page.locator('.av-phone-shell')).toHaveCount(0);
  await page.goto('/main/feed');
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
});

test('desktop messages and settings retain navigation and readable layout', async ({ page }) => {
  test.skip(baseline);
  await prepare(page);
  await mockAestheticLargeScreen(page, { accountId: 1001 });
  await page.route('**/rora/main/held-text**', route => route.fulfill({ json: { ok: true, items: [], nextCursor: null } }));
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [route, title] of [['messages', 'Messages'], ['settings', 'Settings']]) {
    await page.goto(`/verse/aesthetics/${route}`);
    await expect(page.locator('[data-aesthetic-large="desktop"]')).toHaveCount(1);
    await expect(page.locator('.region-topbar .v-nav-titleText')).toHaveText(title);
    if (route === 'settings') {
      await expect(page.locator('.vs-right-header')).toBeVisible();
      await expect(page.locator('.vs-right-header').getByRole('button', { name: 'Reset', exact: true })).toBeEnabled();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${evidence}/desktop-${route}.png`, animations: 'disabled' });
  }
});

test('production-shaped entry without key or slug enables only the predefined Aesthetic port', async ({ page }) => {
  test.skip(baseline);
  await prepare(page);
  await mockAestheticLargeScreen(page, { omitIdentityAliases: true });
  await page.goto('/verse/aesthetics/feed');
  await expect(page.locator('[data-aesthetic-large="desktop"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'For you', exact: true })).toBeVisible();
});

test('a phone requesting a wide desktop site still cannot load the Aesthetic port', async ({ browser }) => {
  test.skip(baseline);
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 900 }, screen: { width: 390, height: 844 }, userAgent: iphone, hasTouch: true, isMobile: true });
  const page = await context.newPage(), requests: string[] = [];
  page.on('request', req => { if (/\/src\/(desktop|tablet|largeScreen)\/aesthetic\//.test(req.url())) requests.push(req.url()); });
  await prepare(page); await page.goto('/verse/aesthetics/feed');
  await expect(page.locator('.verse-surface')).toBeVisible();
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
  expect(requests).toEqual([]);
  await context.close();
});

test('touch tablet retains its shell and never loads desktop files', async ({ browser }) => {
  test.skip(baseline);
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on('request', req => { if (req.url().includes('/src/desktop/')) requests.push(req.url()); });
  await prepare(page); await page.goto('/verse/aesthetics/feed');
  await expect(page.locator('.verse-surface.is-aesthetic-tablet')).toBeVisible();
  await expect(page.locator('.rora-large-masonry[data-rora-masonry-limit="2"] .feed-list')).toBeVisible();
  await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
  expect(requests).toEqual([]);
  await context.close();
});

test('Aesthetic uses the full viewport width with three desktop and two tablet masonry columns', async ({ browser }) => {
  test.setTimeout(120000);
  test.skip(baseline);
  const measurements = [];
  for (const size of [
    { width: 1280, height: 900, touch: false },
    { width: 1440, height: 900, touch: false },
    { width: 1920, height: 1080, touch: false },
    { width: 2560, height: 1080, touch: false },
    { width: 3440, height: 1440, touch: false },
    { width: 3840, height: 2160, touch: false },
    { width: 820, height: 1180, touch: true },
    { width: 1180, height: 820, touch: true },
    { width: 1366, height: 1024, touch: true },
  ]) {
    const context = await browser.newContext({
      baseURL: 'http://127.0.0.1:5173',
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch, isMobile: size.touch, deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const desktopRequests: string[] = [];
    page.on('request', request => { if (request.url().includes('/src/desktop/')) desktopRequests.push(request.url()); });
    await prepare(page); await page.goto('/verse/aesthetics/feed');
    await expect(page.locator(size.touch ? '.verse-surface.is-aesthetic-tablet' : '[data-aesthetic-large="desktop"]')).toBeVisible();
    await expect(page.locator('article.feed-card').first()).toBeVisible();
    await expect(page.locator('.rora-large-masonry[data-rora-masonry-limit] .feed-list')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const geometry = await page.evaluate(() => {
      const box = (selector: string) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      };
      const feedElement = document.querySelector('.block-aestheticFeed .feed-list') as HTMLElement;
      const feed = getComputedStyle(feedElement);
      const card = getComputedStyle(document.querySelector('.block-aestheticFeed .feed-card')!);
      return {
        viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth,
        surface: box('.verse-surface'), grid: box('.layout-grid'), topbar: box('.region-topbar'),
        masonry: { columns: Number(feed.columnCount), display: feed.display, cardBreakInside: card.breakInside },
      };
    });
    measurements.push({ ...size, ...geometry, desktopRequests });
    await page.screenshot({ path: `${evidence}/width-${size.touch ? 'tablet' : 'desktop'}-${size.width}.png`, animations: 'disabled' });
    await context.close();
  }
  fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(`${evidence}/width-measurements.json`, JSON.stringify(measurements, null, 2));
  for (const measurement of measurements) {
    const label = `${measurement.touch ? 'tablet' : 'desktop'} ${measurement.width}×${measurement.height}`;
    expect.soft(measurement.scrollWidth - measurement.viewport, `${label}: no overflow`).toBeLessThanOrEqual(1);
    expect.soft(Math.abs(measurement.grid.left), `${label}: grid left edge`).toBeLessThanOrEqual(1);
    expect.soft(Math.abs(measurement.grid.right - measurement.viewport), `${label}: grid right edge`).toBeLessThanOrEqual(1);
    expect.soft(measurement.masonry.columns, `${label}: masonry column limit`).toBeLessThanOrEqual(measurement.touch ? 2 : 3);
    expect.soft(measurement.masonry.columns, `${label}: populated columns`).toBeGreaterThanOrEqual(measurement.touch ? 2 : 1);
    expect.soft(measurement.masonry.display, `${label}: CSS masonry flow`).toBe('block');
    expect.soft(measurement.masonry.cardBreakInside, `${label}: intact masonry cards`).toBe('avoid');
    if (measurement.touch) expect.soft(measurement.desktopRequests, `${label}: no desktop files`).toEqual([]);
  }
});

for (const device of [
  { name: 'iphone-portrait', width: 390, height: 844, ua: iphone },
  { name: 'iphone-landscape', width: 844, height: 390, ua: iphone },
  { name: 'android-portrait', width: 412, height: 915, ua: android },
  { name: 'android-landscape', width: 915, height: 412, ua: android },
]) {
  test(`phone pixels unchanged: ${device.name}`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: device.width, height: device.height }, screen: { width: device.width, height: device.height }, userAgent: device.ua, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const desktopRequests: string[] = [];
    page.on('request', request => { if (/\/src\/(desktop|tablet|largeScreen)\//.test(request.url())) desktopRequests.push(request.url()); });
    await prepare(page);
    await page.goto('/verse/aesthetics/feed');
    await expect(page.locator('.rora-verse-runtime')).toBeVisible();
    await expect(page.locator('[data-role="tabbar"], .verse-surface').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    const file = `${evidence}/${device.name}-${baseline ? 'before' : 'after'}.png`;
    const shot = await page.screenshot({ path: file, animations: 'disabled' });
    expect(desktopRequests).toEqual([]);
    await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
    if (!baseline) expect(shot.equals(fs.readFileSync(`${evidence}/${device.name}-before.png`))).toBe(true);
    await context.close();
  });
}
