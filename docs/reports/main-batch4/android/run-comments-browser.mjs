// Fallback for the Windows CLI's stalled WebKit startup. This runs the same
// isolated journeys with the installed Playwright browser, never a phone.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit, chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const [engine, label, ...files] = process.argv.slice(2);
if (!['webkit', 'chromium'].includes(engine) || !label || !files.length) throw Error('engine label probes required');
const browser = await ({ webkit, chromium })[engine].launch({ headless: true, timeout: 15000 });
const results = [];
try {
  for (const file of files) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    try {
      const probe = (0, eval)(`(${await fs.readFile(path.join(here, file), 'utf8')})`);
      results.push({ file, pass: true, result: await probe(page) });
    } catch (error) { results.push({ file, pass: false, error: String(error), stack: error.stack }); process.exitCode = 1; }
    finally { await context.close(); }
    process.stdout.write(JSON.stringify(results.at(-1)) + '\n');
  }
} finally {
  await browser.close();
  await fs.writeFile(path.join(here, `${label}.${engine}.json`), JSON.stringify({ atUtc: new Date().toISOString(), engine, results }, null, 2) + '\n');
}
