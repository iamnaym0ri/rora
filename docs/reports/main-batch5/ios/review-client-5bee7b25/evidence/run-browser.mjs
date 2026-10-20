// Run from the managed worktree; exact candidate fixture, no production access.
import { chromium } from '../../../../../../.b5-builds/client-5bee7b25/rora-frontend/node_modules/@playwright/test/index.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync('.b5-builds/client-5bee7b25/docs/reports/main-batch5/android/round3-c1-evidence/browser-check.js', 'utf8');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const run = eval('(' + source + ')');
  const result = await run(page);
  writeFileSync(new URL('browser-result.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ pass: result.pass, assertions: result.assertions, failed: result.results.filter(x => !x.pass), blocked: result.blockedExternalOrigins }));
  if (!result.pass || result.assertions !== 67) process.exitCode = 1;
} finally { await browser.close(); }
