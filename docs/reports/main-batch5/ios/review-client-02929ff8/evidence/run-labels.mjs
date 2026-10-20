// Run from the exact candidate archive's rora-frontend directory.
import { createServer } from '../../../../../../.b5-builds/client-02929ff8/rora-frontend/node_modules/vite/dist/node/index.js';
import { chromium } from '../../../../../../.b5-builds/client-02929ff8/rora-frontend/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const evidence = path.dirname(fileURLToPath(import.meta.url));
const server = await createServer({ root: process.cwd(), server: { host: '127.0.0.1', port: 5194, strictPort: true } });
let browser;
let result;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const source = fs.readFileSync('../docs/reports/main-batch5/android/round2-c1-evidence/b5r2-c1-labels.js', 'utf8');
  result = { ...await eval('(' + source + ')')(page), pageErrors: errors };
  if (errors.length) throw Error('Unexpected page errors: ' + errors.join('; '));
  for (const name of ['dash', 'opening', 'save', 'archive', 'remove']) {
    fs.copyFileSync('output/playwright/b5r2-c1-' + name + '.png', path.join(evidence, name + '.png'));
  }
} catch (error) {
  result = { ...result, pass: false, error: error.stack };
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await server.close();
  fs.writeFileSync(path.join(evidence, 'labels-result.json'), JSON.stringify(result, null, 2) + '\n');
}
console.log(JSON.stringify(result));
