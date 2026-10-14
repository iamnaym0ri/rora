// Adapted from iMac87d45fa6. CLI-first WebKit launch stalled on this Windows
// host; this runner uses the installed matching Playwright/browser pair.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit, chromium } from '../../../../rora-frontend/node_modules/playwright/index.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const [engine = 'webkit', label, ...files] = process.argv.slice(2);
if (!label || !files.length) throw Error('engine label probe... required');
const resultPath = path.join(here, `${label}.${engine}.json`);
try { await fs.access(resultPath); throw Error('Preserve prior evidence'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const browser = await ({ webkit, chromium })[engine].launch({ headless: true, timeout: 15000 });
const results = [];
try {
  for (const name of files) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage(); page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(10000);
    const started = Date.now();
    try {
      const fn = (0, eval)(`(${await fs.readFile(path.resolve(here, name), 'utf8')})`);
      const result = await fn(page);
      results.push({ name, pass: true, elapsedMs: Date.now() - started, result });
    } catch (error) {
      results.push({ name, pass: false, error: String(error), state: await page.evaluate(() => ({ phase: window.__focusPhase, active: document.activeElement?.id || document.activeElement?.tagName, dialogs: document.querySelectorAll('[role=dialog]').length })).catch(() => null) });
      process.exitCode = 1;
    } finally { await context.close(); }
    process.stdout.write(JSON.stringify(results.at(-1)) + '\n');
  }
} finally {
  await browser.close();
  await fs.writeFile(resultPath, JSON.stringify({ engine, isolated: true, atUtc: new Date().toISOString(), results }, null, 2) + '\n');
}
