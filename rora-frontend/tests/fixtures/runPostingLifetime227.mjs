import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [], errors = [], external = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUNsAAAAASUVORK5CYII=', 'base64');
try {
  for (const surface of ['aesthetic', 'showcase']) for (const outcome of surface === 'aesthetic' ? ['removed', 'unavailable'] : ['unavailable']) for (const reload of [false, true]) {
    const scenario = `${surface}/${outcome}/${reload ? 'reload' : 'mounted'}`, context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({ scenario, message: error.message }));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1') { external.push(url.href); return route.abort(); }
      if (/\/health|\/csrf/.test(url.pathname)) return route.fulfill({ json: { ok: true, token: 'fixture-only' } });
      return route.continue();
    });
    try {
      await page.goto(`http://127.0.0.1:5246/tests/fixtures/posting227.html?lifetime=1${surface === 'showcase' ? '&showcase=1' : ''}`);
      if (surface === 'showcase') await page.locator('#sw-compose-title').fill('Kept later shapes');
      else await page.locator('textarea').first().fill('Kept later shapes');
      await page.locator('input[type=file]').first().setInputFiles({ name: 'shapes.png', mimeType: 'image/png', buffer: png });
      await page.getByRole('button', { name: surface === 'showcase' ? 'Publish work' : 'Post', exact: true }).click();
      await expect(page.getByTestId('route')).toHaveText('/feed');
      await page.waitForFunction(() => !!window.fixture.finishUpload);
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.finishUpload(); });
      await page.waitForFunction(() => !!window.fixture.finishCreate);
      await page.evaluate(() => { window.fixture.deferCreate = false; window.fixture.finishCreate(); });
      await expect(page.locator('.verse-posting-island')).toHaveCount(0);
      await page.waitForFunction(() => window.fixture.drafts().some(row => row.key.startsWith('published-post:')));
      expect(await page.evaluate(() => window.fixture.creates.length)).toBe(1);
      await page.evaluate(state => window.fixture.later(state), outcome);
      if (reload) await page.reload(); else await page.evaluate(() => window.fixture.checkPublished());
      const island = page.locator('.verse-posting-island');
      await expect(island).toHaveAttribute('data-state', 'error');
      await expect(island).toContainText(outcome === 'removed' ? 'A post was removed.' : 'This post is no longer available.');
      await island.getByRole('button', { name: 'Try again', exact: true }).click();
      await expect(island).toHaveAttribute('data-state', 'error');
      expect(await page.evaluate(() => window.fixture.creates.length)).toBe(reload ? 0 : 1);
      await island.getByRole('button', { name: 'Restore draft', exact: true }).click();
      await expect(island).toContainText('Your draft is restored.');
      await island.getByRole('button', { name: 'Dismiss posting error' }).click();
      if (!reload) await page.getByRole('button', { name: 'Reopen composer' }).click();
      await expect(surface === 'showcase' ? page.locator('#sw-compose-title') : page.locator('textarea').first()).toHaveValue('Kept later shapes');
      await page.reload(); await expect(page.locator('.verse-posting-island')).toHaveCount(0);
      await expect(surface === 'showcase' ? page.locator('#sw-compose-title') : page.locator('textarea').first()).toHaveValue('Kept later shapes');
      results.push({ scenario, pass: true });
    } catch (error) { results.push({ scenario, pass: false, error: error.message, text: await page.locator('body').innerText().catch(() => '') }); process.exitCode = 1; }
    finally { process.stdout.write(`${scenario}: ${results.at(-1)?.pass ? 'PASS' : 'FAIL'}\n`); await context.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length) process.exitCode = 1;
writeFileSync(process.argv[2], JSON.stringify({ results, errors, external }, null, 2) + '\n');
