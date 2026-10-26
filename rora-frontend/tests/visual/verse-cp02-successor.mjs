// Delta-only browser proof. Physical keyboard/Back needs the separately gated APK.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const out = new URL('../../../docs/reports/verse-batch6/stage2/android/cp-increment1-successor-evidence/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 384, height: 832 } });
const page = await context.newPage();
const errors = [], external = [], captures = [], recovery = [];
page.on('pageerror', error => errors.push(error.message));
await context.route('**/*', route => {
  if (!route.request().url().startsWith('http://127.0.0.1:4197/') && !route.request().url().startsWith('data:')) {
    external.push(route.request().url()); return route.abort();
  }
  return route.continue();
});
const visit = async query => { await page.goto(`http://127.0.0.1:4197/?${query}`); await page.locator('.cp-task-heading').waitFor(); };
const save = () => page.getByRole('button', { name: 'Save', exact: true });
const patches = () => page.evaluate(() => window.__CP02_FIXTURE__.requests.filter(r => r.method === 'patch'));
const snapshot = async name => {
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)), fullPage: true });
  const bounds = await page.locator('.cp-prototype-body').evaluate(el => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
  assert.ok(bounds.scrollWidth <= bounds.width + 1, name); captures.push(name);
};
try {
  for (const recipe of ['reader', 'hub', 'showcase']) {
    await visit(`recipe=${recipe}&variant=unknown&page=role`);
    await page.getByLabel('Role name', { exact: true }).fill('Community helper');
    await save().click();
    await page.waitForFunction(() => window.__CP02_FIXTURE__.operationRows().some(row => row.value.phase === 'uncertain'));
    assert.equal((await patches()).length, 1);
    assert.equal(await page.locator('[data-role=control-field-unsaved]').count(), 0);
    await snapshot(`${recipe}-unknown`);
    const original = await page.evaluate(() => window.__CP02_FIXTURE__.operationRows().find(row => row.key.includes(':unknown:role')).value);
    await page.getByLabel('Role name', { exact: true }).fill('Community helper x');
    await page.getByLabel('Role name', { exact: true }).fill('Community helper');
    assert.equal(await save().isDisabled(), true);
    assert.equal((await patches()).length, 1);
    await page.getByRole('button', { name: 'Back to previous page' }).click();
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
    await page.locator('[data-target=members]').click(); await page.locator('[data-target=member-9]').click(); await page.locator('[data-target=role]').click();
    assert.equal(await save().isDisabled(), true);
    const restored = await page.evaluate(() => window.__CP02_FIXTURE__.operationRows().find(row => row.key.includes(':unknown:role')).value);
    assert.deepEqual(restored, original);
    await snapshot(`${recipe}-unknown-reentry`);
    await page.evaluate(() => { window.__CP02_FIXTURE__.failNextStatus = true; });
    await page.getByRole('button', { name: 'Check status', exact: true }).click();
    await page.getByText(/Status couldn.*be loaded/).waitFor();
    assert.equal(await save().isDisabled(), true);
    assert.equal((await patches()).length, 1);
    await snapshot(`${recipe}-status-unavailable`);
    await page.getByRole('button', { name: 'Check status', exact: true }).click();
    await page.getByText('The submitted change is confirmed.', { exact: true }).waitFor();
    assert.equal(await save().isDisabled(), true);
    assert.equal((await patches()).length, 1);
    const log = await page.evaluate(() => window.__CP02_FIXTURE__.requests);
    assert.equal(log.filter(r => r.method === 'get' && r.url === '/__cp02/role').length, 2);
    recovery.push({ recipe, original, restored, requests: log }); await snapshot(`${recipe}-status-confirmed`);

    await visit(`recipe=${recipe}&variant=rateLimited&page=role`);
    await page.getByLabel('Role name', { exact: true }).fill('Guide'); await save().click();
    await page.getByText(/Try again later/).first().waitFor();
    assert.equal(await page.getByRole('button', { name: 'Try again', exact: true }).count(), 0);
    assert.equal(await save().isDisabled(), true);
    await page.getByLabel('Role name', { exact: true }).fill('Guide x');
    assert.equal(await save().isDisabled(), true); await snapshot(`${recipe}-rate-limited`);

    await visit(`recipe=${recipe}&page=edit`);
    await page.getByRole('button', { name: 'Who can see this', exact: true }).click();
    await page.getByRole('button', { name: 'Members', exact: true }).click(); await save().click();
    const inline = page.locator('[data-role=control-field-unsaved]'); await inline.waitFor();
    assert.match(await inline.innerText(), /Not saved\..*shared publicly.*Current value:/s);
    await snapshot(`${recipe}-refusal`);

    await visit(`recipe=${recipe}&tier=moderator&page=role`);
    await page.getByText('Only the owner can change roles.', { exact: true }).waitFor(); await snapshot(`${recipe}-role-denied`);
    await visit(`recipe=${recipe}&page=reports`);
    assert.match(await page.locator('[data-target=report-1]').innerText(), /Member persona/);
    assert.match(await page.locator('[data-target=report-3]').innerText(), /awaiting review/);
    await page.locator('[data-target=report-7]').click(); await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
    await page.getByRole('button', { name: 'Return to Reports', exact: true }).waitFor();
    assert.doesNotMatch(await page.locator('.cp-task-page').innerText(), /Resolve this report after/);
    await snapshot(`${recipe}-report-finished`); await page.getByRole('button', { name: 'Return to Reports', exact: true }).click();
    assert.equal(await page.locator('.cp-task-heading').innerText(), 'Reports');
    await visit(`recipe=${recipe}&page=technical`); assert.doesNotMatch(await page.locator('.cp-task-page').innerText(), /checks set up|Coverage/); await snapshot(`${recipe}-health-technical`);
    for (const variant of ['large130', 'large200']) { await visit(`recipe=${recipe}&variant=${variant}&page=reports`); await snapshot(`${recipe}-${variant}`); }
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  await writeFile(new URL('browser-results.json', out), JSON.stringify({ status: 'pass', captures, recovery, errors, external, proof: 'I/browser fixture; not native touch' }, null, 2));
  process.stdout.write(`PASS: ${captures.length} changed captures, three schemes, edit/revert + Back/re-entry + status-first recovery; no external requests.\n`);
} catch (error) {
  await snapshot('browser-failure'); await writeFile(new URL('browser-failure.json', out), JSON.stringify({ message: error.message, errors, external }, null, 2)); throw error;
} finally { await browser.close(); }
