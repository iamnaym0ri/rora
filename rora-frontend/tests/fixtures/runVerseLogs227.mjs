import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const checks = [], errors = [], external = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/*', route => {
  if (route.request().url().startsWith('http://127.0.0.1:5246/')) return route.continue();
  external.push(route.request().url()); return route.abort();
});
const open = async mode => {
  await page.goto('http://127.0.0.1:5246/tests/fixtures/verse-logs227.html');
  await page.getByRole('button', { name: /Post problems Posts/ }).waitFor();
  await page.evaluate(value => { window.fixture.mode = value; }, mode);
  await page.getByRole('button', { name: /Post problems Posts/ }).click();
};
try {
  await open('pages');
  await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).waitFor();
  assert.equal(await page.locator('.cp-activity-list li').count(), 2);
  await page.evaluate(() => { window.fixture.overlap = true; });
  await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.cp-activity-list li').length === 4);
  await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.cp-activity-list li').length === 5);
  assert.equal(await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).count(), 0);
  checks.push('actual owner component pages by opaque cursor; overlaps dedup; terminal cursor stops');
  await page.evaluate(() => { window.fixture.mode = 'unavailable'; });
  await page.getByRole('button', { name: 'Refresh post problems', exact: true }).click();
  await page.getByText('Post problems could not be loaded.', { exact: true }).waitFor();
  assert.equal(await page.getByText('No recorded post problems', { exact: true }).count(), 0);
  checks.push('unavailable is an in-place error, never empty');
  await open('emptyList'); await page.getByText('No recorded post problems', { exact: true }).waitFor();
  checks.push('available empty is distinct');
  await open('ownerReadPostOutcomes');
  await page.waitForFunction(() => document.querySelectorAll('.cp-activity-list li').length === 3);
  assert.doesNotMatch(await page.locator('.cp-activity-list').innerText(), /matcher|hash|score|reasonCode|verse\.post\./);
  await page.evaluate(() => { window.fixture.mode = 'deniedFormerOwner'; });
  await page.getByRole('button', { name: 'Refresh post problems', exact: true }).click();
  await page.getByText('Access to these changes was removed.', { exact: true }).waitFor();
  assert.equal(await page.locator('.cp-activity-list li').count(), 0);
  checks.push('generic summaries only; server authority loss clears old rows');
  await open('pages'); await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).waitFor();
  await page.evaluate(() => { window.fixture.defer = true; });
  await page.getByRole('button', { name: 'Load earlier post problems', exact: true }).click();
  await page.waitForFunction(() => !!window.fixture.finish);
  await page.evaluate(() => { window.fixture.depart(); });
  await page.getByText('Only the owner can read these changes.', { exact: true }).waitFor();
  await page.evaluate(() => { window.fixture.finish(); });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.cp-activity-list li').count(), 0);
  checks.push('account/Verse departure rejects late page and removes sensitive rows');
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
} finally {
  writeFileSync(process.argv[2], JSON.stringify({ checks, errors, external }, null, 2) + '\n');
  await browser.close();
}
process.stdout.write(`${checks.length} Verse Logs browser scenarios passed\n`);
