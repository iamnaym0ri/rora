// Running fixture evidence, not a physical-device claim. Start the opt-in
// verse-cp02-prototype.vite.mjs server on 4197 before invoking this script.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const out = fileURLToPath(new URL('../../../docs/reports/verse-batch6/stage2/android/cp-increment1-round-evidence', import.meta.url));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [], requests = [], metrics = [];
page.on('pageerror', error => errors.push(error.message));
await context.route('**/*', route => {
  if (!route.request().url().startsWith('http://127.0.0.1:4197/') && !route.request().url().startsWith('data:')) {
    requests.push(route.request().url()); return route.abort();
  }
  return route.continue();
});
const visit = async query => { await page.goto(`http://127.0.0.1:4197/?${query}`); await page.locator('.cp-task-heading').waitFor(); };
const capture = async name => {
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
  const dimensions = await page.locator('.cp-prototype').evaluate(root => ({ width: root.clientWidth, scrollWidth: root.scrollWidth,
    bodyWidth: root.querySelector('.cp-prototype-body').clientWidth, bodyScrollWidth: root.querySelector('.cp-prototype-body').scrollWidth,
    focused: document.activeElement.tagName, horizontal: [...root.querySelectorAll('input,select,button')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).length }));
  metrics.push({ name, ...dimensions });
  assert.ok(dimensions.scrollWidth <= dimensions.width + 1 && dimensions.bodyScrollWidth <= dimensions.bodyWidth + 1, `${name}: horizontal overflow`);
};
try {
  for (const recipe of ['reader','hub','showcase']) {
    await visit(`recipe=${recipe}`); await capture(`${recipe}-overview`);
    await page.locator('[data-target=members]').click(); await page.locator('[data-target=member-9]').click();
    await page.locator('[data-target=role]').click();
    assert.equal(await page.evaluate(() => ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)), false, 'page entry has no keyboard autofocus');
    await page.getByLabel('Role name', { exact: true }).fill('Community helper');
    await page.getByLabel('Review reports', { exact: true }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.locator('[data-role=control-surface-receipt]').filter({ hasText: 'Saved.' }).waitFor();
    await capture(`${recipe}-role-saved`);
    await page.getByRole('button', { name: 'Back to previous page' }).click();
    assert.match(await page.locator('.cp-task-page').innerText(), /Community helper/);
    assert.equal(await page.locator('[data-role=command-panel-terminal-result]').count(), 0);
    await page.locator('[data-target=role]').click();
    assert.equal(await page.getByLabel('Role name', { exact: true }).inputValue(), 'Community helper');
    assert.equal(await page.getByLabel('Review reports', { exact: true }).isChecked(), true);

    await visit(`recipe=${recipe}&tier=moderator`);
    await page.locator('[data-target=reports]').click(); await page.locator('[data-target=report-7]').click();
    await page.getByLabel('Decision note', { exact: true }).fill('Reviewed the supplied context.');
    await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
    await page.getByText('Report resolved. The content remains unchanged.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Resolve report', exact: true }).count(), 0);
    await capture(`${recipe}-report-resolved`);
    await page.getByRole('button', { name: 'Back to previous page' }).click();
    assert.match(await page.locator('.cp-task-page').innerText(), /Resolved/);

    await visit(`recipe=${recipe}`); await page.locator('[data-target=resources]').click(); await capture(`${recipe}-resources-held`);
    await page.locator('[data-target=resource]').click(); await page.locator('[data-target=edit]').click();
    await page.getByRole('button', { name: 'Who can see this', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await capture(`${recipe}-audience-picker`);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Who can see this');
    await page.getByRole('button', { name: 'Who can see this', exact: true }).click();
    await page.getByRole('button', { name: 'Members', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.locator('[data-role=control-surface-error]').waitFor();
    assert.match(await page.getByRole('button', { name: 'Who can see this', exact: true }).innerText(), /Members/);
    assert.match(await page.locator('[data-role=control-field-unsaved]').innerText(), /Not saved. Current value: Anyone with the link/);
    assert.equal(await page.locator('[data-role=control-surface-receipt]').count(), 0);
    await capture(`${recipe}-narrowing-refused`);
    await page.getByRole('button', { name: 'Back to previous page' }).click();
    await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
    assert.match(await page.getByRole('button', { name: 'Who can see this', exact: true }).innerText(), /Members/);
    await page.getByRole('button', { name: 'Back to previous page' }).click();
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
    assert.match(await page.locator('.cp-task-page').innerText(), /Anyone with the link/);

    await visit(`recipe=${recipe}`); await page.locator('[data-target=health]').click(); await capture(`${recipe}-health-stale`);
    assert.doesNotMatch(await page.locator('.cp-task-page').innerText(), /Checks look good/);
    await page.locator('[data-target=technical]').click(); await capture(`${recipe}-health-technical`);
    for (const tier of ['member','visitor']) {
      await visit(`recipe=${recipe}&tier=${tier}`); await capture(`${recipe}-${tier}-about`);
      assert.equal(await page.locator('[data-target=members],[data-target=health],[data-target=reports]').count(), 0);
      if (tier === 'member') { await page.locator('[data-target=reportForm]').click(); await page.getByRole('button', { name:'Cancel', exact: true }).click(); }
      else assert.equal(await page.locator('[data-target=reportForm]').count(), 0);
      assert.deepEqual(await page.evaluate(() => window.__CP02_FIXTURE__.requests), []);
    }
    for (const variant of ['normal','dense','empty','long','large130','large200','denied','unavailable','unknown']) {
      await visit(`recipe=${recipe}&variant=${variant}&page=${variant === 'dense' || variant === 'empty' || variant === 'long' ? 'members' : 'role'}`);
      if (variant === 'denied') {
        assert.equal(await page.getByRole('button', { name:'Save', exact:true }).count(), 0);
        assert.deepEqual(await page.evaluate(() => window.__CP02_FIXTURE__.requests), []);
      }
      if (['unavailable','unknown'].includes(variant)) {
        assert.equal(await page.getByRole('button', { name:'Save', exact:true }).isDisabled(), true);
        await page.getByLabel('Role name', { exact: true }).fill('Archive helper');
        await page.getByRole('button', { name:'Save', exact:true }).click();
        await page.locator('[data-role=control-surface-error]').waitFor();
        assert.equal(await page.evaluate(() => window.__CP02_FIXTURE__.requests.length), 1);
      }
      await capture(`${recipe}-${variant}`);
      if (variant === 'unavailable') {
        await page.getByRole('button', { name: 'Try again', exact: true }).click();
        await page.locator('[data-role=control-surface-receipt]').waitFor();
        assert.equal(await page.getByRole('button', { name:'Save', exact:true }).isDisabled(), true);
        assert.equal(await page.evaluate(() => window.__CP02_FIXTURE__.requests.length), 2);
      }
      if (variant === 'unknown') assert.equal(await page.getByRole('button', { name:'Save', exact:true }).isDisabled(), true);
    }
    await visit(`recipe=${recipe}&variant=pendingUnavailable&page=resources`);
    await capture(`${recipe}-pending-unavailable`);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    assert.match(await page.locator('.cp-task-page').innerText(), /Awaiting review by a person/);
    await visit(`recipe=${recipe}&variant=outage&page=health`); await capture(`${recipe}-health-outage`);
  }
  {
    await visit('recipe=reader&page=edit&variant=pending');
    await page.getByLabel('Title', { exact: true }).fill('Autumn reading list.pdf');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.locator('[data-role=control-surface-receipt]').waitFor();
    assert.match(await page.locator('[data-role=control-surface-receipt]').innerText(), /review|checked/);
    await capture('after-pending-review');
  }
  assert.deepEqual(requests, [], 'no external requests');
  assert.deepEqual(errors, [], 'no runtime errors');
  await writeFile(path.join(out, 'prototype-browser.json'), JSON.stringify({ status: 'pass', proof: 'fixture/browser', journeys: 5, schemes: 3, captures: metrics.length, errors, externalRequests: requests, metrics }, null, 2));
  process.stdout.write(`PASS: five journeys, three schemes, ${metrics.length} captures; no runtime errors or external requests.\n`);
} catch (error) {
  await page.screenshot({ path: path.join(out, 'prototype-failure.png'), fullPage: true });
  await writeFile(path.join(out, 'prototype-failure.json'), JSON.stringify({ error: error.message, errors, requests, metrics }, null, 2));
  throw error;
} finally { await browser.close(); }
