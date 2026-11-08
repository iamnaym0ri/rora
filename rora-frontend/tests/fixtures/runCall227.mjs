import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const file of ['callDevice.browser.mjs', 'call227.browser.mjs']) {
    const page = await browser.newPage(); page.setDefaultTimeout(20000);
    try {
      const run = new Function(`return (${readFileSync(new URL(file, import.meta.url), 'utf8')})`)();
      results.push({ file, result: await run(page) });
    } catch (error) { results.push({ file, failure: error.stack, diagnostic: await page.evaluate(() => ({ url: location.href, fixture: !!window.fixture, state: window.fixture?.state, text: document.body.innerText.slice(0, 1500) })).catch(() => null) }); process.exitCode = 1; }
    finally { await page.close(); }
  }
} finally { await browser.close(); }
writeFileSync(process.argv[2], JSON.stringify(results, null, 2) + '\n');
for (const row of results) process.stdout.write(`${row.file}: ${row.failure || `${(row.result.checks || row.result.results).length} passed`}\n`);
