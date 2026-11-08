import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [], errors = [], external = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUNsAAAAASUVORK5CYII=', 'base64');
const file = { name: 'shape.png', mimeType: 'image/png', buffer: png };
try {
  for (const surface of ['aesthetic', 'showcase']) for (const outcome of ['refused', 'file-refused', 'lost']) {
    const scenario = `${surface}/${outcome}`;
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
      const showcase = surface === 'showcase';
      await page.goto(`http://127.0.0.1:5246/tests/fixtures/posting227.html${showcase ? '?showcase' : ''}`);
      const editor = () => showcase ? page.locator('#sw-compose-title') : page.locator('textarea').first();
      const input = () => showcase ? page.locator('#sw-compose-file') : page.locator('input[type=file]').first();
      await editor().fill('Kept shapes');
      await page.evaluate(mode => { window.fixture.mode = mode; }, outcome);
      await input().setInputFiles(file);
      await page.getByRole('button', { name: showcase ? 'Publish work' : 'Post', exact: true }).click();
      await expect(page.getByTestId('route')).toHaveText('/feed');
      await page.waitForFunction(() => !!window.fixture.finishUpload);
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.finishUpload(); });
      if (outcome !== 'file-refused') {
        await page.waitForFunction(() => !!window.fixture.finishCreate);
        await page.evaluate(() => { window.fixture.deferCreate = false; window.fixture.finishCreate(); });
      }
      await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
      if (outcome === 'file-refused') await expect(page.locator('.verse-posting-island')).toContainText('This file is too large to check.');
      await expect(page.locator('.rora-confirmation-pill')).toHaveCount(0);
      const prior = await page.evaluate(() => window.fixture.creates);
      expect(prior).toHaveLength(outcome === 'file-refused' ? 0 : 1);
      // A real document reload reconstructs from durable storage, with no
      // job closure, File objects, or mounted editor left from the first try.
      await page.reload();
      await expect(editor()).toHaveValue('Kept shapes');
      await page.evaluate(() => { window.fixture.deferUpload = false; window.fixture.deferCreate = false; window.fixture.readUnknown = true; });
      if (outcome === 'lost') {
        await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toHaveCount(0);
        if (showcase) {
          await page.getByRole('button', { name: 'Check saved work', exact: true }).click();
          await expect(page.locator('.verse-posting-island')).toHaveAttribute('data-state', 'error');
        } else await page.getByRole('button', { name: 'Check again', exact: true }).click();
        expect(await page.evaluate(() => window.fixture.creates.length)).toBe(0);
        expect(await page.evaluate(() => window.fixture.drafts().length)).toBeGreaterThan(0);
      } else {
        // Definite local evidence needs no new network request to authorize
        // editing; unknown status cannot override the retained refusal.
        if (showcase && outcome === 'file-refused') await page.getByRole('button', { name: 'Remove refused image' }).click();
        else await page.getByRole('button', { name: 'Edit draft', exact: true }).click();
        await expect(editor()).toBeEnabled();
        await editor().fill('Changed kept shapes');
        expect(await page.evaluate(() => window.fixture.creates.length)).toBe(0);
        await page.evaluate(() => { window.fixture.readUnknown = false; });
        if (!showcase || outcome === 'file-refused') {
          if (outcome === 'file-refused' && !showcase) {
            // A retry of the same refused bytes remains locally refused. A
            // replacement file starts a new selection only after explicit Edit.
            await input().setInputFiles(file);
            await expect(page.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
            expect(await page.evaluate(() => window.fixture.upload)).toBeUndefined();
            await page.getByRole('button', { name: 'Remove media 1', exact: true }).click();
          }
          await input().setInputFiles({ ...file, name: 'replacement.png' });
        }
        await page.getByRole('button', { name: showcase ? 'Publish work' : 'Post', exact: true }).click();
        await expect(page.locator('.rora-confirmation-pill')).toContainText('Posted');
        await expect(page.locator('.verse-posting-island')).toHaveCount(0);
        const next = await page.evaluate(() => window.fixture.creates);
        expect(next).toHaveLength(1);
        if (prior.length) expect(showcase ? next[0].idempotencyKey : next[0].key).not.toBe(showcase ? prior[0].idempotencyKey : prior[0].key);
      }
      results.push({ scenario, pass: true });
    } catch (error) {
      results.push({ scenario, pass: false, error: error.message, text: await page.locator('body').innerText().catch(() => '') });
      process.exitCode = 1;
    } finally { process.stdout.write(`${scenario}: ${results.at(-1)?.pass ? 'PASS' : 'FAIL'}\n`); await context.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length) process.exitCode = 1;
writeFileSync(process.argv[2], JSON.stringify({ results, errors, external }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ results, errors, external }, null, 2) + '\n');
