import { chromium } from '@playwright/test';
import fs from 'node:fs';

// Warm the shared Vite module graph before concurrent pages start their test
// deadlines. No test assertions/timeouts are changed and no API is proxied.
export default async function setup() {
  const port = process.env.SWEEP226_BASELINE === '1' ? 4183 : 4173;
  const browser = await chromium.launch({
    headless: true, proxy: { server: `http://127.0.0.1:${port + 1}` },
    args: ['--proxy-bypass-list=<-loopback>'],
  });
  try {
    const page = await browser.newPage();
    const pending = new Set();
    page.on('request', request => pending.add(new URL(request.url()).pathname));
    for (const event of ['requestfinished', 'requestfailed']) {
      page.on(event, request => pending.delete(new URL(request.url()).pathname));
    }
    try {
      // Cold baseline transforms share the laptop with the candidate run.
      // This allowance applies only before cases start, never to assertions.
      await page.goto(`http://127.0.0.1:${port}/login`, { waitUntil: 'load', timeout: 600_000 });
      await page.goto(`http://127.0.0.1:${port + 2}/tests/fixtures/focus-parity.html`, { waitUntil: 'load', timeout: 600_000 });
    } finally {
      fs.writeFileSync('test-results/sweep226-warmup.json', JSON.stringify({ port, pendingPaths: [...pending] }, null, 2));
    }
  } finally { await browser.close(); }
}
