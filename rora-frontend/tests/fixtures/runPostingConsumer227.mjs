import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [], errors = [], external = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUNsAAAAASUVORK5CYII=', 'base64');
try {
  for (const outcome of ['posted', 'removed', 'unavailable', 'legacy', 'conflict']) for (const reload of [false, true]) {
    const scenario = `${outcome}/${reload ? 'reload' : 'unmounted'}`;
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
      await page.goto(`http://127.0.0.1:5246/tests/fixtures/posting227.html?consumer=${outcome}`);
      await page.locator('textarea').first().fill('Kept consumer shapes');
      await page.locator('input[type=file]').first().setInputFiles([
        { name: 'one.png', mimeType: 'image/png', buffer: png }, { name: 'two.png', mimeType: 'image/png', buffer: png },
      ]);
      await page.getByRole('button', { name: 'Post', exact: true }).click();
      await expect(page.getByTestId('route')).toHaveText('/feed');
      await page.waitForFunction(() => !!window.fixture.finishUpload);
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.finishUpload(); });
      await page.waitForFunction(() => !!window.fixture.finishCreate);
      if (reload) await page.evaluate(() => { window.fixture.readUnknown = true; });
      await page.evaluate(() => { window.fixture.deferCreate = false; window.fixture.finishCreate(); });
      if (reload) {
        await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
        await page.reload();
        await expect(page.locator('textarea').first()).toHaveValue('Kept consumer shapes');
        await page.getByRole('button', { name: 'Check again', exact: true }).click();
      }
      if (outcome === 'posted') {
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        if (reload) await expect(page.getByTestId('route')).toHaveText('/feed');
        else {
          await expect(page.locator('.rora-confirmation-pill')).toContainText('Posted');
          await expect(page.locator('[data-testid=author-posts] [data-post-id]')).toHaveAttribute('data-post-id', '501');
        }
        expect(await page.evaluate(() => window.fixture.drafts().some(row => row.key.startsWith('composer-stage:')))).toBe(false);
      } else if (['removed', 'unavailable'].includes(outcome)) {
        const message = outcome === 'removed' ? 'A post was removed.' : 'This post is no longer available.';
        if (!reload) {
          await expect(page.locator('.verse-posting-island')).toContainText(message);
          await page.getByRole('button', { name: 'Try again', exact: true }).click();
          await expect(page.locator('.verse-posting-island')).toContainText(message);
          await page.getByRole('button', { name: 'Dismiss posting error' }).click();
          await page.getByRole('button', { name: 'Reopen composer' }).click();
        }
        await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toBeVisible();
        await expect(page.locator('textarea').first()).toHaveValue('Kept consumer shapes');
        await page.getByRole('button', { name: 'Edit draft', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toHaveCount(0);
        await expect(page.locator('textarea').first()).toHaveValue('Kept consumer shapes');
      } else {
        if (!reload) {
          await page.getByRole('button', { name: 'Dismiss posting error' }).click();
          await page.getByRole('button', { name: 'Reopen composer' }).click();
        }
        await expect(page.getByRole('button', { name: 'Use draft for a new post', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Check again', exact: true }).click();
        expect(await page.evaluate(() => window.fixture.drafts().some(row => row.key.startsWith('composer-stage:') && row.value.submitted))).toBe(true);
      }
      expect(await page.evaluate(() => window.fixture.creates.length)).toBe(reload ? 0 : 1);
      if (outcome !== 'posted') await expect(page.locator('.rora-confirmation-pill')).toHaveCount(0);
      results.push({ scenario, pass: true });
    } catch (error) {
      results.push({ scenario, pass: false, error: error.message, text: await page.locator('body').innerText().catch(() => '') });
      process.exitCode = 1;
    } finally { process.stdout.write(`${scenario}: ${results.at(-1)?.pass ? 'PASS' : 'FAIL'}\n`); await context.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length) process.exitCode = 1;
writeFileSync(process.argv[2], JSON.stringify({ results, errors, external }, null, 2) + '\n');
