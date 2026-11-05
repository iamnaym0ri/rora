import { test, expect } from '@playwright/test';

const views = [
  ['fixture-grunge', '.v-postFocus'], ['aesthetics', '[data-role="phone-post-focus"]'],
  ['reader', '[data-role="reader-view"]'], ['showcase', '[data-role="showcase-workview"]'],
  ['atlas', '[data-role="entry-ledger"]'], ['discovery', '[data-role="dl-detail"]'],
];
test.beforeEach(async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 896 });
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await page.addInitScript(() => {
    (window as any).focusLanding = true;
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = ':root, .rora-verse-runtime { --verse-safe-top: 42px !important; scroll-behavior: smooth; }';
      document.head.append(style);
    });
  });
});
for (const [recipe, selector] of views) for (const width of [360, 390, 414]) for (const entry of ['cold', 'warm', 'nested']) {
  test(`${recipe} ${entry} visible landing ${width}`, async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width, height: 896 });
    await page.emulateMedia({ reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
    const prefix = ['fixture-grunge', 'aesthetics'].includes(recipe) ? '/verse/' : '/landing/';
    const path = `${prefix}${recipe}/feed${entry === 'nested' ? '/item?postId=9001' : '?focusPostId=9001'}`;
    if (entry === 'warm') {
      await page.goto(`${prefix}${recipe}/feed`);
      await page.waitForFunction(() => (window as any).focusFixture);
      await page.evaluate(path => (window as any).focusFixture.goto(path), path);
    } else await page.goto(path);
    const focus = page.locator(selector);
    await expect(focus).toHaveCount(1);
    // No click, scrollIntoView or Playwright visibility helper can repair the
    // viewport for this assertion: inspect the initial actual component box.
    await expect.poll(() => focus.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(150);
    const bounds = await focus.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(recipe === 'aesthetics' ? 0 : 40);
    expect(bounds!.y + Math.min(bounds!.height, 48)).toBeLessThan(896);
    expect(errors).toEqual([]);
    if (recipe === 'fixture-grunge' && width === 414 && entry === 'cold') await page.screenshot({ path: '../output/playwright/focus-landing225/generic-414.png' });
  });
}

test('an open overlay defers alignment without dismissal or focus theft', async ({ page }) => {
  await page.goto('/landing/atlas/feed');
  await page.evaluate(() => {
    const dialog = document.createElement('dialog'); dialog.id = 'existing-layer';
    dialog.innerHTML = '<button autofocus>Keep working</button>'; document.body.append(dialog); dialog.showModal();
    (window as any).focusFixture.goto('/landing/atlas/feed?focusPostId=9001');
  });
  const focus = page.locator('[data-role="entry-ledger"]');
  await expect(focus).toHaveCount(1);
  expect(await focus.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(896);
  await expect(page.locator('#existing-layer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep working' })).toBeFocused();
  await page.evaluate(() => document.getElementById('existing-layer')?.remove());
  await expect.poll(() => focus.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(150);
});

test('an active editor defers the landing until blur', async ({ page }) => {
  await page.goto('/landing/atlas/feed');
  await page.evaluate(() => {
    const input = document.createElement('input'); input.id = 'existing-editor';
    input.style.position = 'fixed'; input.style.top = '0'; document.body.append(input); input.focus();
    (window as any).focusFixture.goto('/landing/atlas/feed?focusPostId=9001');
  });
  const focus = page.locator('[data-role="entry-ledger"]');
  await expect(focus).toHaveCount(1);
  expect(await focus.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(896);
  await expect(page.locator('#existing-editor')).toBeFocused();
  await page.locator('#existing-editor').evaluate((el: HTMLInputElement) => el.blur());
  await expect.poll(() => focus.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(150);
});

test('user scroll retires a deferred landing', async ({ page }) => {
  await page.goto('/landing/atlas/feed');
  await page.evaluate(() => {
    const dialog = document.createElement('dialog'); dialog.id = 'existing-layer';
    dialog.textContent = 'Existing overlay'; document.body.append(dialog); dialog.showModal();
    (window as any).focusFixture.goto('/landing/atlas/feed?focusPostId=9001');
  });
  const focus = page.locator('[data-role="entry-ledger"]'); await expect(focus).toHaveCount(1);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(100);
  const top = await focus.evaluate(el => el.getBoundingClientRect().top);
  await page.evaluate(() => document.getElementById('existing-layer')?.remove());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await focus.evaluate(el => el.getBoundingClientRect().top)).toBe(top);
  expect(top).toBeGreaterThan(896);
});

test('completed landing leaves later user scrolling alone', async ({ page }) => {
  await page.goto('/verse/fixture-grunge/feed?focusPostId=9001');
  const focus = page.locator('.v-postFocus');
  await expect.poll(() => focus.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(150);
  await expect.poll(() => new URL(page.url()).search).toBe('');
  await focus.evaluate(el => {
    for (let node = el.parentElement; node; node = node.parentElement) node.scrollTo({ top: 0, behavior: 'instant' });
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  expect(await focus.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(896);
  const top = await focus.evaluate(el => el.getBoundingClientRect().top);
  await page.evaluate(() => {
    const notice = document.createElement('span'); notice.textContent = 'Unrelated update'; document.body.append(notice);
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await focus.evaluate(el => el.getBoundingClientRect().top)).toBe(top);
});

test('leaving the destination cancels a deferred landing', async ({ page }) => {
  await page.goto('/landing/atlas/feed');
  await page.evaluate(() => {
    const dialog = document.createElement('dialog'); dialog.id = 'existing-layer';
    dialog.textContent = 'Existing overlay'; document.body.append(dialog); dialog.showModal();
    (window as any).focusFixture.goto('/landing/atlas/feed?focusPostId=9001');
  });
  await expect(page.locator('[data-role="entry-ledger"]')).toHaveCount(1);
  await page.evaluate(() => (window as any).focusFixture.goto('/landing/atlas/profile'));
  await expect(page.locator('[data-role="entry-ledger"]')).toHaveCount(0);
  await page.evaluate(() => document.getElementById('existing-layer')?.remove());
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
