import { test, expect, Page, Locator } from '@playwright/test';

const generic = '.v-postFocus';
const phone = '[data-role="phone-post-focus"]';
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort());
  // Bound the old relative-wildcard loop in the negative control so even its
  // broken page can be closed. Successful navigation never reaches this cap.
  await page.addInitScript(() => {
    let replaces = 0;
    const replace = history.replaceState.bind(history);
    history.replaceState = (...args) => {
      if (++replaces > 50) throw Error('Fixture detected a route replacement loop');
      return replace(...args);
    };
  });
});
async function hit(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const result = await target.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { width: r.width, height: r.height, hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
  });
  expect(result.hit).toBe(true);
  expect(result.width).toBeGreaterThanOrEqual(48);
  expect(result.height).toBeGreaterThanOrEqual(48);
}
async function edgeBack(page: Page) {
  // Website starts at x>=24; native uses the same recognizer from x=0.
  await page.evaluate(() => {
    const target = document.elementFromPoint(28, 200)!;
    const send = (type: string, x: number) => {
      const touch = new Touch({ identifier: 1, target, clientX: x, clientY: 200 });
      target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
        touches: type === 'touchend' ? [] : [touch], changedTouches: [touch] }));
    };
    send('touchstart', 28); send('touchmove', 75); send('touchmove', 220); send('touchend', 260);
  });
}

