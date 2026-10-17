async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.goto(`${origin}/output/playwright/main-batch4-comments/index.html`);
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  const sheet = page.locator('.main-comments-sheet');
  const retry = sheet.getByRole('button', { name: 'Try again', exact: true });
  const results = [];
  const cases = [
    [228, 2932, 404, 'READER_WORK_NOT_FOUND', 'That work is not available.'],
    [219, 2920, 404, '', 'That is not available.'],
    [303, 3449, 400, 'READER_WORK_INVALID', 'That request could not be accepted. Check the details and try again.'],
    [303, 3449, 429, 'RATE_LIMITED', 'That was a lot of changes at once. Wait a moment and try again.'],
    [303, 3449, 503, 'READER_IDENTITY_UNAVAILABLE', 'Rora is temporarily unavailable'],
  ];
  for (const [verseId, workId, status, code, expected] of cases) {
    await page.evaluate(({ verseId, workId, status, code }) => {
      Object.assign(window.__fb3, { rows: [], requests: [], failure: status, failureCode: code, failureMessage: 'Work not found',
        packetOverride: { packetId: 'presentation-key-not-a-work', verse: { verseId, verseName: 'Same display name', recipeKey: 'reader' }, content: { contentId: workId, verseType: 'reader' } } });
      window.__fb3.open('reader');
    }, { verseId, workId, status, code });
    await sheet.getByText(expected, { exact: true }).waitFor();
    assert(await sheet.getByText('Work not found', { exact: true }).count() === 0, 'Raw backend sentence leaked');
    const before = await page.evaluate(() => window.__fb3.requests);
    const endpoint = `/verses/${verseId}/reader/works/${workId}/discussion`;
    assert(before.filter(row => row.path === endpoint && row.method === 'get').length === 1, 'Read did not use exact Verse/work coordinates');
    assert(before.every(row => row.method === 'get' && !row.path.startsWith('/rora/main/feed/posts/')), 'Mutation or generic authority fallback during native read');
    if (status === 503) {
      await retry.waitFor();
      await page.evaluate(() => { window.__fb3.failure = 0; });
      await retry.click();
      await sheet.getByText('No discussion yet.', { exact: true }).waitFor();
      const after = await page.evaluate(() => window.__fb3.requests);
      assert(after.filter(row => row.path === endpoint && row.method === 'get').length === 2, 'Retry changed destination or repeated the safe read');
      assert(after.every(row => row.method === 'get'), 'Read recovery submitted a mutation');
    } else {
      assert(await retry.count() === 0, `Unsafe repeat-read control for ${status}`);
    }
    results.push({ verseId, workId, status, code, message: expected, safeReadRetry: status === 503 });
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await sheet.waitFor({ state: 'detached' });
  }
  return { isolated: true, liveFixtureAccessNotClaimed: true, results };
}
