import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [], errors = [], external = [], payloads = [];
// Generated 1px colour fixture; never a person's image or real account.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUNsAAAAASUVORK5CYII=', 'base64');
try {
  for (const scenario of ['success', 'retry', 'refused', 'unknown', 'account', 'published-lost']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({ scenario, message: error.message }));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); }
      if (/\/health|\/csrf/.test(url.pathname)) return route.fulfill({ json: { ok: true, token: 'fixture-only' } });
      return route.continue();
    });
    try {
      await page.goto('http://127.0.0.1:5246/tests/fixtures/posting227.html');
      await page.locator('textarea').first().fill('Shapes #fixture');
      await page.locator('input[type=file]').first().setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: png });
      await page.waitForFunction(() => !!window.fixture.finishUpload);
      if (['retry', 'unknown', 'refused', 'published-lost'].includes(scenario)) await page.evaluate(mode => { window.fixture.mode = ['refused', 'published-lost'].includes(mode) ? mode : 'lost'; }, scenario);
      await page.getByRole('button', { name: 'Post', exact: true }).click();
      await expect(page.getByTestId('route')).toHaveText('/feed');
      await expect(page.getByRole('progressbar', { name: 'Posting progress' })).toHaveAttribute('value', '45');
      await expect(page.locator('[data-testid=author-posts] [data-post-id]')).toHaveAttribute('data-post-id', /^local:/);
      const text = await page.locator('.verse-posting-island').innerText(); expect(text).toBe('Posting…');
      // The first receipt has not arrived. Local author focus remains viewable,
      // while it cannot create server events, comments, saves, reports or links.
      if (scenario === 'success') {
        await page.locator('[data-testid=author-posts] button').click();
        await expect(page.locator('[data-action=like]')).toBeDisabled();
        const paths = await page.evaluate(() => window.fixture.calls.map(c => c.url));
        expect(paths.some(path => path === '/verses/feed/item' || path === '/verses/feed/event' || path.includes('/boards'))).toBe(false);
      } else await page.getByRole('button', { name: 'Navigate elsewhere' }).click();
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.finishUpload(); });
      await page.waitForFunction(() => !!window.fixture.finishCreate);
      await expect(page.getByRole('progressbar')).toHaveAttribute('value', '90');
      if (scenario === 'account') await page.evaluate(() => window.fixture.resetAccount());
      await page.evaluate(() => { window.fixture.deferCreate = false; window.fixture.finishCreate(); });
      if (scenario === 'success') {
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        await expect(page.locator('.rora-confirmation-pill')).toContainText('Posted');
        await expect(page.locator('[data-role=phone-post-focus]')).toHaveAttribute('data-post-id', '501');
        await expect(page.locator('[data-action=like]')).toBeEnabled();
        payloads.push(await page.evaluate(() => ({ create: window.fixture.creates[0], upload: window.fixture.upload })));
      } else if (scenario === 'account') {
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        await expect(page.locator('.rora-confirmation-pill')).toHaveCount(0);
      } else {
        await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
        await expect(page.getByTestId('route')).toHaveText('/elsewhere');
        const before = await page.evaluate(() => window.fixture.creates);
        expect(before).toHaveLength(1);
        await page.evaluate(mode => { window.fixture.mode = 'ok'; window.fixture.readUnknown = mode === 'unknown'; }, scenario);
        await page.getByRole('button', { name: 'Try again', exact: true }).click();
        if (scenario === 'retry') {
          await expect(page.locator('.verse-posting-island')).toHaveCount(0);
          const after = await page.evaluate(() => window.fixture.creates);
          expect(after).toHaveLength(2); expect(after[1]).toEqual(before[0]);
          await expect(page.getByTestId('route')).toHaveText('/elsewhere');
        } else {
          await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
          if (scenario === 'published-lost') {
            await expect(page.locator('.rora-confirmation-pill')).toHaveCount(0);
            expect(await page.evaluate(() => window.fixture.drafts().some(row => row.key.startsWith('composer-stage:') && row.value.submitted))).toBe(true);
          }
          expect(await page.evaluate(() => window.fixture.creates.length)).toBe(1);
          expect(await page.evaluate(() => window.fixture.drafts().length)).toBeGreaterThan(0);
          await page.getByRole('button', { name: 'Dismiss posting error' }).click();
          await expect(page.locator('.verse-posting-island')).toHaveCount(0);
          expect(await page.evaluate(() => window.fixture.drafts().length)).toBeGreaterThan(0);
        }
      }
      results.push({ scenario, pass: true });
    } catch (error) {
      results.push({ scenario, pass: false, error: error.message, text: await page.locator('body').innerText().catch(() => '') });
      process.exitCode = 1;
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length) process.exitCode = 1;
writeFileSync(process.argv[2], JSON.stringify({ results, errors, external, payloads }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ results: results.map(({ scenario, pass, error }) => ({ scenario, pass, error })), errors, external }, null, 2) + '\n');