for (const slug of ['fixture-grunge', 'aesthetics']) {
  for (const width of [360, 390, 430]) for (const font of [16, 32]) {
    test(`${slug} actions ${width}px text ${font}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/verse/${slug}/feed${slug === 'aesthetics' ? '?focusPostId=9001' : ''}`);
      if (slug !== 'aesthetics') await page.getByRole('button', { name: 'Open fixture post' }).click();
      const focus = page.locator(slug === 'aesthetics' ? phone : generic);
      await expect(focus).toBeVisible();
      await page.addStyleTag({ content: `html { font-size: ${font}px !important; }` });
      if (slug === 'aesthetics') {
        await hit(focus.getByRole('button', { name: 'Close post', exact: true }));
        for (const action of ['like', 'comment', 'share']) await hit(focus.locator(`[data-action="${action}"]`).first());
        await focus.getByRole('button', { name: 'Post actions' }).click();
        await hit(page.getByRole('button', { name: 'Remove post', exact: true }));
        await page.getByRole('button', { name: 'Remove post', exact: true }).click();
        await hit(page.getByRole('button', { name: 'Keep', exact: true }));
        await page.getByRole('button', { name: 'Keep', exact: true }).click();
        await hit(page.getByRole('button', { name: 'Close actions' }));
        await page.getByRole('button', { name: 'Close actions' }).click();
      } else {
        const panels = await focus.locator('.v-postFocus-grid > *').evaluateAll(els => els.map(x => x.getBoundingClientRect().toJSON()));
        for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
          expect(Math.min(panels[i].bottom, panels[j].bottom) - Math.max(panels[i].top, panels[j].top)).toBeLessThanOrEqual(0);
        }
        await hit(focus.getByRole('button', { name: 'Remove post', exact: true }));
        await focus.getByRole('button', { name: 'Remove post', exact: true }).click();
        await hit(focus.getByRole('button', { name: 'Remove', exact: true }));
        await focus.getByRole('button', { name: 'Keep', exact: true }).click();
        await hit(focus.getByRole('button', { name: 'Like post', exact: true }));
        await focus.getByRole('button', { name: 'Like post', exact: true }).click();
        await hit(focus.getByRole('button', { name: /^Comments/ }));
        await focus.getByRole('button', { name: /^Comments/ }).click();
        await page.evaluate(() => (window as any).focusFixture.back());
        await hit(focus.getByRole('button', { name: /^Share/ }));
        await hit(focus.getByRole('button', { name: 'Close post', exact: true }).last());
        await focus.getByRole('button', { name: 'Close post', exact: true }).last().click();
        await expect(page.locator('[data-fixture-origin="feed"]')).toBeVisible();
      }
      expect(await page.evaluate(() => (window as any).focusFixture.fixture.calls.filter(x => x.method === 'DELETE'))).toEqual([]);
    });
  }
  for (const path of ['feed?focusPostId=9001', 'feed/item?postId=9001']) {
    for (const entry of ['cold', 'warm']) test(`${slug} ${entry} ${path}`, async ({ page }) => {
      const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      if (entry === 'warm') {
        await page.goto(`/verse/${slug}/feed`);
        await page.waitForFunction(() => (window as any).focusFixture?.location.state?.verseId);
        await page.evaluate(path => (window as any).focusFixture.goto(path), `/verse/${slug}/${path}`);
      } else await page.goto(`/verse/${slug}/${path}`);
      await expect(page.locator(slug === 'aesthetics' ? phone : generic)).toBeVisible();
      await expect(page.getByText('[sweep-test] local focus fixture', { exact: false }).first()).toBeVisible();
      expect(page.url()).not.toContain('/feed/feed');
      expect(errors).toEqual([]);
      expect(await page.evaluate(() => (window as any).focusFixture.fixture.calls.filter(x => x.url === '/verses/feed/item').at(-1)?.params.postId)).toBe('9001');
    });
  }
}
for (const origin of ['feed', 'profile']) test(`generic internal edge Back restores ${origin}`, async ({ page }) => {
  await page.goto(`/verse/fixture-grunge/${origin}`);
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await expect(page.locator(generic)).toBeVisible();
  await edgeBack(page);
  await expect(page.locator(generic)).toHaveCount(0);
  await expect(page.locator(`[data-fixture-origin="${origin}"]`)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/verse/fixture-grunge/${origin}`);
  await edgeBack(page);
  expect(new URL(page.url()).pathname).toBe(`/verse/fixture-grunge/${origin}`);
});
test('unknown nested path returns once to Verse home', async ({ page }) => {
  await page.goto('/verse/fixture-grunge/feed/item/unknown');
  await expect(page.locator('[data-fixture-origin="feed"]')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/verse/fixture-grunge/feed');
});
test('authorized local Remove closes focus; another author has no Remove', async ({ page }) => {
  await page.goto('/verse/fixture-grunge/feed');
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await page.getByRole('button', { name: 'Remove post', exact: true }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator(generic)).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).focusFixture.fixture.deleted)).toBe(true);
  await page.evaluate(() => { (window as any).focusFixture.fixture.other = true; });
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await expect(page.locator(generic)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove post', exact: true })).toHaveCount(0);
});
test('denied post fetch never supplies author actions or a write', async ({ page }) => {
  await page.goto('/verse/fixture-grunge/feed');
  await page.getByRole('button', { name: 'Open fixture post' }).waitFor();
  await page.evaluate(() => { (window as any).focusFixture.fixture.denied = true; });
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await expect(page.locator(generic)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove post', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).focusFixture.fixture.calls.filter(x => x.method !== 'GET' && !x.url.startsWith('/verses/enter/')))).toEqual([]);
});

test('post edit overlay takes Back before the underlying focus', async ({ page }) => {
  await page.goto('/verse/fixture-grunge/profile');
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await page.getByRole('button', { name: 'Edit post', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => (window as any).focusFixture.back());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator(generic)).toBeVisible();
  await page.evaluate(() => (window as any).focusFixture.back());
  await expect(page.locator('[data-fixture-origin="profile"]')).toBeVisible();
});
test('generic image focus at narrow large text keeps Remove and Close reachable', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto('/verse/fixture-grunge/feed');
  await page.getByRole('button', { name: 'Open fixture post' }).waitFor();
  await page.evaluate(() => { (window as any).focusFixture.fixture.media = true; });
  await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await expect(page.locator('.v-postFocus-center img')).toBeVisible();
  await hit(page.getByRole('button', { name: 'Remove post', exact: true }));
  await hit(page.getByRole('button', { name: 'Close post', exact: true }).last());
});
