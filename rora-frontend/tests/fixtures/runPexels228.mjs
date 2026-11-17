import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const origin = 'http://127.0.0.1:5288', browser = await chromium.launch();
const results = [], errors = [], external = [], networkApi = [];
const output = process.argv[2] || '../output/pexels228';
mkdirSync(output, { recursive: true });
try {
  for (const scenario of ['feed', 'legacy-feed', 'focus', 'legacy-focus', 'unavailable']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', e => errors.push({ scenario, message: e.message }));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { external.push(url.href); return route.abort(); }
      if (/^\/(rora|api|verses)\//.test(url.pathname)) { networkApi.push(url.href); return route.abort(); }
      return route.continue();
    });
    try {
      const params = new URLSearchParams();
      if (scenario.includes('legacy') || scenario === 'unavailable') params.set('legacy', '1');
      if (scenario.includes('focus') || scenario === 'unavailable') params.set('focus', '1');
      if (scenario === 'unavailable') params.set('unavailable', '1');
      await page.goto(`${origin}/tests/fixtures/pexels228.html?${params}`);
      if (scenario === 'unavailable') {
        await expect(page.locator('[data-role=post-focus-error]')).toContainText('Curated item not available');
        expect(await page.locator('[data-action=like],[data-action=comment],[data-action=save]').count()).toBe(0);
        expect((await page.evaluate(() => window.pexelsFixture.calls)).filter(c => c.method !== 'get')).toEqual([]);
      } else {
        const credit = page.locator('[data-role=curated-post-credit]');
        await expect(credit).toContainText('Curated by Rora');
        await expect(credit.getByRole('link', { name: 'Photo by Photographer 101 on Pexels' })).toHaveAttribute('href', 'https://www.pexels.com/photo/101/');
        await expect(credit.getByRole('link', { name: 'Pexels License' })).toHaveAttribute('href', 'https://www.pexels.com/license/');
        await page.getByRole('button', { name: 'Unlike post', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Like post', exact: true })).toContainText('0');
        await page.getByRole('button', { name: 'Like post', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Unlike post', exact: true })).toContainText('1');
        await page.evaluate(() => { window.pexelsFixture.fail = true; });
        await page.getByRole('button', { name: 'Unlike post', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Unlike post', exact: true })).toContainText('1');
        await page.evaluate(() => { window.pexelsFixture.fail = false; });
        if (scenario.includes('feed')) {
          await page.getByRole('button', { name: 'Open comments' }).click();
        } else await page.locator('[data-action=comment]').click();
        await page.getByRole('textbox', { name: 'Comment text' }).fill('[sweep-test] nice');
        if (scenario === 'focus') {
          await page.evaluate(() => { window.pexelsFixture.fail = true; });
          await page.getByRole('button', { name: 'Send comment' }).click();
          await expect(page.locator('[data-role=comments-sheet]')).toContainText('Your draft is kept');
          await expect(page.getByRole('textbox', { name: 'Comment text' })).toHaveValue('[sweep-test] nice');
          expect((await page.evaluate(() => window.pexelsFixture.calls)).filter(c => c.method === 'post' && c.url.endsWith('/comments'))).toHaveLength(1);
          await page.evaluate(() => { window.pexelsFixture.fail = false; });
        }
        await page.getByRole('button', { name: 'Send comment' }).click();
        await expect(page.locator('[data-role=comment-row]')).toContainText('[sweep-test] nice');
        await page.getByRole('button', { name: 'Close comments', exact: true }).click();
        if (scenario.includes('feed')) await page.getByRole('button', { name: 'Close post', exact: true }).click();
        await page.getByRole('button', { name: 'Save to board', exact: true }).click();
        const board = page.locator('[data-board-id="91"]');
        if (scenario === 'focus') {
          await page.evaluate(() => { window.pexelsFixture.fail = true; });
          await board.click();
          // Release 2.2.19h: the save failure is a 5-second error toast, not a static line in the save sheet.
          await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: /Curated item not available/ }).first()).toBeVisible();
          expect((await page.evaluate(() => window.pexelsFixture.calls)).filter(c => c.method === 'post' && c.url === '/verses/boards/91/items')).toHaveLength(1);
          await page.evaluate(() => { window.pexelsFixture.fail = false; });
          await page.locator('[data-role=save-sheet]').getByRole('button', { name: 'Retry', exact: true }).click();
          await expect(board).toHaveAttribute('data-saved', 'false');
        }
        await board.click(); await expect(board).toHaveAttribute('data-saved', 'true');
        await board.click(); await expect(board).toHaveAttribute('data-saved', 'false');
        await page.getByRole('button', { name: 'Close save sheet' }).click();
        if (scenario.includes('feed')) await page.getByRole('button', { name: 'Close post', exact: true }).click();
        await page.getByRole('button', { name: 'Post actions', exact: true }).click();
        await page.locator('[data-action=report]').click();
        await page.getByRole('radio', { name: 'Spam', exact: true }).check();
        if (scenario === 'focus') {
          await page.evaluate(() => { window.pexelsFixture.fail = true; });
          await page.getByRole('button', { name: 'Report', exact: true }).click();
          // Release 2.2.19h: the refusal is a 5-second error toast; the dialog stays open with the reason kept.
          await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: /no longer available to report/ }).first()).toBeVisible();
          await expect(page.getByRole('dialog', { name: 'Report', exact: true })).toBeVisible();
          await expect(page.getByRole('radio', { name: 'Spam', exact: true })).toBeChecked();
          await page.evaluate(() => { window.pexelsFixture.fail = false; });
        }
        await page.getByRole('button', { name: 'Report', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Report', exact: true })).toHaveCount(0);
        const calls = await page.evaluate(() => window.pexelsFixture.calls);
        const report = calls.find(c => c.url === '/rora/main/moderation/report');
        expect(report.body).toEqual({ subject_type: 'post', subject_id: '9001', origin_architecture: 'verse', verse_type: 'aesthetics', reason_code: 'spam', details: null, subaccount_id: 9001 });
        expect(calls.find(c => c.method === 'post' && c.url.endsWith('/comments')).body.text).toBe('[sweep-test] nice');
        expect(String(calls.find(c => c.method === 'post' && c.url === '/verses/boards/91/items').body.postId)).toBe('9001');
        expect(calls.some(c => c.url.includes('seed-event') || c.url.includes('/posts/seed:'))).toBe(false);
        if (scenario === 'legacy-focus') expect(calls.filter(c => c.url === '/verses/feed/item' && String(c.params.postId).startsWith('seed:'))).toHaveLength(1);
        if (scenario === 'feed') {
          await page.getByRole('button', { name: 'Close post', exact: true }).click();
          await page.screenshot({ path: `${output}/feed.png` });
          const boxes = await page.locator('.av-phone-card__stats button,.av-phone-card__postActions button').evaluateAll(nodes => nodes.map(n => { const b = n.getBoundingClientRect(); return { label: n.getAttribute('aria-label'), width: b.width, height: b.height }; }));
          for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(48);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await page.getByRole('button', { name: 'Toggle hide mode' }).click();
          await page.getByRole('button', { name: /^Hide post by/ }).click();
          await expect(page.locator('[data-role=feed-card]')).toHaveCount(0);
          expect((await page.evaluate(() => window.pexelsFixture.calls)).some(c => c.url === '/verses/feed' && c.params.excludeIds === '9001')).toBe(true);
        } else await page.screenshot({ path: `${output}/${scenario}.png` });
      }
      expect(await page.evaluate(() => window.pexelsFixture.unexpected)).toEqual([]);
      results.push({ scenario, pass: true });
    } catch (error) {
      results.push({ scenario, pass: false, error: error.message, body: await page.locator('body').innerText(), calls: await page.evaluate(() => window.pexelsFixture?.calls) });
      process.exitCode = 1;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
if (errors.length || external.length || networkApi.length) process.exitCode = 1;
writeFileSync(`${output}/browser.json`, JSON.stringify({ results, errors, external, networkApi }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ results: results.map(({ scenario, pass, error }) => ({ scenario, pass, error })), errors, external, networkApi }, null, 2) + '\n');
