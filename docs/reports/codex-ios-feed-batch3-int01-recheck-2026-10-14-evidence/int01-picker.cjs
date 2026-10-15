async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4187' ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:4187/output/playwright/feed-batch3/index.html');
  await page.waitForFunction(() => window.__fb3?.openShare);
  await page.evaluate(() => {
    window.__fb3.friends = [{ userId: 101, username: 'alice' }, { userId: 102, username: 'bob' }, { userId: 103, username: 'a_%' }];
    window.__fb3.openShare();
  });
  const card = page.locator('.main-share-sheet-card'), list = card.locator('.main-share-recipient-list'), input = card.getByRole('searchbox');
  await card.getByText('3 friends shown', { exact: true }).waitFor();
  const cases = [];
  for (const [query, canonical] of [['@@alice', 'alice'], [' @@@BOB ', 'bob'], ['  @@@A_% ', 'a_%']]) {
    await input.fill(query);
    await page.waitForFunction(expected => {
      const names = [...document.querySelectorAll('.main-share-recipient-list strong')].map(node => node.textContent);
      return names.length === 1 && names[0] === expected;
    }, canonical);
    assert(await card.locator('.main-share-recipient-error').count() === 0, 'Valid normalized response was rejected');
    const response = await page.evaluate(() => window.__fb3.recipientResponses.at(-1));
    assert(response.requested === canonical && response.query === canonical, 'Client/server normalization disagrees');
    cases.push({ query, ...response, accepted: true });
  }
  await input.fill('@@@');
  await card.getByText('3 friends shown', { exact: true }).waitFor();
  assert(await page.evaluate(() => window.__fb3.recipientResponses.at(-1).query) === '', 'Prefix-only query did not restore unfiltered recipients');

  // Do not fix the mismatch by weakening the actual response-query guard.
  await page.evaluate(() => { window.__fb3.recipientQueryOverride = 'unrelated'; });
  await input.fill('@@alice');
  await card.locator('.main-share-recipient-error').waitFor();
  assert(await list.locator('button').count() === 0, 'Mismatched response exposed recipients');
  await page.evaluate(() => { window.__fb3.recipientQueryOverride = null; });
  await card.getByRole('button', { name: 'Try again', exact: true }).click();
  await list.locator('strong').filter({ hasText: /^alice$/ }).waitFor();

  // A delayed prior query must not replace the current normalized result.
  await page.evaluate(() => { window.__fb3.queryHold = 'bob'; });
  await input.fill('@@bob');
  await page.waitForFunction(() => typeof window.__fb3.releaseQuery === 'function');
  await input.fill('@@@alice');
  await list.locator('strong').filter({ hasText: /^alice$/ }).waitFor();
  await page.evaluate(() => window.__fb3.releaseQuery());
  await page.waitForFunction(() => window.__fb3.recipientResponses.at(-1)?.query === 'bob');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await list.locator('strong').allTextContents().then(names => names.length === 1 && names[0] === 'alice'), 'Stale query replaced current results');
  assert(await card.locator('.main-share-recipient-error').count() === 0, 'Cancelled query surfaced a false failure');

  await card.locator('.main-share-sheet-close').click();
  await card.waitFor({ state: 'detached' });
  const cleanup = await page.evaluate(() => ({ mutations: window.__fb3.requests.filter(request => request.method !== 'get').length, pending: window.__fb3.journal().length, inert: document.querySelectorAll('[inert]').length }));
  assert(cleanup.mutations === 0 && cleanup.pending === 0 && cleanup.inert === 0, 'Picker cleanup or read-only boundary failed');
  return { cases, prefixOnly: true, wrongQueryRejected: true, retryRead: true, staleQueryIsolated: true, cleanup };
}
