import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = new URL('../../../docs/reports/verse-batch6/stage2/android/cp-inc1-s2-16-evidence/', import.meta.url);
const samples = JSON.parse(readFileSync(new URL('../fixtures/verse-cp-s2-16/report-recovery.json', import.meta.url))).cases;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 384, height: 832 } });
const errors = [], external = [], checks = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/*', route => {
  if (!route.request().url().startsWith('http://127.0.0.1:4197/') && !route.request().url().startsWith('data:')) {
    external.push(route.request().url()); return route.abort();
  }
  return route.continue();
});
const shot = name => page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)), fullPage: true });
try {
  for (const [index, sample] of samples.entries()) {
    await page.goto(`http://127.0.0.1:4197/verse/71?page=reportRecovery&recipe=${['reader','hub','showcase'][index % 3]}`);
    await page.getByLabel('Recovery example').selectOption(String(index));
    await page.getByRole('button', { name: 'Load recovery example', exact: true }).click();
    await page.getByText(sample.confirmed ? 'The report’s current decision is confirmed.' : `${sample.message} Your note has been kept.`, { exact: true }).waitFor();
    const proof = await page.evaluate(() => ({ requests: window.__CP02_FIXTURE__.requests, operations: window.__CP02_FIXTURE__.operationRows(), blocked: window.__CP02_FIXTURE__.blocked }));
    assert.equal(proof.requests.filter(row => row.method !== 'get').length, 0);
    assert.equal(proof.requests.filter(row => row.url === '/verses/71/moderation/reports/1').length, 1);
    assert.equal(proof.operations.length, 0); assert.deepEqual(proof.blocked, []);
    await shot(`attribution-${index}-${sample.name.replaceAll(' ', '-')}`);
    checks.push({ sample: sample.name, ...proof });
  }
  for (const recipe of ['reader','hub','showcase']) {
    await page.goto(`http://127.0.0.1:4197/verse/71?page=role&variant=large200&recipe=${recipe}`);
    const field = page.getByLabel('Role name', { exact: true }); await field.focus();
    await page.locator('.cp-prototype').evaluate(node => { node.style.setProperty('--mobile-visible-height','508px'); node.style.setProperty('--mobile-keyboard-inset','324px'); });
    await page.waitForTimeout(100);
    const position = await field.evaluate(node => ({ top: node.getBoundingClientRect().top, bottom: node.getBoundingClientRect().bottom,
      scrollBottom: document.querySelector('.cp-prototype-body').getBoundingClientRect().bottom, outer: window.scrollY }));
    assert.ok(position.bottom <= position.scrollBottom - 7); assert.equal(position.outer, 0);
    checks.push({ recipe, kind: 'simulated-keyboard-resize-no-typing', ...position });
    await shot(`${recipe}-large200-reveal`);
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  writeFileSync(new URL('browser.json', out), JSON.stringify({ checks, errors, external }, null, 2));
} catch (error) {
  writeFileSync(new URL('browser-failure.json', out), JSON.stringify({ message: error.message, errors, external, checks }, null, 2));
  await shot('browser-failure'); throw error;
} finally { await browser.close(); }
