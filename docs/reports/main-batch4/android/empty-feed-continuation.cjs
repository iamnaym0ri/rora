async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(`${origin}/output/playwright/main-batch4-replies/feed.html`);
  await page.getByText('No posts in this part of the feed.', { exact: true }).waitFor();
  const more = page.getByRole('button', { name: 'Load more posts', exact: true });
  assert(await more.isVisible(), 'empty page continuation reachable');
  await page.evaluate(() => { window.__fb3.feedFailure = 503; });
  await more.click();
  await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
  await page.evaluate(() => { window.__fb3.feedFailure = 0; });
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.waitForFunction(() => window.__fb3.requests.filter(r => r.path.endsWith('/feed/joined-verses')).length === 3);
  await more.waitFor(); await more.click();
  await page.getByText('No verse packets yet.', { exact: true }).waitFor();
  assert(await more.count() === 0, 'terminal empty response completes');
  const reads = await page.evaluate(() => window.__fb3.requests.filter(r => r.path.endsWith('/feed/joined-verses')));
  assert(reads.every(r => r.method === 'get') && JSON.stringify(reads.map(r => r.params.before || null)) === JSON.stringify([null, 'candidate-page-2', 'candidate-page-2', 'candidate-page-3']), 'bounded explicit reads and retry use exact cursor');
  return { isolatedBrowserOnly: true, reads };
}
