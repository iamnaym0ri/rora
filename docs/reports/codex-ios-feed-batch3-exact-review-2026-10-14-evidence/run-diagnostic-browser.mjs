// CLI-first Chromium works. Windows CLI WebKit stalled at startup; use the
// installed matching browser/library for bounded isolated WebKit scenarios.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit, chromium } from '/Users/josh/Projects/rora-ios-p8b/rora-frontend/node_modules/playwright/index.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const [engine, label, ...files] = process.argv.slice(2);
if (!label || !files.length || !['webkit', 'chromium'].includes(engine)) throw Error('engine label probe... required');
const output = path.join(here, `${label}.${engine}.json`);
try { await fs.access(output); throw Error('Preserve prior evidence'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const browser = await ({ webkit, chromium })[engine].launch({ headless: true, timeout: 15000 });
const results = [];
try {
  for (const file of files) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage(); page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(20000);
    const started = Date.now();
    try {
      const fn = (0, eval)(`(${await fs.readFile(path.resolve(here, file), 'utf8')})`);
      const result = await fn(page);
      results.push({ file, pass: true, elapsedMs: Date.now() - started, result });
    } catch (error) {
      const state = await page.evaluate(() => ({ phase: window.__fb3Phase, fixture: window.__fb3 && { requests: window.__fb3.requests, acknowledgments: window.__fb3.acknowledgments, journal: window.__fb3.journal(), committed: window.__fb3.committed }, active: { tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'), cls: document.activeElement?.className }, inert: [...document.querySelectorAll('[inert]')].map(el => el.className), dialogs: [...document.querySelectorAll('[role=dialog]')].map(el => el.className) })).catch(() => null);
      results.push({ file, pass: false, error: String(error), state }); process.exitCode = 1;
    } finally { await context.close(); }
    process.stdout.write(JSON.stringify(results.at(-1)) + '\n');
  }
} finally { await browser.close(); await fs.writeFile(output, JSON.stringify({ atUtc: new Date().toISOString(), engine, results }, null, 2) + '\n'); }
