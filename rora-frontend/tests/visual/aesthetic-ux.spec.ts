import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import { mockAuthenticatedApi } from './helpers';
import { mockAestheticLargeScreen } from './aestheticLargeScreenMock';

const evidence = process.env.RORA_AESTHETIC_EVIDENCE_DIR || 'test-results/aesthetic-ux';
const scope = '.rora-verse-runtime[data-aesthetic-large="desktop"]';

async function prepare(page: Page, feedMode: 'media-heavy' | 'empty' | 'error' = 'media-heavy') {
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await mockAuthenticatedApi(page);
  await mockAestheticLargeScreen(page, { accountId: 1001, feedMode });
  await page.route('**/rora/main/held-text**', route => route.fulfill({ json: { ok: true, items: [], nextCursor: null } }));
  await page.addInitScript(() => { localStorage.setItem('rora.tutorial.dismissed', 'true'); Date.now = () => 1794355200000; });
}

async function feed(page: Page) {
  await page.goto('/verse/aesthetics/feed');
  await expect(page.locator(scope)).toBeVisible();
  await expect(page.locator('.af-toolbar')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function snapshot(page: Page, name: string) {
  await page.waitForTimeout(250); // Let route/overlay transitions settle before measuring.
  const data = await page.evaluate(() => {
    const measure = (element: Element) => {
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      const el = element as HTMLElement;
      return {
        tag: el.tagName, class: el.className, role: el.getAttribute('role'), label: el.getAttribute('aria-label'),
        x: rect.x, y: rect.y, width: rect.width, height: rect.height, bottom: rect.bottom,
        clientHeight: el.clientHeight, scrollHeight: el.scrollHeight, scrollTop: el.scrollTop,
        overflowY: style.overflowY, display: style.display, flex: style.flex, minHeight: style.minHeight,
      };
    };
    return {
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth },
      panels: [...document.querySelectorAll('.region-left, .region-center, .region-right, .region-right .v-block, .region-right .v-block-b, .region-right .atrk, .feed-scroll, .feed-empty, .feed-error, .v-overlay-root, .v-overlay-panel, .v-nav-searchDrop')].map(measure),
      buttons: [...document.querySelectorAll('button, [role="button"], input, textarea')].filter(el => el.getBoundingClientRect().width).map(el => ({ ...measure(el), text: (el.textContent || '').trim().slice(0, 65), title: el.getAttribute('title'), tabIndex: (el as HTMLElement).tabIndex })),
    };
  });
  fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(`${evidence}/${name}.json`, JSON.stringify(data, null, 2));
  await page.screenshot({ path: `${evidence}/${name}.png`, animations: 'disabled' });
  return data;
}

test('audit Aesthetic page and interaction states', async ({ page }) => {
  test.skip(process.env.RORA_AESTHETIC_AUDIT !== '1');
  test.setTimeout(240000);
  await prepare(page);
  const errors: string[] = [], actions: { name: string; result: string }[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const visit = async (name: string, action: () => Promise<unknown>) => {
    try { await action(); await snapshot(page, name); actions.push({ name, result: 'opened' }); }
    catch (error) { actions.push({ name, result: String(error) }); }
  };
  await feed(page);
  await snapshot(page, 'feed-1280');
  const axe = await new AxeBuilder({ page }).include(scope).withTags(['wcag2a', 'wcag2aa']).analyze();
  fs.writeFileSync(`${evidence}/accessibility.json`, JSON.stringify(axe.violations.map(({ id, impact, description, nodes }) => ({ id, impact, description, nodes: nodes.map(({ html, target, failureSummary }) => ({ html, target, failureSummary })) })), null, 2));
  await visit('right-scroll', async () => {
    const box = (await page.locator('.region-right').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(300);
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await snapshot(page, 'feed-1920');
  await page.setViewportSize({ width: 1280, height: 720 });
  await visit('search', async () => {
    await page.locator('.v-nav-search').fill('@aurora');
    await expect(page.locator('.v-nav-searchDrop')).toBeVisible();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.v-nav-searchDrop')).toHaveCount(0);
  await visit('composer', async () => {
    await page.getByRole('button', { name: 'Create post', exact: true }).click();
    await expect(page.locator('.v-overlay-root')).toBeVisible();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.v-overlay-root')).toHaveCount(0);
  await visit('tracker', async () => {
    await page.locator('.atrk-openBtn').click();
    await expect(page.locator('.v-overlay-root')).toBeVisible();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.v-overlay-root')).toHaveCount(0);
  await visit('activity', async () => {
    await page.locator('.v-nav-right [title="activity"]').click();
    await expect(page.locator('.v-overlay-root')).toBeVisible();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.v-overlay-root')).toHaveCount(0);
  await visit('explore', async () => {
    await page.getByRole('button', { name: 'Find a vibe — open Explore', exact: true }).click();
    await expect(page.locator('.af-title')).toHaveText('Explore');
  });
  await feed(page);
  await visit('profile', async () => {
    await page.locator('.v-nav-right [title="open profile"]').click();
    await expect(page.locator('.aprof')).toBeVisible();
  });
  await feed(page);
  await visit('post', async () => {
    await page.locator('.feed-card').first().click();
    await expect(page.locator('.v-postFocus-center')).toBeVisible();
  });
  await feed(page);
  await visit('chatroom', async () => {
    await page.getByRole('button', { name: /main.*PUBLIC/i }).click({ timeout: 3000 });
    await page.waitForTimeout(350);
  });
  for (const route of ['messages', 'settings']) {
    await visit(route, async () => {
      await page.goto(`/verse/aesthetics/${route}`);
      await expect(page.locator(`${scope} .v-nav-titleText`).first()).toHaveText(route === 'messages' ? 'Messages' : 'Settings');
      if (route === 'settings') await expect(page.locator('.vs-right-header')).toBeVisible();
    });
  }
  fs.writeFileSync(`${evidence}/crawl.json`, JSON.stringify({ actions, errors }, null, 2));
});

for (const state of ['empty', 'error'] as const) {
  test(`audit feed ${state} state`, async ({ page }) => {
    test.skip(process.env.RORA_AESTHETIC_AUDIT !== '1');
    await prepare(page, state); await feed(page);
    await expect(page.locator(state === 'empty' ? '.feed-empty' : '.feed-error')).toBeVisible();
    await snapshot(page, `feed-${state}`);
  });
}

async function closeOverlay(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('.v-overlay-root')).toHaveCount(0);
}

async function wheelWithin(page: Page, selector: string, delta = 2000) {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, delta);
}

for (const size of [{ width: 1280, height: 720 }, { width: 1440, height: 600 }, { width: 1920, height: 1080 }]) {
  test(`right rail scrolls independently and tracker remains usable at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await prepare(page); await feed(page);
    const rail = page.locator('.region-right');
    await expect(page.locator('.atrk-openBtn')).toBeAttached();
    await wheelWithin(page, '.region-right');
    await expect.poll(() => rail.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await expect(page.locator('.atrk-openBtn')).toBeInViewport();
    expect(await page.locator('.feed-scroll').evaluate(el => el.scrollTop)).toBe(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.locator('.atrk-openBtn').click();
    await expect(page.locator('.atrkOverlay__title')).toBeVisible();
    await page.waitForTimeout(300);
    const header = page.locator('.atrkOverlay__top');
    const subtitle = page.locator('.atrkV3ov__subtitle');
    const h = (await header.boundingBox())!, s = (await subtitle.boundingBox())!;
    expect(s.y + s.height).toBeLessThanOrEqual(h.y + h.height);
    await wheelWithin(page, '.atrkOverlay__body');
    const bodyOverflows = await page.locator('.atrkOverlay__body').evaluate(el => el.scrollHeight > el.clientHeight);
    if (bodyOverflows) await expect.poll(() => page.locator('.atrkOverlay__body').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await expect(page.locator('.atrkOverlay__close')).toBeInViewport();
    await closeOverlay(page);
    await expect(page.locator('.atrk-openBtn')).toBeFocused();
    await snapshot(page, `right-rail-${size.width}x${size.height}`);
  });
}

test('profile, search results and post controls work from the keyboard', async ({ page }) => {
  await prepare(page); await feed(page);
  const search = page.getByRole('textbox', { name: 'Search users or aesthetics' });
  await search.focus();
  await search.fill('soft light');
  const result = page.locator('.v-nav-searchRow--cta');
  await expect(result).toBeVisible();
  await search.press('ArrowDown');
  await expect(result).toBeFocused();
  await result.press('Escape');
  await expect(page.locator('.v-nav-searchDrop')).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.press('ArrowDown');
  await expect(result).toBeVisible();
  await search.press('ArrowDown');
  await expect(result).toBeFocused();
  await result.press('Tab');
  await expect(page.locator('.v-nav-searchDrop')).toHaveCount(0);
  const profile = page.getByRole('button', { name: 'Open profile', exact: true });
  await expect(profile).toBeFocused();
  await profile.press('Enter');
  await expect(page.locator('.aprof')).toBeVisible();
  await feed(page);
  await page.locator('.feed-card').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.v-postFocus-center')).toBeVisible();
  const close = page.locator('.v-postFocus-close').first();
  const button = (await close.boundingBox())!, icon = (await close.locator('svg').boundingBox())!;
  expect(Math.abs(button.x + button.width / 2 - icon.x - icon.width / 2)).toBeLessThan(1);
  expect(Math.abs(button.y + button.height / 2 - icon.y - icon.height / 2)).toBeLessThan(1);
  await close.focus(); await page.keyboard.press('Space');
  await expect(page.locator('.feed-card').first()).toBeVisible();
});

for (const state of ['empty', 'error'] as const) {
  test(`feed ${state} content and recovery action are centered`, async ({ page }) => {
    await prepare(page, state); await feed(page);
    const panel = page.locator(state === 'empty' ? '.feed-empty' : '.feed-error');
    await expect(panel).toBeVisible();
    expect(await panel.evaluate(el => getComputedStyle(el).textAlign)).toBe('center');
    const p = (await panel.boundingBox())!, f = (await page.locator('.feed-block').boundingBox())!;
    expect(Math.abs(p.x + p.width / 2 - f.x - f.width / 2)).toBeLessThan(2);
    expect(Math.abs(p.y + p.height / 2 - f.y - f.height / 2)).toBeLessThan(2);
    if (state === 'error') {
      const b = (await panel.getByRole('button', { name: 'Try again' }).boundingBox())!;
      expect(Math.abs(b.x + b.width / 2 - p.x - p.width / 2)).toBeLessThan(2);
    }
  });
}

test('messages placeholder is centered and its feed shortcut has an icon', async ({ page }) => {
  await prepare(page);
  await page.goto('/verse/aesthetics/messages');
  const main = page.locator('.v-messaging > main');
  await expect(main.getByText('Select a conversation')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const p = (await main.getByText('Select a conversation').boundingBox())!, m = (await main.boundingBox())!;
  expect(Math.abs(p.x + p.width / 2 - m.x - m.width / 2)).toBeLessThan(2);
  expect(Math.abs(p.y + p.height / 2 - m.y - m.height / 2)).toBeLessThan(2);
  const home = page.locator('.v-nav-right [title="feed"]');
  await expect(home.locator('svg')).toBeVisible();
  await home.click();
  await expect(page.locator('.af-title')).toBeVisible();
});

test('composer and activity close back to their keyboard trigger', async ({ page }) => {
  await prepare(page); await feed(page);
  for (const trigger of [page.getByRole('button', { name: 'Create post', exact: true }), page.locator('.v-nav-right [title="activity"]')]) {
    await trigger.focus(); await trigger.press('Enter');
    await expect(page.locator('.v-overlay-root')).toBeVisible();
    await expect.poll(() => page.locator('.v-overlay-root').evaluate(el => el.contains(document.activeElement))).toBe(true);
    await closeOverlay(page);
    await expect(trigger).toBeFocused();
  }
});
