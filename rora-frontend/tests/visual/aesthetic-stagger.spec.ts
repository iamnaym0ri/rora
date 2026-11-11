import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { mockAuthenticatedApi } from './helpers';
import { mockAestheticLargeScreen } from './aestheticLargeScreenMock';
import { image } from './aestheticPhonePhase7Mock';

const evidence = process.env.RORA_AESTHETIC_EVIDENCE_DIR || 'test-results/aesthetic-desktop';

async function prepare(page: Page) {
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await mockAuthenticatedApi(page);
  await mockAestheticLargeScreen(page, { feedMode: 'media-heavy' });
  await page.addInitScript(() => { localStorage.setItem('rora.tutorial.dismissed', 'true'); Date.now = () => 1794355200000; });
}

async function geometry(page: Page) {
  return page.locator('.rora-large-masonry[data-rora-masonry-limit] .feed-list').evaluate(list => {
    const bounds = list.getBoundingClientRect();
    const scale = bounds.width / (list as HTMLElement).offsetWidth;
    return [...list.children].map(card => {
      const box = card.getBoundingClientRect();
      const media = card.querySelector('.fc-media')?.getBoundingClientRect();
      return { x: (box.left - bounds.left) / scale, y: (box.top - bounds.top) / scale, width: box.width / scale, height: box.height / scale, mediaHeight: media ? media.height / scale : null, position: getComputedStyle(card).position, fitsList: box.bottom <= bounds.bottom + 1 };
    });
  });
}

for (const device of [
  { name: 'desktop', width: 1920, height: 1080, columns: 3, touch: false },
  { name: 'ipad-portrait', width: 820, height: 1180, columns: 2, touch: true },
  { name: 'ipad-landscape', width: 1180, height: 820, columns: 2, touch: true },
]) {
  test(`masonry feed remains in flow, paginates and opens posts: ${device.name}`, async ({ browser }) => {
    const viewport = { width: device.width, height: device.height };
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport, screen: viewport, hasTouch: device.touch, isMobile: device.touch });
    const page = await context.newPage();
    const errors: string[] = [], desktopFiles: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (request.url().includes('/src/desktop/')) desktopFiles.push(request.url()); });
    await prepare(page);
    const cursors: string[] = [];
    await page.route('**/verses/feed?**', route => {
      const url = new URL(route.request().url());
      const cursor = url.searchParams.get('cursor') || '';
      cursors.push(cursor);
      const offset = cursor === 'page-2' ? 12 : 0;
      return route.fulfill({ json: {
        ok: true,
        items: Array.from({ length: 12 }, (_, index) => ({
          id: `post-${offset + index}`, text: `Feed post ${offset + index}`,
          media: [{ url: image(`F${offset + index}`, '#11070a', index % 2 ? '#7fbfad' : '#f0a18a'), type: 'image' }],
          author: { id: 'sub-200', username: 'rora' }, metrics: { likeCount: 2, commentCount: 1 },
        })),
        nextCursor: offset ? null : 'page-2',
      } });
    });
    await page.goto('/verse/aesthetics/feed');
    const list = page.locator('.rora-large-masonry[data-rora-masonry-limit] .feed-list');
    await expect(list).toHaveCSS('column-count', String(device.columns));
    await expect(page.locator('.feed-card')).toHaveCount(12);
    await page.locator('.feed-scroll').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(page.locator('.feed-card')).toHaveCount(24);
    expect(cursors).toContain('page-2');
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(async () => (await geometry(page)).filter(card => card.mediaHeight && card.height < card.mediaHeight + 5).length).toBe(24);
    const boxes = await geometry(page);
    fs.mkdirSync(evidence, { recursive: true });
    fs.writeFileSync(`${evidence}/masonry-${device.name}.json`, JSON.stringify({ boxes, cursors }, null, 2));
    expect(boxes.every(card => card.position !== 'absolute' && card.position !== 'fixed' && card.fitsList)).toBe(true);
    expect(Math.max(...boxes.map(card => card.height)) - Math.min(...boxes.map(card => card.height))).toBeGreaterThan(30);
    const starts = [...new Set(boxes.map(card => Math.round(card.x)))];
    expect(starts.length).toBe(device.columns);
    const columns = starts.map(x => boxes.filter(card => Math.abs(card.x - x) < 1).sort((a, b) => a.y - b.y));
    const openingHeights = columns.map(column => column[0].height);
    expect(Math.max(...openingHeights) - Math.min(...openingHeights)).toBeGreaterThan(30);
    for (const column of columns) {
      expect(column.length).toBeGreaterThan(2);
      for (let i = 1; i < column.length; i++) {
        const gap = column[i].y - column[i - 1].y - column[i - 1].height;
        expect(gap).toBeGreaterThanOrEqual(10);
        expect(gap).toBeLessThan(32);
      }
    }
    fs.mkdirSync(evidence, { recursive: true });
    fs.writeFileSync(`${evidence}/masonry-${device.name}.json`, JSON.stringify({ boxes, cursors }, null, 2));
    await page.locator('.feed-scroll').evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: `${evidence}/masonry-${device.name}.png`, animations: 'disabled' });
    await page.locator('.feed-card').last().scrollIntoViewIfNeeded();
    await expect(page.locator('.feed-card').last()).toBeInViewport();
    // Reflow on rotation/resize must preserve the column limit and fit the viewport.
    await page.setViewportSize({ width: device.touch ? device.height : 1440, height: device.touch ? device.width : 900 });
    await expect(list).toHaveCSS('column-count', String(device.columns));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (device.touch) expect(desktopFiles).toEqual([]);
    // Keyboard activation still opens the same current post viewer.
    await page.locator('.feed-card').first().focus();
    await page.keyboard.press('Enter');
    if (device.touch) {
      await expect(page.getByRole('button', { name: 'Close post', exact: true }).first()).toBeVisible();
      await expect(page.locator('.rora-large-masonry[data-rora-masonry-limit]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Close post', exact: true }).first().click();
      await expect(list).toHaveCSS('column-count', '2');
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('.rora-large-masonry')).toHaveCount(0);
      await expect(page.locator('.av-phone-shell')).toBeVisible();
    } else {
      await expect(page.locator('.v-postFocus-center')).toBeVisible();
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
