import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const out = new URL('../../../docs/reports/verse-batch6/stage2/android/cp-inc1-recovery-evidence/', import.meta.url);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 384, height: 832 } });
const page = await context.newPage();
const errors = [], external = [], captures = [], journeys = [];
page.on('pageerror', error => errors.push(error.message));
await context.route('**/*', route => {
  if (!route.request().url().startsWith('http://127.0.0.1:4197/') && !route.request().url().startsWith('data:')) {
    external.push(route.request().url()); return route.abort();
  }
  return route.continue();
});
const visit = async query => { await page.goto(`http://127.0.0.1:4197/?${query}`); await page.locator('.cp-task-heading').first().waitFor(); };
const log = () => page.evaluate(() => window.__CP02_FIXTURE__.requests);
const snapshot = async name => {
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)), fullPage: true });
  const bounds = await page.locator('.cp-prototype-body').evaluate(el => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
  assert.ok(bounds.scrollWidth <= bounds.width + 1, name); captures.push(name);
};
try {
  for (const recipe of ['reader', 'hub', 'showcase']) {
    await visit(`recipe=${recipe}&variant=conflict&page=report`);
    await snapshot(`${recipe}-conflict-before`);
    await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
    await page.getByText('Already resolved by someone else.', { exact: true }).waitFor();
    await page.getByText('Their note: Spoke to them.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Resolve report', exact: true }).count(), 0);
    await snapshot(`${recipe}-conflict-finished`);
    await page.getByRole('button', { name: 'Return to Reports', exact: true }).click();
    await page.locator('[data-target=reports]').click();
    await page.locator('[data-target=report-1]').click();
    await page.getByText('Already resolved by someone else.', { exact: true }).waitFor();
    assert.equal((await log()).filter(r => r.method === 'patch').length, 1);
    journeys.push({ recipe, kind: 'conflict-back-reentry-no-resend', requests: await log() });
    for (const variant of ['resolveOnly', 'reviewOnly']) {
      await visit(`recipe=${recipe}&variant=${variant}&page=report`);
      await page.getByText(variant === 'reviewOnly' ? 'You can review reports but not decide them.' : 'Review and decide permissions are both required.', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Resolve report', exact: true }).count(), 0);
      assert.equal((await log()).filter(r => r.method !== 'get').length, 0);
      await snapshot(`${recipe}-${variant}`);
    }
    await visit(`recipe=${recipe}&page=role`);
    await page.getByText('Requires Review reports too. Alone, this allows no report access or decisions.', { exact: true }).waitFor();
    await snapshot(`${recipe}-role-dependency`);
    await visit(`recipe=${recipe}&variant=large200&page=report`);
    await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
    await page.getByRole('button', { name: 'Return to Reports', exact: true }).waitFor();
    await snapshot(`${recipe}-report-large200`);
  }
  await visit('recipe=reader&variant=unknown&page=report');
  await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
  await page.getByRole('button', { name: 'Check status', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Return to Reports', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Resolve report', exact: true }).isDisabled(), true);
  await snapshot('reader-report-unknown');
  await page.getByRole('button', { name: 'Check status', exact: true }).click();
  await page.getByRole('button', { name: 'Return to Reports', exact: true }).waitFor();
  assert.equal((await log()).filter(r => r.method === 'patch').length, 1);
  journeys.push({ kind: 'report-unknown-then-read-no-resend', requests: await log() });
  await snapshot('reader-report-read-confirmed');
  await visit('recipe=hub&page=access');
  await page.getByRole('button', { name: 'Withdraw channel access', exact: true }).click();
  await page.getByText('Withdrawal not confirmed.', { exact: true }).waitFor();
  await page.evaluate(() => { window.__CP02_FIXTURE__.failNextGrantRead = true; });
  await page.getByRole('button', { name: 'Check access status', exact: true }).click();
  await page.getByText('Withdrawal not confirmed.', { exact: true }).waitFor();
  await snapshot('hub-grant-unknown');
  await page.getByRole('button', { name: 'Check access status', exact: true }).click();
  await page.getByText('Channel access is withdrawn.', { exact: true }).waitFor();
  await snapshot('hub-grant-read-confirmed');
  const requests = await log();
  assert.equal(requests.filter(r => r.method === 'delete').length, 1);
  assert.equal(requests.filter(r => r.method === 'get' && r.url.endsWith('/grants/11')).length, 2);
  journeys.push({ kind: 'exact-grant-read-failed-then-confirmed-no-resend', requests });
  for (const variant of ['unknown', 'retry', 'submitting', 'embedded']) {
    await visit(`recipe=hub&page=recovery&variant=${variant}`);
    const writes = () => log().then(rows => rows.filter(row => row.method === 'post'));
    if (variant !== 'submitting') await page.getByRole('button', { name: 'Create room', exact: true }).click();
    await page.getByRole('button', { name: 'Check status', exact: true }).waitFor();
    await snapshot(`production-${variant}-pending`);
    await page.getByRole('button', { name: 'Check status', exact: true }).click();
    if (variant === 'retry') {
      await page.getByRole('button', { name: 'Retry same change', exact: true }).click();
      await page.locator('[data-role=control-surface-receipt]').waitFor();
      assert.equal((await writes()).length, 2);
      assert.deepEqual((await writes())[0].body, (await writes())[1].body);
    }
    await page.locator('[data-role=control-surface-receipt]').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Create room', exact: true }).isEnabled(), true);
    assert.equal((await writes()).length, variant === 'retry' ? 2 : variant === 'submitting' ? 0 : 1);
    assert.equal(await page.evaluate(() => window.__CP02_FIXTURE__.operationRows().length), 0);
    await snapshot(`production-${variant}-recovered`);
    journeys.push({ kind: `production-${variant}`, requests: await log() });
  }
  await visit('recipe=hub&page=accessProduction');
  await page.getByRole('button', { name: 'Withdraw channel access for Jordan', exact: true }).click();
  await page.getByRole('button', { name: 'Withdraw access', exact: true }).click();
  await page.getByText('Access couldn’t be confirmed. Check its status again.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.__CP02_FIXTURE__.operationRows().length), 1);
  await snapshot('production-access-failed-exact-read');
  await page.getByRole('button', { name: 'Retry channel access', exact: true }).click();
  await page.getByText('Channel access is withdrawn.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.__CP02_FIXTURE__.operationRows().length), 0);
  assert.equal((await log()).filter(row => row.method === 'delete').length, 1);
  await snapshot('production-access-exact-read-recovered');
  journeys.push({ kind: 'production-access-exact-read', requests: await log() });
  await visit('recipe=reader&variant=unknown&page=role');
  await page.getByRole('textbox', { name: 'Role name', exact: true }).fill('HelperX');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Check status', exact: true }).click();
  await page.getByText('Saved. HelperX can manage shared resources. 3 people have this role.', { exact: true }).waitFor();
  await snapshot('reader-role-recovered-named');
  await visit('recipe=reader&page=health'); await snapshot('reader-health-dates');
  await visit('recipe=reader&page=technical'); await snapshot('reader-health-explained');
  await page.setContent('<main class="rd"><label>Archive name<input class="rd-cinput" aria-label="Archive name" value="The Reading Room"></label></main>');
  await page.addStyleTag({ path: fileURLToPath(new URL('../../src/verse-reader.css', import.meta.url)) });
  await page.getByRole('textbox', { name: 'Archive name' }).focus();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.rd-cinput')).outlineWidth === '2px');
  const focus = await page.getByRole('textbox', { name: 'Archive name' }).evaluate(el => {
    const css = getComputedStyle(el); return { outlineStyle: css.outlineStyle, outlineWidth: css.outlineWidth, boxShadow: css.boxShadow };
  });
  assert.deepEqual(focus, { outlineStyle: 'solid', outlineWidth: '2px', boxShadow: 'none' });
  await page.screenshot({ path: fileURLToPath(new URL('reader-single-focus-ring.png', out)) });
  captures.push('reader-single-focus-ring'); journeys.push({ kind: 'actual-reader-css-focus-only', focus });
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  await writeFile(new URL('browser-results.json', out), JSON.stringify({ proof: 'I / isolated browser, not touch', captures, journeys, errors, external }, null, 2));
  process.stdout.write(`PASS: ${captures.length} captures, conflict/no-resend, authority, exact grant recovery.\n`);
} catch (error) {
  await page.screenshot({ path: fileURLToPath(new URL('browser-failure.png', out)) }); await writeFile(new URL('browser-failure.json', out), JSON.stringify({ message: error.message, errors, external }, null, 2)); throw error;
} finally { await browser.close(); }
