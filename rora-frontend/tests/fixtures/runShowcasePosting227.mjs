import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [], errors = [], external = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUNsAAAAASUVORK5CYII=', 'base64');
try {
  for (const scenario of ['success', 'retry', 'refused', 'unknown', 'account']) {
    const context = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({ scenario, message: error.message }));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); }
      if (/\/health|\/csrf/.test(url.pathname)) return route.fulfill({ json: { ok: true, token: 'fixture-only' } });
      return route.continue();
    });
    try {
      await page.goto('http://127.0.0.1:5246/tests/fixtures/posting227.html?showcase');
      await page.locator('#sw-compose-title').fill('Shapes');
      await page.locator('#sw-compose-statement').fill('Generated shapes only');
      await page.locator('#sw-compose-file').setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: png });
      if (['retry', 'unknown', 'refused'].includes(scenario)) await page.evaluate(mode => { window.fixture.mode = mode === 'refused' ? 'refused' : 'lost'; }, scenario);
      await page.getByRole('button', { name: 'Publish work', exact: true }).click();
      await expect(page.getByTestId('route')).toHaveText('/feed');
      await page.waitForFunction(() => !!window.fixture.finishUpload);
      await expect(page.getByRole('progressbar')).toHaveAttribute('value', '45');
      await page.getByRole('button', { name: 'Navigate elsewhere' }).click();
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.finishUpload(); });
      await page.waitForFunction(() => !!window.fixture.finishCreate);
      await expect(page.getByRole('progressbar')).toHaveAttribute('value', '90');
      const before = await page.evaluate(() => window.fixture.creates);
      expect(before[0].showcase.title).toBe('Shapes'); expect(before[0].showcase.coverResourceId).toBe('fixture_resource');
      if (scenario === 'account') await page.evaluate(() => window.fixture.resetAccount());
      await page.evaluate(() => { window.fixture.deferCreate = false; window.fixture.finishCreate(); });
      if (scenario === 'success') {
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        await expect(page.locator('.rora-confirmation-pill')).toContainText('Posted');
        expect(await page.evaluate(() => window.fixture.drafts().filter(row => !row.key.startsWith('published-post:')))).toHaveLength(0);
        expect(await page.evaluate(() => window.fixture.drafts().filter(row => row.key.startsWith('published-post:')).map(row => row.value.postId))).toEqual(['native_fixture_work']);
      } else if (scenario === 'account') {
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        await expect(page.locator('.rora-confirmation-pill')).toHaveCount(0);
      } else {
        await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
        expect(await page.evaluate(() => window.fixture.creates.length)).toBe(1);
        await page.evaluate(() => { document.querySelector('.verse-posting-copy').style.fontSize = '28px'; });
        const geometry = await page.locator('.verse-posting-island').evaluate(element => ({
          width: element.clientWidth, content: element.scrollWidth,
          copy: element.querySelector('p').scrollWidth, copyWidth: element.querySelector('p').clientWidth,
          controls: [...element.querySelectorAll('button')].map(b => ({ width: b.clientWidth, height: b.clientHeight })),
        }));
        expect(geometry.content).toBeLessThanOrEqual(geometry.width); expect(geometry.copy).toBeLessThanOrEqual(geometry.copyWidth);
        expect(geometry.controls.every(c => c.width >= 48 && c.height >= 48)).toBe(true);
        if (scenario === 'refused') await page.screenshot({ path: process.argv[3], fullPage: true });
        await page.evaluate(mode => { window.fixture.mode = 'ok'; window.fixture.readUnknown = mode === 'unknown'; }, scenario);
        await page.getByRole('button', { name: 'Try again', exact: true }).click();
        if (scenario === 'retry') {
          await expect(page.locator('.verse-posting-island')).toHaveCount(0);
          const after = await page.evaluate(() => window.fixture.creates);
          expect(after).toHaveLength(2); expect(after[1]).toEqual(before[0]);
        } else {
          await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
          expect(await page.evaluate(() => window.fixture.creates.length)).toBe(1);
          await page.getByRole('button', { name: 'Dismiss posting error' }).click();
          expect(await page.evaluate(() => window.fixture.drafts().length)).toBeGreaterThan(0);
        }
      }
      await expect(page.getByTestId('route')).toHaveText('/elsewhere');
      results.push({ scenario, pass: true });
    } catch (error) { results.push({ scenario, pass: false, error: error.message, text: await page.locator('body').innerText() }); process.exitCode = 1; }
    finally { await context.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length) process.exitCode = 1;
writeFileSync(process.argv[2], JSON.stringify({ results, errors, external }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ results: results.map(({ scenario, pass, error }) => ({ scenario, pass, error })), errors, external }, null, 2) + '\n');
